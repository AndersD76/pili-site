import "server-only";
import {
  CABECALHO_SEGREDO,
  segredoIntegracao,
  urlPortal,
} from "@/lib/integracao-portal/segredo";

/**
 * O WhatsApp do Robô PILI, pelo Portal Pili.
 *
 * O catálogo só libera depois que o visitante manda um código do próprio
 * WhatsApp para o número do robô. O portal recebe a mensagem (é ele que está
 * ligado ao WhatsApp) e responde ao site quem mandou. As rotas de lá são
 * `/api/integracao/site/whatsapp*`, com o segredo compartilhado no header
 * `x-integracao-segredo` (ver `integracao-portal/segredo.ts`).
 *
 * Nunca lança: sem configuração, portal fora do ar ou robô desconectado, a
 * resposta é "indisponível" e o catálogo não libera.
 */

const TIMEOUT_MS = 6_000;

async function perguntar<T>(caminho: string): Promise<T | null> {
  const segredo = segredoIntegracao();
  if (!segredo) return null;
  try {
    const res = await fetch(`${urlPortal()}${caminho}`, {
      headers: { [CABECALHO_SEGREDO]: segredo },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error("[PORTAL_WHATSAPP]", caminho.split("/").slice(0, 5).join("/"), res.status);
      return null;
    }
    const corpo = (await res.json()) as { success?: boolean; data?: T };
    return corpo.success ? (corpo.data ?? null) : null;
  } catch (err) {
    console.error("[PORTAL_WHATSAPP]", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Só os dígitos do número do robô, ou `null` se ele não estiver conectado. */
export async function numeroDoRobo(): Promise<string | null> {
  const dados = await perguntar<{ conectado: boolean; numero: string | null }>(
    "/api/integracao/site/whatsapp",
  );
  return dados?.conectado && dados.numero ? dados.numero.replace(/\D/g, "") : null;
}

export type ConferenciaCodigo =
  | { status: "confirmado"; numero: string | null }
  | { status: "aguardando" }
  | { status: "indisponivel" };

/**
 * O código já chegou no WhatsApp do robô? `numero` é quem mandou (só dígitos,
 * com o DDI) — nulo quando o WhatsApp não informou o telefone.
 */
export async function conferirCodigo(codigo: string): Promise<ConferenciaCodigo> {
  const dados = await perguntar<{ confirmado: boolean; numero: string | null }>(
    `/api/integracao/site/whatsapp/codigo/${encodeURIComponent(codigo)}`,
  );
  if (!dados) return { status: "indisponivel" };
  if (!dados.confirmado) return { status: "aguardando" };
  return { status: "confirmado", numero: dados.numero ? dados.numero.replace(/\D/g, "") : null };
}
