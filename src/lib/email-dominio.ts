import "server-only";
import { Resolver } from "node:dns/promises";

/**
 * O domínio do e-mail existe e recebe e-mail?
 *
 * Os leads do catálogo vinham com qualquer e-mail: `gfd@sdf.ccom`,
 * `caontao@asdas.com.br`. O formato passava; o domínio não existe. A consulta
 * ao DNS (registro MX) é gratuita e leva milissegundos:
 *
 * - domínio inexistente (`sdf.ccom`, `gmail.con`) → recusa;
 * - domínio sem servidor de e-mail (`hotmal.com`) ou que recusa e-mail de
 *   propósito (`gmail.com.br`, "null MX") → recusa;
 * - e-mail temporário (mailinator, yopmail…) → recusa.
 *
 * Não confirma que a caixa existe — isso só mandando um e-mail —, mas barra o
 * domínio inventado. Se o DNS não responder, o e-mail passa: falha de
 * infraestrutura não é motivo para recusar um cliente.
 */

export type VerificacaoEmail =
  | "ok"
  | "inexistente"
  | "sem_email"
  | "descartavel"
  | "indisponivel";

/** E-mails temporários mais usados para driblar cadastro. */
const DESCARTAVEIS = new Set([
  "mailinator.com",
  "yopmail.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "sharklasers.com",
  "10minutemail.com",
  "temp-mail.org",
  "tempmail.com",
  "tempmail.net",
  "tempmailo.com",
  "throwawaymail.com",
  "trashmail.com",
  "getnada.com",
  "maildrop.cc",
  "dispostable.com",
  "fakeinbox.com",
  "mohmal.com",
  "emailondeck.com",
  "mintemail.com",
  "tempr.email",
  "discard.email",
  "mailnesia.com",
  "spamgourmet.com",
]);

export const MENSAGEM_EMAIL: Record<
  Exclude<VerificacaoEmail, "ok" | "indisponivel">,
  string
> = {
  inexistente: "Este e-mail não existe — confira o que vem depois do @",
  sem_email: "Este endereço não recebe e-mail — confira o que vem depois do @",
  descartavel: "Use um e-mail permanente, não um temporário",
};

export async function verificarEmail(email: string): Promise<VerificacaoEmail> {
  const dominio = email.slice(email.lastIndexOf("@") + 1).trim().toLowerCase();
  if (!dominio) return "inexistente";
  if (DESCARTAVEIS.has(dominio)) return "descartavel";

  const resolver = new Resolver({ timeout: 2_500, tries: 2 });
  try {
    const mx = await resolver.resolveMx(dominio);
    // RFC 7505: um MX "." (vazio) diz que o domínio não recebe e-mail.
    const servidores = mx.filter((m) => m.exchange && m.exchange !== ".");
    return servidores.length > 0 ? "ok" : "sem_email";
  } catch (erro) {
    const codigo = (erro as { code?: string }).code;
    if (codigo === "ENOTFOUND") return "inexistente";
    if (codigo === "ENODATA") return "sem_email";
    // Timeout, SERVFAIL, rede: sem resposta não é "não existe".
    return "indisponivel";
  }
}
