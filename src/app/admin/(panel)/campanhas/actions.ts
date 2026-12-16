"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireRoleOrThrow } from "@/lib/auth-guard";
import { logError } from "@/lib/prisma-errors";
import { gerarToken, lerLista, normalizarPagina } from "@/lib/campanhas";

/** Mesmos papeis das paginas de /admin/campanhas. */
const PAPEIS = ["ADMIN", "COMERCIAL"] as const;

interface Resultado {
  success: boolean;
  error?: string;
  id?: string;
  mensagem?: string;
}

const campanhaSchema = z.object({
  nome: z.string().trim().min(2, "Dê um nome à campanha.").max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Identificador: só letras minúsculas, números e hífen."),
  paginaDestino: z.string().trim().min(1, "Informe a página de destino.").max(200),
  ativa: z.boolean(),
  textoWhatsapp: z.string().trim().min(1, "Escreva o texto do WhatsApp.").max(2000),
  emailAssunto: z.string().trim().min(1, "Escreva o assunto do e-mail.").max(200),
  emailCorpo: z.string().trim().min(1, "Escreva o corpo do e-mail.").max(5000),
});
export type CampanhaInput = z.infer<typeof campanhaSchema>;

function paraRegistro(d: CampanhaInput) {
  return { ...d, paginaDestino: normalizarPagina(d.paginaDestino) };
}

function primeiroErro(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Dados inválidos.";
}

export async function criarCampanha(input: unknown): Promise<Resultado> {
  await requireRoleOrThrow(...PAPEIS);
  const parsed = campanhaSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: primeiroErro(parsed.error) };
  try {
    const c = await db.campanha.create({ data: paraRegistro(parsed.data) });
    revalidatePath("/admin/campanhas");
    return { success: true, id: c.id };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { success: false, error: "Já existe uma campanha com esse identificador." };
    }
    logError("CAMPANHA_CREATE", err);
    return { success: false, error: "Erro ao criar a campanha." };
  }
}

export async function atualizarCampanha(id: string, input: unknown): Promise<Resultado> {
  await requireRoleOrThrow(...PAPEIS);
  const parsed = campanhaSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: primeiroErro(parsed.error) };
  try {
    await db.campanha.update({ where: { id }, data: paraRegistro(parsed.data) });
    revalidatePath("/admin/campanhas");
    revalidatePath(`/admin/campanhas/${id}`);
    return { success: true, id };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { success: false, error: "Já existe uma campanha com esse identificador." };
    }
    logError("CAMPANHA_UPDATE", err);
    return { success: false, error: "Erro ao salvar a campanha." };
  }
}

/**
 * Importa a lista colada ou o CSV. Quem ja esta na campanha (mesmo e-mail ou
 * mesmo telefone) nao entra de novo, para o link da pessoa nao mudar.
 */
export async function importarDestinatarios(campanhaId: string, texto: string): Promise<Resultado> {
  await requireRoleOrThrow(...PAPEIS);
  if (typeof texto !== "string" || texto.length > 2_000_000) {
    return { success: false, error: "Lista grande demais. Divida em partes." };
  }
  const { linhas, ignoradas } = lerLista(texto);
  if (linhas.length === 0) return { success: false, error: "Nenhuma linha com nome foi encontrada." };
  if (linhas.length > 5000) return { success: false, error: "No máximo 5.000 pessoas por vez." };

  try {
    const existentes = await db.destinatario.findMany({
      where: { campanhaId },
      select: { email: true, telefone: true },
    });
    const soDigitos = (t: string | null) => (t ?? "").replace(/\D/g, "").slice(-11);
    const emails = new Set(existentes.map(e => e.email).filter(Boolean));
    const fones = new Set(existentes.map(e => soDigitos(e.telefone)).filter(f => f.length >= 10));

    const novas = [];
    let repetidas = 0;
    for (const l of linhas) {
      const fone = soDigitos(l.telefone);
      if ((l.email && emails.has(l.email)) || (fone.length >= 10 && fones.has(fone))) {
        repetidas++;
        continue;
      }
      if (l.email) emails.add(l.email);
      if (fone.length >= 10) fones.add(fone);
      novas.push({ ...l, campanhaId, token: gerarToken() });
    }
    if (novas.length > 0) await db.destinatario.createMany({ data: novas });
    revalidatePath(`/admin/campanhas/${campanhaId}`);
    revalidatePath("/admin/campanhas");

    const partes = [`${novas.length} pessoa(s) incluída(s)`];
    if (repetidas) partes.push(`${repetidas} já estavam na lista`);
    if (ignoradas) partes.push(`${ignoradas} linha(s) sem nome ignorada(s)`);
    return { success: true, mensagem: partes.join("; ") + "." };
  } catch (err) {
    logError("CAMPANHA_IMPORT", err);
    return { success: false, error: "Erro ao importar a lista." };
  }
}

export async function removerDestinatario(campanhaId: string, id: string): Promise<Resultado> {
  await requireRoleOrThrow(...PAPEIS);
  try {
    await db.destinatario.delete({ where: { id, campanhaId } });
    revalidatePath(`/admin/campanhas/${campanhaId}`);
    return { success: true };
  } catch (err) {
    logError("CAMPANHA_REMOVE_DEST", err);
    return { success: false, error: "Erro ao remover a pessoa." };
  }
}
