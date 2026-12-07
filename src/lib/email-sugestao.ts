/**
 * Erro de digitação no provedor do e-mail ("gmial.com", "hotmal.com").
 *
 * Um e-mail errado no domínio perde o lead tanto quanto um inventado, e quem
 * errou não percebe. A sugestão aparece no próprio campo, antes do envio.
 * Roda no navegador e no servidor; a conferência de que o domínio recebe
 * e-mail (DNS) fica em `email-dominio.ts`, só no servidor.
 */

/** Provedores para os quais vale sugerir a correção. */
const PROVEDORES = [
  "gmail.com",
  "hotmail.com",
  "hotmail.com.br",
  "outlook.com",
  "outlook.com.br",
  "yahoo.com",
  "yahoo.com.br",
  "icloud.com",
  "terra.com.br",
];

/**
 * Domínios reais a uma letra de um provedor acima: nunca viram sugestão.
 * `mail.com` e `email.com` estão a uma letra de `gmail.com`.
 */
const LEGITIMOS = new Set([
  ...PROVEDORES,
  "mail.com",
  "email.com",
  "live.com",
  "msn.com",
  "me.com",
  "uol.com.br",
  "bol.com.br",
  "ig.com.br",
  "globo.com",
  "r7.com",
]);

/**
 * Distância de edição com troca de letras vizinhas contando como um erro só
 * ("gmial" → "gmail"). Só interessa saber se é 0 ou 1.
 */
function distancia(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + custo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
      }
    }
  }
  return d[a.length]![b.length]!;
}

/**
 * O e-mail corrigido, quando o domínio está a uma letra de um provedor
 * conhecido; `null` quando não há o que sugerir.
 */
export function sugestaoDeEmail(email: string): string | null {
  const arroba = email.lastIndexOf("@");
  if (arroba < 1) return null;
  const usuario = email.slice(0, arroba);
  const dominio = email.slice(arroba + 1).trim().toLowerCase();
  if (!dominio || LEGITIMOS.has(dominio)) return null;

  const provedor = PROVEDORES.find((p) => distancia(dominio, p) === 1);
  return provedor ? `${usuario}@${provedor}` : null;
}
