import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { db } from "@/lib/db";
import { getSiteSettings } from "@/lib/site-settings";
import { getFiliais } from "@/lib/filiais";
import {
  CatalogoPdf,
  FAIXA,
  caixasDasFotos,
  type ProdutoPdf,
  type UnidadePdf,
} from "@/lib/catalogo-pdf";
import type { LocaleCatalogo } from "@/lib/catalogo-i18n";
import { PRODUTO_PUBLICAVEL, fotoUsavel } from "@/lib/produto-publicavel";
import { COOKIE_CATALOGO, cookieValido } from "@/lib/catalogo-liberacao";

export const runtime = "nodejs";
// O catalogo sai do banco a cada download: nada de cache estatico.
export const dynamic = "force-dynamic";

/** Quantas fotos entram por produto: a grande e ate tres miniaturas. */
const FOTOS_POR_PRODUTO = 4;

async function logoComoDataUri(nome: string): Promise<string> {
  const buffer = await readFile(join(process.cwd(), "public", "images", nome));
  return `data:image/png;base64,${buffer.toString("base64")}`;
}

/** Pixels por ponto: a foto sai com o dobro da resolucao da pagina. */
const PIXELS_POR_PONTO = 2;

/** Quanto do pe da foto sai: e ali que o celular grava marca e data. */
const PE_DA_FOTO = 0.08;

/**
 * Prepara a foto do banco para o catalogo:
 *
 * - tira as faixas brancas que algumas trazem dos lados (foto em pe colada
 *   num quadro deitado);
 * - corta o pe da foto, onde a camera do celular carimba o modelo e a data
 *   ("POCO M6 PRO  26/03/2024 11:16") — na vitrine isso nao pode aparecer.
 */
async function prepararFoto(foto: Buffer): Promise<Buffer> {
  let base = await sharp(foto).rotate().toBuffer();
  try {
    const { data, info } = await sharp(base)
      .trim({ background: "#ffffff", threshold: 20 })
      .toBuffer({ resolveWithObject: true });
    if (info.width > 200 && info.height > 200) base = data;
  } catch {
    // Sem faixa branca para tirar.
  }
  const { width, height } = await sharp(base).metadata();
  if (!width || !height) return base;
  return sharp(base)
    .extract({ left: 0, top: 0, width, height: Math.round(height * (1 - PE_DA_FOTO)) })
    .toBuffer();
}

/**
 * Recorta a foto no tamanho exato da caixa da pagina, centrando no que chama
 * atencao (o equipamento, nao o ceu). As fotos do banco tem ate 1 MB cada:
 * sem reduzir, o catalogo passava de 30 MB.
 */
