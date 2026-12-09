import { NextRequest, NextResponse } from "next/server";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { logError } from "@/lib/prisma-errors";
import type { LocaleCatalogo } from "@/lib/catalogo-i18n";
import { prepararCatalogo } from "@/lib/catalogo-montagem";
import {
  CABECALHO_SEGREDO,
  segredoConfere,
  segredoIntegracao,
} from "@/lib/integracao-portal/segredo";

// Prisma, sharp e `node:crypto` não rodam no edge.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * O catálogo em PDF para o Portal Pili mandar pelo WhatsApp a quem pediu o
 * catálogo no site. É o mesmo arquivo que o site mostra no folheto, gerado e
 * guardado pelo mesmo código.
 *
 * GET ?locale=pt-BR|es, com o segredo da integração no cabeçalho
 * `x-integracao-segredo`. Responde o PDF como anexo; o ETag permite ao Portal
 * guardar o arquivo e só baixar de novo quando o catálogo mudar.
 */
export async function GET(request: NextRequest) {
  // Ordem: limite, segredo, geração. Ninguém sem segredo dispara a geração.
  const ip = getClientIp(request) ?? "unknown";
  try {
    const limite = await consumeRateLimit({
      key: `integracao-portal-catalogo:${ip}`,
      limit: 60,
      windowSeconds: 60,
    });
    if (!limite.success) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }
  } catch (err) {
    logError("INTEGRACAO_PORTAL_CATALOGO_RATE_LIMIT", err);
    return NextResponse.json({ error: "Banco indisponível; tente de novo." }, { status: 502 });
  }

  if (!segredoIntegracao()) {
    return NextResponse.json({ error: "Integração não configurada" }, { status: 503 });
  }
  if (!segredoConfere(request.headers.get(CABECALHO_SEGREDO))) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const param = request.nextUrl.searchParams.get("locale");
  if (param !== null && param !== "pt-BR" && param !== "es") {
    return NextResponse.json({ error: "Idioma inválido (pt-BR ou es)" }, { status: 400 });
  }
  const locale: LocaleCatalogo = param === "es" ? "es" : "pt-BR";

  try {
    const catalogo = await prepararCatalogo(locale);
    const etag = `"${catalogo.versao}"`;
    const cabecalhos = {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${catalogo.nomeArquivo}"`,
      "Cache-Control": "private, no-cache",
      ETag: etag,
    };
    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers: cabecalhos });
    }
    const buffer = await catalogo.pdf();
    return new NextResponse(new Uint8Array(buffer), {
      headers: { ...cabecalhos, "Content-Length": String(buffer.length) },
    });
  } catch (err) {
    logError("INTEGRACAO_PORTAL_CATALOGO", err);
    return NextResponse.json({ error: "Falha ao gerar o catálogo; tente de novo." }, { status: 502 });
  }
}
