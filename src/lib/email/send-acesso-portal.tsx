import { getResend, FROM_EMAIL } from "./client";
import { AcessoPortalEmail } from "./templates/acesso-portal";
import { logError } from "@/lib/prisma-errors";

/** E-mail é enviável por aqui? Sem `RESEND_API_KEY`, não. */
export function emailConfigurado(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

/**
 * Manda ao cliente o e-mail de acesso com a senha provisória.
 *
 * Nunca lança: quem chama mostra a senha à equipe quando o e-mail não sai,
 * para ela repassar por telefone ou WhatsApp.
 *
 * @returns `true` quando o Resend aceitou o envio.
 */
export async function sendAcessoPortalEmail(input: {
  nome: string;
  email: string;
  senha: string;
  urlLogin: string;
}): Promise<boolean> {
  const resend = getResend();
  if (!resend) return false;

  try {
    const r = await resend.emails.send({
      from: FROM_EMAIL,
      to: input.email,
      subject: "Seu acesso ao portal do cliente PILI",
      react: <AcessoPortalEmail {...input} />,
    });
    if (r.error) {
      logError("ACESSO_PORTAL_EMAIL", new Error(r.error.message));
      return false;
    }
    return true;
  } catch (err) {
    logError("ACESSO_PORTAL_EMAIL", err);
    return false;
  }
}
