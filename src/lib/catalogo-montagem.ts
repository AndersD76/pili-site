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
  FOTOS,
  FOTO_DO_ESPECIAL,
  caixaDoEspecial,
  fotoDoEspecial,
  planejar,
  totalDePaginas,
  type CaixaFoto,
  type ProdutoPdf,
  type UnidadePdf,
} from "@/lib/catalogo-pdf";
import type { LocaleCatalogo } from "@/lib/catalogo-i18n";
import { PRODUTO_PUBLICAVEL, fotoUsavel } from "@/lib/produto-publicavel";

/**
 * Monta o catalogo em PDF: busca produtos, configuracoes e unidades, recorta
 * as fotos e desenha o documento de `catalogo-pdf.tsx`.
 *
 * Serve a pagina do catalogo no site e o envio pelo WhatsApp (o Portal Pili
 * baixa o mesmo arquivo pela rota de integracao).
 */

/**
 * Muda quando o desenho do catalogo muda. Entra na versao (e no ETag) para o
 * navegador nao reaproveitar o PDF antigo so porque os dados sao os mesmos.
 */
const LAYOUT = "a4-retrato-1";

/** Pixels por ponto: a foto sai com o dobro da resolucao da pagina. */
const PIXELS_POR_PONTO = 2;

/** Quanto do pe da foto do painel sai: e ali que o celular grava marca e data. */
const PE_DA_FOTO = 0.08;

const DIRETORIO_FOTOS = join(process.cwd(), "public", "catalogo");

/** Tudo que entra no PDF, menos o binario das fotos. */
function buscarProdutos() {
  return db.product.findMany({
    where: PRODUTO_PUBLICAVEL,
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    select: {
      slug: true,
      category: true,
      translations: {
        select: { locale: true, name: true, tagline: true, description: true },
      },
      specs: { orderBy: { order: "asc" }, select: { key: true, value: true } },
      features: {
        orderBy: { order: "asc" },
        select: { locale: true, title: true, description: true, icon: true },
      },
      media: {
        orderBy: { order: "asc" },
        select: { id: true, filename: true, type: true },
      },
    },
  });
}

type ProdutoDoBanco = Awaited<ReturnType<typeof buscarProdutos>>[number];

/**
 * O produto no idioma pedido. Nem todo produto tem versao em espanhol: cair
 * no pt-BR e melhor do que imprimir o slug.
 */
function paraPdf(p: ProdutoDoBanco, localeDb: "es" | "pt_BR"): ProdutoPdf {
  const t =
    p.translations.find((tr) => tr.locale === localeDb) ??
    p.translations.find((tr) => tr.locale === "pt_BR");
  const features = p.features.filter((f) => f.locale === localeDb);
  return {
    slug: p.slug,
    category: p.category,
    name: t?.name ?? p.slug,
    tagline: t?.tagline ?? "",
    description: t?.description ?? "",
    specs: p.specs,
    features: (features.length > 0
      ? features
      : p.features.filter((f) => f.locale === "pt_BR")
    ).map(({ title, description, icon }) => ({ title, description, icon })),
  };
}

const comoDataUri = (buffer: Buffer, tipo: "jpeg" | "png") =>
  `data:image/${tipo};base64,${buffer.toString("base64")}`;

/** Recorta a foto no tamanho exato da caixa, em JPEG. */
async function recortar(
  foto: Buffer,
  caixa: { largura: number; altura: number },
  opcoes: { posicao?: number | string; qualidade?: number } = {},
): Promise<string> {
  const jpeg = await sharp(foto)
    .rotate()
    .resize({
      width: Math.round(caixa.largura * PIXELS_POR_PONTO),
      height: Math.round(caixa.altura * PIXELS_POR_PONTO),
      fit: "cover",
      position: opcoes.posicao ?? "centre",
    })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: opcoes.qualidade ?? 76, mozjpeg: true })
    .toBuffer();
  return comoDataUri(jpeg, "jpeg");
}

/** Uma das fotos fixas de public/catalogo, ja na caixa dela. */
async function fotoDoArquivo(caixa: CaixaFoto): Promise<string> {
  const arquivo = await readFile(join(DIRETORIO_FOTOS, caixa.arquivo));
  if (caixa.png) {
    // O recorte da capa precisa da transparencia: fica em PNG, com paleta
    // para nao pesar.
    const png = await sharp(arquivo)
      .resize({ width: Math.round(caixa.largura * PIXELS_POR_PONTO) })
      .png({ palette: true, quality: 90, effort: 8 })
      .toBuffer();
    return comoDataUri(png, "png");
  }
  return recortar(arquivo, caixa, {
    posicao: caixa.posicao,
    qualidade: caixa.desenho ? 88 : 76,
  });
}

/**
 * Prepara a foto do painel: tira as faixas brancas que algumas trazem dos
 * lados e corta o pe, onde a camera do celular carimba modelo e data.
 */
