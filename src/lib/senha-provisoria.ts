import { randomInt } from "node:crypto";

/**
 * Sem caracteres que se confundem (0/O, 1/l/I): o comercial dita esta senha
 * por telefone ou WhatsApp.
 */
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghijkmnpqrstuvwxyz";

/**
 * Senha provisória sorteada com gerador criptográfico. Quem a recebe é
 * obrigado a trocar no primeiro acesso (`mustChangePassword`).
 */
export function senhaProvisoria(tamanho = 12): string {
  let saida = "";
  for (let i = 0; i < tamanho; i++) {
    saida += ALFABETO[randomInt(ALFABETO.length)];
  }
  return saida;
}
