import type { Role } from "@prisma/client";
import { apenasDigitos, mascaraDocumento } from "@/lib/documento";
import type { ClientePortal } from "./contrato";

/**
 * Qual conta do site recebe o equipamento — decidido sem banco, para poder
 * ser testado. Ordem: CPF/CNPJ (identifica a empresa), depois e-mail. Sem
 * nenhuma das duas, cria uma conta nova sem senha.
 */

export interface ChavesDoCliente {
  /** Só dígitos, e só quando tem tamanho de CPF ou CNPJ. */
  documento: string | null;
  /** As formas em que o documento pode estar gravado: dígitos e com máscara. */
  documentoFormas: string[];
  email: string | null;
}

export function chavesDoCliente(c: ClientePortal): ChavesDoCliente {
  const digitos = apenasDigitos(c.cpf_cnpj ?? "");
  const documento =
    digitos.length === 11 || digitos.length === 14 ? digitos : null;
  const email = c.email?.trim().toLowerCase() || null;
  return {
    documento,
    documentoFormas: documento ? [documento, mascaraDocumento(documento)] : [],
    email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null,
  };
}

export interface ContaEncontrada {
  id: string;
  role: Role;
}

export type DecisaoConta =
  | { tipo: "EXISTENTE"; userId: string }
  | { tipo: "CRIAR"; email: string }
  | { tipo: "PENDENTE"; motivo: string };

/**
 * @param porDocumento conta de cliente com o mesmo CPF/CNPJ (a mais antiga)
 * @param porEmail     qualquer conta com o mesmo e-mail
 */
export function decidirConta(
  chaves: ChavesDoCliente,
  porDocumento: ContaEncontrada | null,
  porEmail: ContaEncontrada | null,
): DecisaoConta {
  if (porDocumento) return { tipo: "EXISTENTE", userId: porDocumento.id };

  if (porEmail) {
    // Equipamento de cliente não pode cair na conta de alguém da equipe —
    // daria a um funcionário a ficha de outro cliente como se fosse dele.
    if (porEmail.role !== "CLIENTE") {
      return {
        tipo: "PENDENTE",
        motivo:
          "O e-mail do cliente no CRM do Portal pertence a uma conta da equipe PILI no site. Corrija o e-mail do cliente no Portal.",
      };
    }
    return { tipo: "EXISTENTE", userId: porEmail.id };
  }

  if (!chaves.email) {
    return {
      tipo: "PENDENTE",
      motivo:
        "O cliente não tem conta no site e o CRM do Portal não tem um e-mail válido dele para criar uma.",
    };
  }

  return { tipo: "CRIAR", email: chaves.email };
}