async function prepararFotoDoPainel(foto: Buffer): Promise<Buffer> {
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
 * A foto do cartao de um projeto especial: a escolhida para o catalogo ou,
 * para produto novo, a primeira foto dele no painel.
 */
async function fotoDoCartao(
  produto: ProdutoDoBanco,
  caixa: { largura: number; altura: number },
): Promise<string | null> {
  const arquivo = FOTO_DO_ESPECIAL[produto.slug];
  if (arquivo) {
    return recortar(await readFile(join(DIRETORIO_FOTOS, arquivo)), caixa);
  }
  const primeira = produto.media.find((m) => m.type === "image" && fotoUsavel(m.filename));
  if (!primeira) return null;
  const media = await db.media.findUnique({ where: { id: primeira.id }, select: { data: true } });
  if (!media) return null;
  const foto = await prepararFotoDoPainel(Buffer.from(media.data));
  // Foto qualquer do painel: o recorte segue o que chama atencao.
  return recortar(foto, caixa, { posicao: sharp.strategy.attention });
}

async function logoBranco(): Promise<string> {
  const buffer = await readFile(join(process.cwd(), "public", "images", "logo-pili-white.png"));
  return comoDataUri(buffer, "png");
}

type Settings = Awaited<ReturnType<typeof getSiteSettings>>;

async function gerar(
  produtos: ProdutoDoBanco[],
  settings: Settings,
  unidades: UnidadePdf[],
  locale: LocaleCatalogo,
  geradoEm: string,
): Promise<Buffer> {
  const localeDb = locale === "es" ? "es" : "pt_BR";
  const plano = planejar(produtos.map((p) => paraPdf(p, localeDb)));

  const fotos: Record<string, string> = {};
  const caixaDoCartao = caixaDoEspecial(plano.especiais.length + 1);
  const doBanco = new Map(produtos.map((p) => [p.slug, p]));
  await Promise.all([
    ...Object.entries(FOTOS).map(async ([id, caixa]) => {
      try {
        fotos[id] = await fotoDoArquivo(caixa);
      } catch (err) {
        // Sem a foto a caixa sai em grafite; o catalogo nao deixa de sair.
        console.error("[CATALOGO_PDF] foto do catalogo ignorada", caixa.arquivo, err);
      }
    }),
    ...plano.especiais.map(async (p) => {
      const produto = doBanco.get(p.slug);
      if (!produto) return;
      try {
        const uri = await fotoDoCartao(produto, caixaDoCartao);
        if (uri) fotos[fotoDoEspecial(p.slug)] = uri;
      } catch (err) {
        console.error("[CATALOGO_PDF] foto do especial ignorada", p.slug, err);
      }
    }),
  ]);

  const pdf = await renderToBuffer(
    CatalogoPdf({
      plano,
      locale,
      fotos,
      logoBranco: await logoBranco(),
      fundacao: settings.fundacao,
      stats: {
        equipamentos: settings.statsEquipamentos,
        paises: `${settings.statsPaises}`,
        anos: `${new Date().getFullYear() - settings.fundacao}`,
      },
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

  // Uma secao por pagina: texto do painel que cresca demais empurra a pagina
  // para outra, e o indice sai errado. O catalogo sai assim mesmo; o log avisa.
  const esperadas = totalDePaginas(plano);
  const paginas = pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;
  if (paginas !== esperadas) {
    console.error(
      `[CATALOGO_PDF] ${locale}: ${paginas} paginas, esperadas ${esperadas} — algum texto nao coube na pagina`,
    );
  }
  return pdf;
}

/**
 * PDFs ja gerados, por idioma. Gerar leva alguns segundos (fotos e
 * desenho); a versao e o hash de tudo que entra no PDF, entao qualquer
 * edicao no painel gera um novo no pedido seguinte. Guardar a promessa, e
 * nao o buffer, faz pedidos simultaneos dividirem a mesma geracao.
 */
const gerados = new Map<LocaleCatalogo, { versao: string; pdf: Promise<Buffer> }>();

export interface Catalogo {
  /** Hash do conteudo: serve de ETag. */
  versao: string;
  nomeArquivo: string;
  /** Gera (ou reaproveita) o PDF desta versao. */
  pdf: () => Promise<Buffer>;
}

export async function prepararCatalogo(locale: LocaleCatalogo): Promise<Catalogo> {
  const [produtos, settings, filiais] = await Promise.all([
    buscarProdutos(),
    getSiteSettings(),
    getFiliais(),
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
  const geradoEm = new Date().toLocaleDateString(locale === "es" ? "es-419" : "pt-BR", {
    year: "numeric",
    month: "long",
  });

  const versao = createHash("sha1")
    .update(
      JSON.stringify({
        layout: LAYOUT,
        // Fotos e desenho mudam junto com o codigo: cada deploy e uma versao.
        deploy: process.env.RAILWAY_GIT_COMMIT_SHA ?? "",
        produtos,
        unidades,
        settings,
        geradoEm,
      }),
    )
    .digest("hex");

  return {
    versao,
    nomeArquivo:
      locale === "es" ? "catalogo-pili-industrial-es.pdf" : "catalogo-pili-industrial.pdf",
    pdf: () => {
      let gerado = gerados.get(locale);
      if (gerado?.versao !== versao) {
        gerado = { versao, pdf: gerar(produtos, settings, unidades, locale, geradoEm) };
        gerados.set(locale, gerado);
        // Falha nao fica guardada: o pedido seguinte tenta de novo.
        gerado.pdf.catch(() => {
          if (gerados.get(locale)?.versao === versao) gerados.delete(locale);
        });
      }
      return gerado.pdf;
    },
  };
}
