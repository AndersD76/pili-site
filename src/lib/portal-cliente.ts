import type { Prisma } from "@prisma/client";

/**
 * Regras e rótulos do portal do cliente compartilhados entre as páginas.
 */

/**
 * Equipamentos que o cliente vê: os dele, menos os que o Portal Pili deixou
 * de entregar. Toda consulta do portal passa por aqui — inclusive o download
 * de documento e a abertura de chamado.
 */
export function equipamentoVisivel(
  userId: string,
): Prisma.ClientEquipmentWhereInput {
  return { userId, removidoNoPortalEm: null };
}

/** Avisos que o cliente vê: os dele, de equipamento visível. */
export function avisoVisivel(userId: string): Prisma.CustomerNoticeWhereInput {
  return {
    userId,
    OR: [{ equipmentId: null }, { equipment: { removidoNoPortalEm: null } }],
  };
}

export const NIVEL_AVISO: Record<string, { rotulo: string; cor: string }> = {
  URGENTE: { rotulo: "Urgente", cor: "bg-red-50 text-red-700" },
  ATENCAO: { rotulo: "Atenção", cor: "bg-amber-50 text-amber-700" },
  INFO: { rotulo: "Informativo", cor: "bg-blue-50 text-blue-700" },
};

export const TIPO_AVISO: Record<string, string> = {
  PREVENTIVA: "Preventiva",
  GARANTIA: "Garantia",
  NR12: "NR-12",
  ATENDIMENTO: "Atendimento",
  QUESTIONARIO: "Questionário",
  PESQUISA: "Pesquisa",
};

/** Situação do equipamento no Portal. */
export const SITUACAO_EQUIPAMENTO: Record<string, { rotulo: string; cor: string }> = {
  INSTALADO: { rotulo: "Instalado", cor: "bg-emerald-50 text-emerald-700" },
  DESATIVADO: { rotulo: "Desativado", cor: "bg-gray-100 text-gray-600" },
  CADASTRADO: { rotulo: "Cadastrado", cor: "bg-blue-50 text-blue-700" },
};

/** Status dos chamados abertos pelo cliente no site. */
export const STATUS_CHAMADO = {
  ABERTA: { rotulo: "Aberto", cor: "bg-amber-50 text-amber-700" },
  EM_ANDAMENTO: { rotulo: "Em andamento", cor: "bg-blue-50 text-blue-700" },
  CONCLUIDA: { rotulo: "Concluído", cor: "bg-emerald-50 text-emerald-700" },
  CANCELADA: { rotulo: "Cancelado", cor: "bg-gray-100 text-gray-500" },
} as const;

/**
 * Cor do atendimento do Portal pelo status cru. O rótulo legível vem pronto do
 * Portal; aqui só se escolhe a cor.
 */
export function corStatusPortal(status: string): string {
  switch (status.toUpperCase()) {
    case "CONCLUIDO":
    case "FECHADO":
      return "bg-emerald-50 text-emerald-700";
    case "CANCELADO":
      return "bg-gray-100 text-gray-500";
    case "AGENDADO":
    case "EM_ANDAMENTO":
    case "EM_ESPERA":
    case "AGUARDANDO_PECAS":
      return "bg-blue-50 text-blue-700";
    default:
      return "bg-amber-50 text-amber-700";
  }
}
