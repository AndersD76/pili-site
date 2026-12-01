import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { logError } from "@/lib/prisma-errors";
import { avisoSchema } from "@/lib/integracao-portal/contrato";
import {
  CABECALHO_SEGREDO,
  segredoConfere,
  segredoIntegracao,
} from "@/lib/integracao-portal/segredo";
import { sincronizarOpd } from "@/lib/integracao-portal/sincronizar";

// Prisma e `node:crypto` não rodam no edge.
export const runtime = "nodejs";

/**
 * Aviso do Portal Pili: uma OPD finalizou ou o equipamento foi instalado.
 *
 * A sincronização roda antes da resposta, de propósito: o Portal guarda o aviso
 * numa fila e só o dá por entregue com 2xx. Se o site responder antes e a
 * gravação falhar depois, o aviso se perde. Por isso:
 *   - 200 = gravado, ou pendente por falta de dado no Portal (repetir não
 *     resolve; o painel mostra o motivo);
 *   - 502 = falhou a comunicação de volta com o Portal; ele reenvia depois.
 */
export async function POST(request: NextRequest) {
  // Ordem: limite, segredo, corpo. Ninguém sem segredo chega a ver validação.
  const ip = getClientIp(request) ?? "unknown";
  const limite = await consumeRateLimit({
    key: `integracao-portal:${ip}`,
    limit: 120,
    windowSeconds: 60,
  });
  if (!limite.success) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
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

  const parsed = avisoSchema.safeParse(corpo);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Aviso inválido", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { evento, numero_opd } = parsed.data;

  try {
    const r = await sincronizarOpd(numero_opd, evento);
    revalidatePath("/portal", "layout");
    revalidatePath("/admin/portal-pili");
    return NextResponse.json({ ok: true, status: r.status, motivo: r.motivo });
  } catch (err) {
    // O motivo já ficou registrado no painel; aqui só sinaliza o reenvio.
    logError("INTEGRACAO_OPD_AVISO", err);
    return NextResponse.json(
      { ok: false, error: "Falha ao sincronizar; tente de novo." },
      { status: 502 },
    );
  }
}
