import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Segredo compartilhado com o Portal Pili, nos dois sentidos: o Portal o envia
 * ao avisar que um equipamento mudou, e o site o envia ao buscar o snapshot e
 * os arquivos. Vai no cabeçalho `x-integracao-segredo`.
 */
export const CABECALHO_SEGREDO = "x-integracao-segredo";

/** Domínio www: a raiz portalpili.com.br não tem DNS. */
const PORTAL_PADRAO = "https://www.portalpili.com.br";

export function segredoIntegracao(): string | null {
  return process.env.PORTAL_PILI_INTEGRACAO_SEGREDO || null;
}

export function urlPortal(): string {
  const url = process.env.PORTAL_PILI_URL || PORTAL_PADRAO;
  return url.replace(/\/+$/, "");
}

/** Sem o segredo não há integração; o endereço tem padrão. */
export function integracaoConfigurada(): boolean {
  return Boolean(segredoIntegracao());
}

/**
 * Compara em tempo constante. Os dois lados passam por SHA-256 antes, para que
 * o tamanho do valor recebido também não vaze pela comparação.
 */
export function segredoConfere(recebido: string | null): boolean {
  const esperado = segredoIntegracao();
  if (!esperado || !recebido) return false;

  const a = createHash("sha256").update(recebido).digest();
  const b = createHash("sha256").update(esperado).digest();
  return timingSafeEqual(a, b);
}
