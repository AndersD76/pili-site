import { apenasDigitos, cnpjValido } from "@/lib/documento";

/**
 * Razão social pelo CNPJ, no navegador: chama `/api/cnpj/[cnpj]`, que consulta
 * a BrasilAPI. Usado pelo formulário de orçamento e pelo do catálogo, que
 * preenchem a empresa sozinhos quando o CNPJ é válido.
 */
export type EmpresaPeloCnpj =
  | { status: "ok"; razaoSocial: string }
  | { status: "inexistente" }
  | { status: "encerrada" }
  /** CPF, CNPJ incompleto ou serviço fora do ar: não há o que mostrar. */
  | { status: "nada" };

export async function buscarEmpresaPeloCnpj(valor: string): Promise<EmpresaPeloCnpj> {
  const digitos = apenasDigitos(valor);
  if (digitos.length !== 14 || !cnpjValido(digitos)) return { status: "nada" };

  try {
    const res = await fetch(`/api/cnpj/${digitos}`);
    const dados = (await res.json()) as {
      status: string;
      razaoSocial?: string;
      encerrada?: boolean;
    };
    if (dados.status === "inexistente") return { status: "inexistente" };
    if (dados.status !== "ok" || !dados.razaoSocial) return { status: "nada" };
    if (dados.encerrada) return { status: "encerrada" };
    return { status: "ok", razaoSocial: dados.razaoSocial };
  } catch {
    // Sem resposta o formulário segue sem preencher: o servidor confere de novo.
    return { status: "nada" };
  }
}
