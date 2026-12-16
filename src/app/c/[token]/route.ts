import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logError } from "@/lib/prisma-errors";
import { tokenValido } from "@/lib/campanhas";

// Prisma não roda no edge runtime.
export const runtime = "nodejs";

/**
 * Link curto de campanha: pili.ind.br/c/<token> leva a pagina da campanha com
 * ?c=<token>, e e a pagina que registra os eventos. Token desconhecido ou
 * campanha desligada leva a pagina inicial, sem erro.
 *
 * O Location e relativo de proposito: atras do proxy do Railway, request.url
 * pode trazer o endereco interno, e o navegador resolve o relativo no dominio
 * que a pessoa abriu.
 */
function ir(caminho: string) {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: caminho, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!tokenValido(token)) return ir("/");

  try {
    const d = await db.destinatario.findUnique({
      where: { token },
      select: { campanha: { select: { paginaDestino: true, ativa: true } } },
    });
    if (!d?.campanha.ativa) return ir("/");
    const sep = d.campanha.paginaDestino.includes("?") ? "&" : "?";
    return ir(`${d.campanha.paginaDestino}${sep}c=${encodeURIComponent(token)}`);
  } catch (err) {
    logError("CAMPANHA_LINK", err);
    return ir("/");
  }
}
