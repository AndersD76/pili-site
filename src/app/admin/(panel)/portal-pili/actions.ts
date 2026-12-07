"use server";

import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRoleOrThrow } from "@/lib/auth-guard";
import { SITE_URL } from "@/lib/constants";
import { logError } from "@/lib/prisma-errors";
import { senhaProvisoria } from "@/lib/senha-provisoria";
import { sendAcessoPortalEmail } from "@/lib/email/send-acesso-portal";
import { CODIGO_EQUIPAMENTO } from "@/lib/integracao-portal/contrato";
import { integracaoConfigurada } from "@/lib/integracao-portal/segredo";
import { sincronizarEquipamento } from "@/lib/integracao-portal/sincronizar";
import {
  listarEquipamentos,
  PortalIndisponivel,
} from "@/lib/integracao-portal/portal-api";

/** Comercial repassa o acesso ao cliente, então também opera esta tela. */
const PAPEIS = ["ADMIN", "COMERCIAL"] as const;

const BCRYPT_ROUNDS = 12;

/**
 * Tempo máximo de uma rodada de "Sincronizar tudo". Cada equipamento pode
 * baixar documentos, e uma requisição longa demais cai no proxy; a tela chama
 * de novo para continuar de onde parou.
 */
const ORCAMENTO_RODADA_MS = 4 * 60 * 1000;

const NAO_CONFIGURADA =
  "Integração com o Portal Pili não configurada (falta PORTAL_PILI_INTEGRACAO_SEGREDO).";

function revalidar() {
  revalidatePath("/admin/portal-pili");
  revalidatePath("/portal", "layout");
}

/* ---------- sincronizar um equipamento ---------- */

export async function sincronizarUm(codigo: unknown) {
  await requireRoleOrThrow(...PAPEIS);

  const parsed = z.string().trim().regex(CODIGO_EQUIPAMENTO).safeParse(codigo);
  if (!parsed.success) {
    return { success: false as const, error: "Código inválido. Use o formato EQ-000123." };
  }
  if (!integracaoConfigurada()) {
    return { success: false as const, error: NAO_CONFIGURADA };
  }

  try {
    const r = await sincronizarEquipamento(parsed.data, "MANUAL");
    revalidar();
    return { success: true as const, ...r };
  } catch (err) {
    revalidar();
    if (err instanceof PortalIndisponivel) {
      return { success: false as const, error: err.message };
    }
    logError("INTEGRACAO_PORTAL_MANUAL", err);
    return { success: false as const, error: "Erro ao sincronizar o equipamento." };
  }
}

/* ---------- sincronizar tudo ---------- */

/**
 * Busca no Portal a lista de equipamentos entregues e sincroniza cada um.
 *
 * Entram também os que o site tem e o Portal não lista mais: a busca
 * individual devolve 404 e a cópia fica oculta para o cliente.
 *
 * Para por tempo e diz quantos faltam. `inicio` vem da primeira rodada: quem
 * já foi sincronizado depois dele é pulado, e a tela chama de novo até zerar.
 */
export async function sincronizarTudo(inicio: unknown) {
  await requireRoleOrThrow(...PAPEIS);

  if (!integracaoConfigurada()) {
    return { success: false as const, error: NAO_CONFIGURADA };
  }

  const desdeRodada = z.coerce.date().safeParse(inicio);
  const marco = desdeRodada.success ? desdeRodada.data : new Date();
  const comeco = Date.now();

  try {
    const [noPortal, noSite, jaFeitos] = await Promise.all([
      listarEquipamentos(),
      db.clientEquipment.findMany({
        where: { portalCodigo: { not: null }, removidoNoPortalEm: null },
        select: { portalCodigo: true },
      }),
      db.sincronizacaoPortal.findMany({
        where: { updatedAt: { gte: marco } },
        select: { codigo: true },
      }),
    ]);

    const pular = new Set(jaFeitos.map((s) => s.codigo));
    const todos = [
      ...new Set([
        ...noPortal.filter((c) => CODIGO_EQUIPAMENTO.test(c)),
        ...noSite.map((e) => e.portalCodigo!),
      ]),
    ];
    const fila = todos.filter((c) => !pular.has(c));

    const contagem = { sincronizados: 0, removidos: 0, pendentes: 0, erros: 0 };
    let processados = 0;

    for (const codigo of fila) {
      if (Date.now() - comeco > ORCAMENTO_RODADA_MS) break;
      processados++;
      try {
        const r = await sincronizarEquipamento(codigo, "MANUAL");
        if (r.status === "SINCRONIZADA") contagem.sincronizados++;
        else if (r.status === "REMOVIDA") contagem.removidos++;
        else contagem.pendentes++;
      } catch {
        // Já registrado na linha do equipamento; segue para o próximo.
        contagem.erros++;
      }
    }

    revalidar();
    return {
      success: true as const,
      ...contagem,
      restantes: fila.length - processados,
      inicio: marco.toISOString(),
    };
  } catch (err) {
    revalidar();
    if (err instanceof PortalIndisponivel) {
      return { success: false as const, error: err.message };
    }
    logError("INTEGRACAO_PORTAL_TUDO", err);
    return { success: false as const, error: "Erro ao sincronizar." };
  }
}

/* ---------- enviar acesso ---------- */

/**
 * Gera a senha provisória do cliente e manda por e-mail.
 *
 * Nunca automático: só a equipe dispara, pelo painel. Quando o e-mail não sai
 * (Resend não configurado ou recusou), a senha volta uma única vez para a
 * tela, e a equipe repassa por telefone ou WhatsApp. Gerar de novo invalida a
 * anterior — é o caminho quando o cliente perdeu a mensagem.
 */
export async function enviarAcesso(userId: unknown) {
  await requireRoleOrThrow(...PAPEIS);

  const id = z.string().min(1).safeParse(userId);
  if (!id.success) return { success: false as const, error: "Conta inválida." };

  try {
    const user = await db.user.findUnique({
      where: { id: id.data },
      select: { role: true, email: true, name: true, company: true },
    });
    // Só contas de cliente: esta tela não pode virar atalho para trocar a
    // senha de alguém da equipe.
    if (!user || user.role !== "CLIENTE") {
      return { success: false as const, error: "Conta de cliente não encontrada." };
    }

    const senha = senhaProvisoria();
    await db.$transaction([
      db.user.update({
        where: { id: id.data },
        data: {
          passwordHash: await hash(senha, BCRYPT_ROUNDS),
          mustChangePassword: true,
        },
      }),
      // Sessão aberta com a senha anterior não sobrevive à troca.
      db.session.deleteMany({ where: { userId: id.data } }),
    ]);

    const emailEnviado = await sendAcessoPortalEmail({
      nome: user.name ?? user.company ?? "cliente",
      email: user.email,
      senha,
      urlLogin: `${SITE_URL}/portal/login`,
    });

    revalidatePath("/admin/portal-pili");
    return {
      success: true as const,
      email: user.email,
      emailEnviado,
      // Só volta para a tela quando o e-mail não saiu.
      senha: emailEnviado ? null : senha,
    };
  } catch (err) {
    logError("INTEGRACAO_ENVIAR_ACESSO", err);
    return { success: false as const, error: "Erro ao gerar o acesso." };
  }
}
