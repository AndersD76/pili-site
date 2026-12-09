import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { LocaleCatalogo } from "@/lib/catalogo-i18n";
import { prepararCatalogo } from "@/lib/catalogo-montagem";
import { COOKIE_CATALOGO, cookieValido } from "@/lib/catalogo-liberacao";

export const runtime = "nodejs";
// O catalogo sai do banco a cada download: nada de cache estatico.
export const dynamic = "force-dynamic";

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
  const locale: LocaleCatalogo =
    new URL(request.url).searchParams.get("locale") === "es" ? "es" : "pt-BR";

  const destino = request.headers.get("sec-fetch-dest");
  if (destino && NAVEGACAO.has(destino)) {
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
    const catalogo = await prepararCatalogo(locale);
    const etag = `"${catalogo.versao}"`;
    const cabecalhos = {
      "Content-Type": "application/pdf",
      // Aberto direto, o navegador mostra o PDF em vez de salvar.
      "Content-Disposition": `inline; filename="${catalogo.nomeArquivo}"`,
      // Sem cache compartilhado; o navegador revalida pelo ETag.
      "Cache-Control": "private, no-cache",
      ETag: etag,
    };

    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers: cabecalhos });
    }

    const buffer = await catalogo.pdf();
    return new NextResponse(new Uint8Array(buffer), { headers: cabecalhos });
  } catch (err) {
    console.error("[CATALOGO_PDF]", err);
    return NextResponse.json({ error: "Erro ao gerar o catalogo" }, { status: 500 });
  }
}
