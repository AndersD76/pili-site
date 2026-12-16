import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { logError } from "@/lib/prisma-errors";
import {
  aparelhoDoAgente,
  navegadorDoAgente,
  normalizarPagina,
  TIPO_PARA_ENUM,
  TIPOS_EVENTO,
  tokenValido,
  type TipoEvento,
} from "@/lib/campanhas";

// Prisma não roda no edge runtime.
export const runtime = "nodejs";

/**
 * Registra um evento da pagina de campanha: abriu, iniciou, assistiu_fim ou
 * clicou_conhecer. Corpo: { tipo, pagina, c? }.
 *
 * - Com `c` (token do link /c/<token>), o evento vai para aquela pessoa.
 * - Sem `c`, vai anonimo para a campanha ativa daquela pagina; sem campanha,
 *   nao grava nada.
 *
 * Responde 204 sempre que o pedido e bem formado, mesmo sem gravar: a pagina
 * nao precisa saber, e nao se revela se um token existe. Nao guarda IP; ele so
 * serve de chave do rate limit.
 */
export async function POST(request: NextRequest) {
  let corpo: unknown;
  try {
    corpo = JSON.parse(await request.text());
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const { tipo, pagina, c } = (corpo ?? {}) as { tipo?: unknown; pagina?: unknown; c?: unknown };
  if (typeof tipo !== "string" || !TIPOS_EVENTO.includes(tipo as TipoEvento) || typeof pagina !== "string" || pagina.length > 200) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const token = typeof c === "string" && tokenValido(c) ? c : null;

  try {
    const ip = getClientIp(request) ?? "unknown";
    const cota = await consumeRateLimit({ key: `campanha:${ip}`, limit: 60, windowSeconds: 60 });
    if (!cota.success) return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });

    let campanhaId: string | null = null;
    let destinatarioId: string | null = null;
    if (token) {
      const d = await db.destinatario.findUnique({
        where: { token },
        select: { id: true, campanhaId: true, campanha: { select: { ativa: true } } },
      });
      if (d?.campanha.ativa) {
        campanhaId = d.campanhaId;
        destinatarioId = d.id;
      }
    }
    if (!campanhaId) {
      const camp = await db.campanha.findFirst({
        where: { paginaDestino: normalizarPagina(pagina), ativa: true },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      campanhaId = camp?.id ?? null;
    }
    if (!campanhaId) return new NextResponse(null, { status: 204 });

    const ua = request.headers.get("user-agent");
    const h = (n: string) => request.headers.get(n)?.slice(0, 80) || null;
    await db.eventoCampanha.create({
      data: {
        campanhaId,
        destinatarioId,
        tipo: TIPO_PARA_ENUM[tipo as TipoEvento],
        aparelho: aparelhoDoAgente(ua),
        navegador: navegadorDoAgente(ua),
        // Geolocalizacao so quando a borda manda (Cloudflare/Vercel); o Railway nao manda.
        cidade: h("cf-ipcity") ?? h("x-vercel-ip-city"),
        uf: h("cf-region-code") ?? h("x-vercel-ip-country-region"),
        referer: request.headers.get("referer")?.slice(0, 300) || null,
      },
    });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    logError("CAMPANHA_EVENTO", err);
    return NextResponse.json({ error: "Erro" }, { status: 500 });
  }
}