async function recortar(
  foto: Buffer,
  caixa: { largura: number; altura: number },
  posicao: number | string = sharp.strategy.attention,
): Promise<string> {
  const jpeg = await sharp(foto)
    .resize({
      width: Math.round(caixa.largura * PIXELS_POR_PONTO),
      height: Math.round(caixa.altura * PIXELS_POR_PONTO),
      fit: "cover",
      position: posicao,
    })
    .jpeg({ quality: 72, mozjpeg: true })
    .toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

/**
 * PDFs já gerados, por idioma.
 *
 * Gerar o catálogo carrega ~50 fotos do banco, comprime cada uma e desenha
 * uma página por produto: alguns segundos no servidor, e o folheto do site
 * esperava esse tempo pela primeira página. A versão é o hash dos dados que
 * entram no PDF — produtos (sem as fotos, cujo id muda quando o arquivo
 * muda), unidades, configurações e mês da capa —, então qualquer edição no painel gera um PDF novo no pedido seguinte.
 * Guardar a promessa, e não o buffer, faz pedidos simultâneos dividirem a
 * mesma geração.
 */
const gerados = new Map<
  LocaleCatalogo,
  { versao: string; pdf: Promise<Buffer> }
>();

/** Tudo que entra no PDF, menos o binário das fotos. */
function buscarProdutos() {
  return db.product.findMany({
    where: PRODUTO_PUBLICAVEL,
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    select: {
      slug: true,
      category: true,
      translations: {
        select: {
          locale: true,
          name: true,
          tagline: true,
          description: true,
        },
      },
      specs: { orderBy: { order: "asc" }, select: { key: true, value: true } },
      features: {
        orderBy: { order: "asc" },
        select: {
          locale: true,
          title: true,
          description: true,
          icon: true,
        },
      },
      applications: { select: { slug: true } },
      media: {
        orderBy: { order: "asc" },
        select: { id: true, filename: true, type: true },
      },
    },
  });
}

type ProdutosDoBanco = Awaited<ReturnType<typeof buscarProdutos>>;

/**
 * O catálogo é só para folhear na página do catálogo. Aberto direto numa aba
 * (ou num iframe), o navegador mostraria o PDF com o botão de salvar: aí volta
 * para a página. O folheto busca o PDF por fetch, que não é navegação.
 *
 * O destino vai relativo: atrás do proxy do Railway, `request.url` traz o
 * endereço interno do container (localhost:8080), e o redirecionamento
 * absoluto mandava o visitante para lá.
 */
const NAVEGACAO = new Set(["document", "iframe", "frame", "embed", "object"]);

export async function GET(request: Request) {
  const destino = request.headers.get("sec-fetch-dest");
  if (destino && NAVEGACAO.has(destino)) {
    const locale = new URL(request.url).searchParams.get("locale") === "es" ? "es" : "pt-BR";
    return new NextResponse(null, {
      status: 303,
      headers: { Location: `/${locale}/catalogo` },
    });
  }

  // Só para quem confirmou o WhatsApp na página do catálogo: sem isso, o
  // endereço do PDF abria o catálogo sem formulário nenhum.
  const jar = await cookies();
  if (!cookieValido(jar.get(COOKIE_CATALOGO)?.value)) {
    return NextResponse.json({ error: "Catálogo não liberado" }, { status: 403 });
  }

  try {
    const param = new URL(request.url).searchParams.get("locale");
    const locale: LocaleCatalogo = param === "es" ? "es" : "pt-BR";
    const localeDb = locale === "es" ? "es" : "pt_BR";

    const [produtos, settings, filiais, logoWhite] = await Promise.all([
      buscarProdutos(),
      getSiteSettings(),
      getFiliais(),
      logoComoDataUri("logo-pili-white.png"),
    ]);
    const unidades: UnidadePdf[] = filiais.map((f) => ({
      nome: f.nome,
      tipo: f.tipo,
      endereco: f.endereco,
      cidade: f.cidade,
      uf: f.uf,
      cep: f.cep,
      telefone: f.telefone,
    }));

    // es-419: espanhol da America Latina, nao o da Espanha.
    const geradoEm = new Date().toLocaleDateString(
      locale === "es" ? "es-419" : "pt-BR",
      { year: "numeric", month: "long" },
    );

    const versao = createHash("sha1")
      .update(JSON.stringify({ produtos, unidades, settings, geradoEm }))
      .digest("hex");
    const etag = `"${versao}"`;

    const nome =
      locale === "es"
        ? "catalogo-pili-industrial-es.pdf"
        : "catalogo-pili-industrial.pdf";
    const cabecalhos = {
      "Content-Type": "application/pdf",
      // O catálogo é só para ver na tela: aberto direto, o navegador mostra
      // o PDF em vez de salvar.
      "Content-Disposition": `inline; filename="${nome}"`,
      // Sem cache compartilhado; o navegador revalida pelo ETag.
      "Cache-Control": "private, no-cache",
      ETag: etag,
    };

    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers: cabecalhos });
    }

    let gerado = gerados.get(locale);
    if (gerado?.versao !== versao) {
      gerado = {
        versao,
        pdf: gerarPdf(
          produtos,
          settings,
          unidades,
          locale,
          localeDb,
          geradoEm,
          logoWhite,
        ),
      };
      gerados.set(locale, gerado);
      // Falha não fica guardada: o pedido seguinte tenta de novo.
      gerado.pdf.catch(() => {
        if (gerados.get(locale)?.versao === versao) gerados.delete(locale);
      });
    }
    const buffer = await gerado.pdf;

    return new NextResponse(new Uint8Array(buffer), { headers: cabecalhos });
  } catch (err) {
    console.error("[CATALOGO_PDF]", err);
    return NextResponse.json(
      { error: "Erro ao gerar o catalogo" },
      { status: 500 },
    );
  }
}

