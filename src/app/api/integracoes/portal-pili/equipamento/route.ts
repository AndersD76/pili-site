import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { logError } from "@/lib/prisma-errors";
import { avisoPortalSchema } from "@/lib/integracao-portal/contrato";
import {
  CABECALHO_SEGREDO,
  segredoConfere,
  segredoIntegracao,
} from "@/lib/integracao-portal/segredo";
import { sincronizarEquipamento } from "@/lib/integracao-portal/sincronizar";

// Prisma e `node:crypto` não rodam no edge.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Aviso do Portal Pili: a entrega técnica de um equipamento foi aceita, ou
 * algo nele mudou (inclui a rodada diária).
 *
 * A sincronização roda antes da resposta, de propósito: o Portal só dá o
 * aviso por entregue com 2xx. Se o site respondesse antes e a gravação
 * falhasse depois, o aviso se perderia. Por isso:
 *   - 200 = gravado, ou oculto porque o Portal não entrega mais o equipamento;
 *   - 422 = falta dado no Portal (repetir não resolve; o painel mostra o
 *     motivo e a rodada diária tenta de novo);
 *   - 400/401 = aviso inválido ou sem segredo (não repetir);
 *   - 502 = falhou a busca no Portal ou a gravação; o Portal reenvia.
 */
export async function POST(request: NextRequest) {
  // Ordem: limite, segredo, corpo. Ninguém sem segredo chega a ver validação.
  const ip = getClientIp(request) ?? "unknown";
  try {
    const limite = await consumeRateLimit({
      key: `integracao-portal:${ip}`,
      limit: 300,
      windowSeconds: 60,
    });
    if (!limite.success) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }
  } catch (err) {
    logError("INTEGRACAO_PORTAL_RATE_LIMIT", err);
    return NextResponse.json(
      { ok: false, error: "Banco indisponível; tente de novo." },
      { status: 502 },
    );
  }

  if (!segredoIntegracao()) {
    return NextResponse.json(
      { error: "Integração não configurada" },
      { status: 503 },
    );
  }
  if (!segredoConfere(request.headers.get(CABECALHO_SEGREDO))) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = avisoPortalSchema.safeParse(corpo);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Aviso inválido", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { evento, codigo } = parsed.data;

  try {
    const r = await sincronizarEquipamento(codigo, evento);
    revalidatePath("/portal", "layout");
    revalidatePath("/admin/portal-pili");

    if (r.status === "PENDENTE") {
      return NextResponse.json(
        { ok: false, status: r.status, error: r.motivo },
        { status: 422 },
      );
    }
    return NextResponse.json({ ok: true, status: r.status });
  } catch (err) {
    // O motivo já ficou registrado no painel; aqui só sinaliza o reenvio.
    logError("INTEGRACAO_PORTAL_AVISO", err);
    revalidatePath("/admin/portal-pili");
    return NextResponse.json(
      { ok: false, error: "Falha ao sincronizar; tente de novo." },
      { status: 502 },
    );
  }
}
