import "server-only";

/**
 * O WhatsApp do Robô PILI, pelo Portal Pili.
 *
 * O catálogo só libera depois que o visitante manda um código do próprio
 * WhatsApp para o número do robô. O portal recebe a mensagem (é ele que está
 * ligado ao WhatsApp) e responde ao site quem mandou. As rotas de lá são
 * `/api/integracao/site/whatsapp*`, com o segredo compartilhado no header
 * `x-integracao-segredo` — o mesmo `SITE_PILI_INTEGRACAO_SEGREDO` do portal.
 *
 * Nunca lança: sem configuração, portal fora do ar ou robô desconectado, a
 * resposta é "indisponível" e o catálogo não libera.
 */

const URL_PADRAO = "https://www.portalpili.com.br";
const TIMEOUT_MS = 6_000;

function configuracao(): { base: string; segredo: string } | null {
  const segredo = process.env.PORTAL_PILI_INTEGRACAO_SEGREDO?.trim();
  if (!segredo) return null;
  const base = (process.env.PORTAL_PILI_URL?.trim() || URL_PADRAO).replace(/\/+$/, "");
  return { base, segredo };
}

/** `true` quando as variáveis do portal estão no ambiente. */
export function whatsappDoPortalConfigurado(): boolean {
  return configuracao() !== null;
}

async function perguntar<T>(caminho: string): Promise<T | null> {
  const config = configuracao();
  if (!config) return null;
  try {
    const res = await fetch(`${config.base}${caminho}`, {
      headers: { "x-integracao-segredo": config.segredo },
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
