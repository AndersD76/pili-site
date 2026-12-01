import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Segredo compartilhado com o Portal Pili, nos dois sentidos: o Portal o envia
 * ao avisar que uma OPD finalizou, e o site o envia ao buscar a OPD e os
 * arquivos. Vai no cabeçalho `x-integracao-segredo`.
 */
export const CABECALHO_SEGREDO = "x-integracao-segredo";

export function segredoIntegracao(): string | null {
  return process.env.PORTAL_PILI_INTEGRACAO_SEGREDO || null;
}

export function urlPortal(): string | null {
  const url = process.env.PORTAL_PILI_URL;
  return url ? url.replace(/\/+$/, "") : null;
}

/** Endereço e segredo presentes. */
export function integracaoConfigurada(): boolean {
  return Boolean(urlPortal() && segredoIntegracao());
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
