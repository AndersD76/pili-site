import "server-only";
import {
  CABECALHO_SEGREDO,
  segredoIntegracao,
  urlPortal,
} from "@/lib/integracao-portal/segredo";

/**
 * A confirmação do catálogo pelo WhatsApp, pelo Portal Pili.
 *
 * O portal é quem está ligado ao WhatsApp (o robô usa o número do Comercial):
 * ele manda ao número informado no site a pergunta com os botões Confirmar e
 * Não fui eu, e diz ao site o que a pessoa respondeu. As rotas de lá são
 * `/api/integracao/site/whatsapp/catalogo*`, com o segredo compartilhado no
 * header `x-integracao-segredo` (ver `integracao-portal/segredo.ts`).
 *
 * Nunca lança: sem configuração, portal fora do ar ou robô desconectado, a
 * resposta é "indisponível" e o catálogo não libera.
 */

const TIMEOUT_MS = 8_000;

async function chamar<T>(caminho: string, corpo?: unknown): Promise<T | null> {
  const segredo = segredoIntegracao();
  if (!segredo) return null;
  try {
    const res = await fetch(`${urlPortal()}${caminho}`, {
      method: corpo ? "POST" : "GET",
      headers: {
        [CABECALHO_SEGREDO]: segredo,
        ...(corpo ? { "Content-Type": "application/json" } : {}),
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const dados = (await res.json().catch(() => null)) as
      | { success?: boolean; data?: T; error?: string }
      | null;
    if (!res.ok || !dados?.success) {
      // Sem o pedido nem o telefone no log: só a rota e o motivo.
      console.error("[PORTAL_WHATSAPP]", caminho.split("/").slice(0, 6).join("/"), res.status, dados?.error ?? "");
      return null;
    }
    return (dados.data ?? ({} as T));
  } catch (err) {
    console.error("[PORTAL_WHATSAPP]", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Pede ao robô que mande a confirmação. `telefone` só com dígitos e o código
 * do país (55 no Brasil). `false` quando a mensagem não saiu.
 */
export async function pedirConfirmacaoNoWhatsapp(p: {
  pedido: string;
  telefone: string;
  nome: string;
  idioma: "pt" | "es";
}): Promise<boolean> {
  return (await chamar<object>("/api/integracao/site/whatsapp/catalogo", p)) !== null;
}

export type SituacaoNoWhatsapp =
  | "aguardando"
  | "confirmado"
  | "recusado"
  | "nao_entregue"
  | "inexistente"
  | "indisponivel";

/** A pessoa já tocou em Confirmar (ou em Não fui eu)? */
export async function situacaoNoWhatsapp(pedido: string): Promise<SituacaoNoWhatsapp> {
  const dados = await chamar<{ situacao: SituacaoNoWhatsapp }>(
    `/api/integracao/site/whatsapp/catalogo/${encodeURIComponent(pedido)}`,
  );
  return dados?.situacao ?? "indisponivel";
}
