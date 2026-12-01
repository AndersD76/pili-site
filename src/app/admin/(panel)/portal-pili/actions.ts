"use server";

import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRoleOrThrow } from "@/lib/auth-guard";
import { logError } from "@/lib/prisma-errors";
import { senhaProvisoria } from "@/lib/senha-provisoria";
import {
  numeroOpdNormalizado,
  opdManualSchema,
} from "@/lib/validators/integracao-portal";
import { integracaoConfigurada } from "@/lib/integracao-portal/segredo";
import { sincronizarOpd } from "@/lib/integracao-portal/sincronizar";
import {
  listarOpdsFinalizadas,
  PortalIndisponivel,
} from "@/lib/integracao-portal/portal-api";

/** Comercial repassa a senha ao cliente, então também opera esta tela. */
const PAPEIS = ["ADMIN", "COMERCIAL"] as const;

const BCRYPT_ROUNDS = 12;

/**
 * Tempo máximo de uma rodada de importação. Cada OPD baixa os desenhos, e uma
 * requisição longa demais cai no proxy; a tela chama de novo para continuar.
 */
const ORCAMENTO_IMPORTACAO_MS = 4 * 60 * 1000;

const NAO_CONFIGURADA =
  "Integração com o Portal Pili não configurada (falta PORTAL_PILI_URL ou PORTAL_PILI_INTEGRACAO_SEGREDO).";

function revalidar() {
  revalidatePath("/admin/portal-pili");
  revalidatePath("/portal", "layout");
}

/* ---------- sincronizar uma OPD ---------- */

export async function sincronizarOpdManual(input: unknown) {
  await requireRoleOrThrow(...PAPEIS);

  const parsed = opdManualSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Número inválido",
    };
  }
  if (!integracaoConfigurada()) {
    return { success: false as const, error: NAO_CONFIGURADA };
  }

  try {
    const r = await sincronizarOpd(
      numeroOpdNormalizado(parsed.data.numero),
      "MANUAL",
    );
    revalidar();
    return { success: true as const, ...r };
  } catch (err) {
    revalidar();
    if (err instanceof PortalIndisponivel) {
      return { success: false as const, error: err.message };
    }
    logError("INTEGRACAO_OPD_MANUAL", err);
    return { success: false as const, error: "Erro ao sincronizar a OPD." };
  }
}

/* ---------- importar as OPDs já finalizadas ---------- */

/**
 * Traz as OPDs que finalizaram antes de a integração existir.
 *
 * Pula as já sincronizadas e as pendentes (essas dependem de alguém completar
 * o cadastro no Portal; o botão de cada linha refaz). Para por tempo e diz
 * quantas faltam — a tela chama de novo.
 */
export async function importarOpdsFinalizadas() {
  await requireRoleOrThrow(...PAPEIS);

  if (!integracaoConfigurada()) {
    return { success: false as const, error: NAO_CONFIGURADA };
  }

  const inicio = Date.now();
  try {
    const noPortal = await listarOpdsFinalizadas();
    const jaVistas = await db.sincronizacaoOpd.findMany({
      where: {
        numeroOpd: { in: noPortal },
        status: { in: ["SINCRONIZADA", "PENDENTE"] },
      },
      select: { numeroOpd: true },
    });
    const pular = new Set(jaVistas.map((s) => s.numeroOpd));
    const fila = noPortal.filter((n) => !pular.has(n));

    let sincronizadas = 0;
    let pendentes = 0;
    let erros = 0;
    let processadas = 0;

    for (const numero of fila) {
      if (Date.now() - inicio > ORCAMENTO_IMPORTACAO_MS) break;
      processadas++;
      try {
        const r = await sincronizarOpd(numero, "MANUAL");
        if (r.status === "SINCRONIZADA") sincronizadas++;
        else pendentes++;
      } catch {
        // Já registrado na linha da OPD; segue para a próxima.
        erros++;
      }
    }

    revalidar();
    return {
      success: true as const,
      sincronizadas,
      pendentes,
      erros,
      restantes: fila.length - processadas,
    };
  } catch (err) {
    revalidar();
    if (err instanceof PortalIndisponivel) {
      return { success: false as const, error: err.message };
    }
    logError("INTEGRACAO_OPD_IMPORTAR", err);
    return { success: false as const, error: "Erro ao importar as OPDs." };
  }
}

/* ---------- senha provisória ---------- */

/**
 * Gera a senha provisória de um cliente para o comercial repassar.
 *
 * A senha volta uma única vez, para a tela mostrar; aqui só fica o hash. A
 * conta passa a exigir troca no primeiro acesso. Gerar de novo invalida a
 * anterior — é o caminho quando o cliente perdeu a mensagem.
 */
export async function gerarSenhaProvisoria(userId: unknown) {
  await requireRoleOrThrow(...PAPEIS);

  const id = z.string().min(1).safeParse(userId);
  if (!id.success) return { success: false as const, error: "Conta inválida." };

  try {
    const user = await db.user.findUnique({
      where: { id: id.data },
      select: { role: true },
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

    revalidatePath("/admin/portal-pili");
    return { success: true as const, senha };
  } catch (err) {
    logError("INTEGRACAO_SENHA_PROVISORIA", err);
    return { success: false as const, error: "Erro ao gerar a senha." };
  }
}
