/**
 * Temporada da abertura de Natal: de 1º de dezembro a 6 de janeiro (Dia de
 * Reis), no horário de São Paulo.
 *
 * O servidor decide se a abertura entra no HTML; o script do navegador confere
 * a data de novo, porque páginas estáticas podem ter sido geradas antes de
 * acabar a temporada e só se renovam no próximo deploy.
 */

export interface TemporadaNatal {
  /** Ano que está terminando. */
  ano: number;
  /** Ano que vem. */
  proximo: number;
  /** Chave do localStorage: a abertura aparece uma vez por temporada. */
  chave: string;
}

/** Tempo da abertura até fechar sozinha (a barra vermelha acompanha). */
export const DURACAO_ABERTURA_NATAL_MS = 7500;

const dataSaoPaulo = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function temporadaNatal(agora: Date = new Date()): TemporadaNatal | null {
  const [ano, mes, dia] = dataSaoPaulo.format(agora).split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const inicio = mes === 12 ? ano : mes === 1 && dia <= 6 ? ano - 1 : null;
  if (inicio === null) return null;
  return { ano: inicio, proximo: inicio + 1, chave: `pili-abertura-natal-${inicio}` };
}

/**
 * Roda no <body> antes de qualquer conteúdo pintar: marca `data-natal` no
 * <html> para quem ainda não viu a abertura nesta temporada. O CSS mostra a
 * abertura só com essa marca, então ela não pisca depois da página.
 *
 * Robôs de busca não veem a abertura. `?natal=1` força a exibição (para
 * conferir a animação) sem gastar a vez de quem visita.
 *
 * São Paulo não tem horário de verão desde 2019: UTC-3 o ano inteiro.
 */
export function scriptAberturaNatal(chave: string): string {
  return `try{var h=document.documentElement,k=${JSON.stringify(chave)};if(/[?&]natal=1(&|$)/.test(location.search))h.dataset.natal="mostrar";else{var t=new Date(Date.now()-108e5),m=t.getUTCMonth(),d=t.getUTCDate();if((m===11||(m===0&&d<=6))&&!navigator.webdriver&&!/bot|crawl|spider|slurp/i.test(navigator.userAgent)&&!localStorage.getItem(k)){localStorage.setItem(k,"1");h.dataset.natal="mostrar"}}}catch(e){}`;
}
