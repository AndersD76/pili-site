"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePortalAuth } from "@/lib/auth-guard";
import { logError } from "@/lib/prisma-errors";
import { avisoVisivel } from "@/lib/portal-cliente";

/**
 * Marca um aviso como lido. O dono é conferido na própria atualização: o id
 * de um aviso de outro cliente simplesmente não encontra nada.
 */
export async function marcarAvisoLido(
  id: unknown,
): Promise<{ success: boolean; error?: string }> {
  const session = await requirePortalAuth();

  const parsed = z.string().min(1).max(100).safeParse(id);
  if (!parsed.success) return { success: false, error: "Aviso inválido." };

  try {
    await db.customerNotice.updateMany({
      where: { id: parsed.data, ...avisoVisivel(session.user.id), lidoEm: null },
      data: { lidoEm: new Date() },
    });
    revalidatePath("/portal", "layout");
    return { success: true };
  } catch (err) {
    logError("AVISO_LIDO", err);
    return { success: false, error: "Erro ao marcar o aviso." };
  }
}

/** Marca como lidos todos os avisos em aberto do cliente. */
export async function marcarTodosLidos(): Promise<{
  success: boolean;
  error?: string;
}> {
  const session = await requirePortalAuth();

  try {
    await db.customerNotice.updateMany({
      where: { ...avisoVisivel(session.user.id), resolvidoEm: null, lidoEm: null },
      data: { lidoEm: new Date() },
    });
    revalidatePath("/portal", "layout");
    return { success: true };
  } catch (err) {
    logError("AVISOS_TODOS_LIDOS", err);
    return { success: false, error: "Erro ao marcar os avisos." };
  }
}