async function gerarPdf(
  produtos: ProdutosDoBanco,
  settings: Awaited<ReturnType<typeof getSiteSettings>>,
  unidades: UnidadePdf[],
  locale: LocaleCatalogo,
  localeDb: "es" | "pt_BR",
  geradoEm: string,
  logoWhite: string,
): Promise<Buffer> {
  const produtosPdf: ProdutoPdf[] = await Promise.all(
    produtos.map(async (p) => {
      /**
       * Nem todo produto tem versao no idioma pedido — o coletor movel, por
       * exemplo, so foi cadastrado em pt-BR. Cair no pt-BR e melhor do que
       * imprimir o slug no catalogo.
       */
      const t =
        p.translations.find((tr) => tr.locale === localeDb) ??
        p.translations.find((tr) => tr.locale === "pt_BR");
      const features = p.features.filter((f) => f.locale === localeDb);
      const fotos = p.media
        .filter((m) => m.type === "image" && fotoUsavel(m.filename))
        .slice(0, FOTOS_POR_PRODUTO);

      // Primeiro as fotos que abrem: o tamanho de cada caixa depende de
      // quantas sao.
      const originais: Buffer[] = [];
      for (const foto of fotos) {
        const media = await db.media.findUnique({
          where: { id: foto.id },
          select: { data: true },
        });
        if (!media) continue;
        try {
          const buffer = Buffer.from(media.data);
          await sharp(buffer).metadata();
          originais.push(await prepararFoto(buffer));
        } catch (err) {
          console.error("[CATALOGO_PDF] imagem ignorada", foto.filename, err);
        }
      }
      const caixas = caixasDasFotos(originais.length);
      const imagens = await Promise.all(
        originais.map((foto, i) => recortar(foto, caixas[i]!)),
      );
      // A faixa e larga e baixa: o meio da foto mostra o equipamento; o
      // "chama atencao" puxava para o chao.
      const faixa = originais[0] ? await recortar(originais[0], FAIXA, "centre") : null;

      return {
        slug: p.slug,
        category: p.category,
        name: t?.name ?? p.slug,
        tagline: t?.tagline ?? "",
        description: t?.description ?? "",
        specs: p.specs,
        features:
          features.length > 0
            ? features
            : p.features.filter((f) => f.locale === "pt_BR"),
        aplicacoes: p.applications.map((a) => a.slug),
        imagens,
        faixa,
      };
    }),
  );

  const pdf = await renderToBuffer(
    CatalogoPdf({
      produtos: produtosPdf,
      locale,
      stats: {
        equipamentos: settings.statsEquipamentos,
        paises: `${settings.statsPaises}`,
        anos: `${new Date().getFullYear() - settings.fundacao}`,
      },
      logoWhiteDataUri: logoWhite,
      contato: {
        telefone: settings.telefone,
        whatsapp: settings.whatsapp,
        email: settings.emailComercial,
        site: "pili.ind.br",
        endereco: settings.endereco,
        razaoSocial: settings.razaoSocial,
        cnpj: settings.cnpj,
      },
      unidades,
      geradoEm,
    }),
  );

  // Um produto por pagina: se algum texto do painel crescer demais, a pagina
  // dele transborda para outra e o indice e o folhear saem desalinhados. O
  // catalogo sai assim mesmo, mas o log avisa.
  const esperadas = produtosPdf.length + 4 + (produtosPdf.length % 2);
  const paginas = pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;
  if (paginas !== esperadas) {
    console.error(`[CATALOGO_PDF] ${locale}: ${paginas} paginas, esperadas ${esperadas} — algum produto nao coube na pagina`);
  }
  return pdf;
}
