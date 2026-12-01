import "server-only";
import type { SincronizacaoStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { logError } from "@/lib/prisma-errors";
import { aplicarSnapshot, marcarRemovido, Pendencia } from "./aplicar";
import { nomeDoCliente, type EventoPortal } from "./contrato";
import { buscarSnapshot, PortalIndisponivel } from "./portal-api";

/**
 * Traz um equipamento do Portal Pili: busca o snapshot, grava e deixa
 * registrado o que aconteceu, para o painel mostrar.
 */

export type Evento = EventoPortal | "MANUAL";

export interface ResultadoSincronizacao {
  status: SincronizacaoStatus;
  motivo: string | null;
  contaCriada: boolean;
}

async function registrar(
  codigo: string,
  evento: Evento,
  dados: {
    status: SincronizacaoStatus;
    motivo: string | null;
    clienteNome?: string | null;
    equipmentId?: string | null;
  },
) {
  try {
    await db.sincronizacaoPortal.upsert({
      where: { codigo },
      create: { codigo, ultimoEvento: evento, tentativas: 1, ...dados },
      update: {
        ultimoEvento: evento,
        tentativas: { increment: 1 },
        status: dados.status,
        motivo: dados.motivo,
        ...(dados.clienteNome !== undefined && { clienteNome: dados.clienteNome }),
        ...(dados.equipmentId !== undefined && { equipmentId: dados.equipmentId }),
      },
    });
  } catch (err) {
    // O registro é para o painel; perder um não pode esconder o erro original.
    logError("INTEGRACAO_PORTAL_REGISTRO", err);
  }
}

/**
 * Sincroniza um equipamento pelo código `EQ-`.
 *
 * - `SINCRONIZADA`: gravado.
 * - `REMOVIDA`: o Portal respondeu 404; a cópia do site ficou oculta.
 * - `PENDENTE`: falta dado no Portal (repetir não resolve).
 *
 * @throws PortalIndisponivel quando a falha é de comunicação; outros erros
 *   quando o banco falha. Em ambos quem chamou responde para o Portal
 *   tentar de novo.
 */
export async function sincronizarEquipamento(
  codigo: string,
  evento: Evento,
): Promise<ResultadoSincronizacao> {
  let snapshot;
  try {
    snapshot = await buscarSnapshot(codigo);
  } catch (err) {
    await registrar(codigo, evento, {
      status: "ERRO",
      motivo: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }

  if (!snapshot) {
    const escondidos = await marcarRemovido(codigo);
    const motivo =
      escondidos > 0
        ? "O Portal não entrega mais este equipamento; ele ficou oculto para o cliente."
        : "O Portal não tem este equipamento entregue.";
    await registrar(codigo, evento, { status: "REMOVIDA", motivo });
    return { status: "REMOVIDA", motivo, contaCriada: false };
  }

  const clienteNome = nomeDoCliente(snapshot.cliente);

  try {
    const r = await aplicarSnapshot(snapshot);
    const motivo = r.observacoes.length > 0 ? r.observacoes.join(" ") : null;
    await registrar(codigo, evento, {
      status: "SINCRONIZADA",
      motivo,
      clienteNome,
      equipmentId: r.equipmentId,
    });
    return { status: "SINCRONIZADA", motivo, contaCriada: r.contaCriada };
  } catch (err) {
    if (err instanceof Pendencia) {
      await registrar(codigo, evento, {
        status: "PENDENTE",
        motivo: err.message,
        clienteNome,
      });
      return { status: "PENDENTE", motivo: err.message, contaCriada: false };
    }

    if (!(err instanceof PortalIndisponivel)) {
      logError("INTEGRACAO_PORTAL_GRAVAR", err);
    }
    await registrar(codigo, evento, {
      status: "ERRO",
      motivo:
        err instanceof PortalIndisponivel
          ? err.message
          : "Erro inesperado ao gravar. Veja os logs do site.",
      clienteNome,
    });
    throw err;
  }
}
