import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Liberação do catálogo pelo WhatsApp.
 *
 * 1. O visitante preenche o formulário; o servidor confere tudo e pede ao
 *    Portal Pili que o robô mande ao WhatsApp informado "recebemos um pedido
 *    do catálogo com este WhatsApp", com os botões Confirmar e Não fui eu.
 * 2. A página pergunta de tempos em tempos; quando a pessoa toca em Confirmar
 *    no celular, o lead é gravado e o navegador recebe o cookie que abre o
 *    PDF. Só o dono do número consegue confirmar.
 *
 * O pedido fica com o navegador, assinado com HMAC: nada é gravado antes da
 * confirmação, e ninguém troca o identificador nem os dados sem invalidar a
 * assinatura. Os dados no pedido são os que o próprio visitante digitou.
 */

/** Prazo para confirmar. O portal procura a resposta dentro do mesmo prazo. */
export const MINUTOS_PARA_CONFIRMAR = 30;

export const COOKIE_CATALOGO = "pili_catalogo";
export const DIAS_DO_COOKIE = 30;

export interface DadosDoPedido {
  name: string;
  email: string;
  phone: string;
  company: string;
  cnpj?: string;
  country: string;
  pageUrl?: string;
}

export interface PedidoDeLiberacao {
  dados: DadosDoPedido;
  /** Identifica o pedido no portal (a mensagem enviada e a resposta). */
  id: string;
  /** Fim do prazo, em ms desde 1970. */
  expira: number;
}

function assinar(finalidade: string, texto: string): string {
  const segredo = process.env.AUTH_SECRET;
  if (!segredo) throw new Error("AUTH_SECRET ausente");
  return createHmac("sha256", segredo)
    .update(`catalogo:${finalidade}:${texto}`)
    .digest("base64url");
}

function assinaturaConfere(finalidade: string, texto: string, assinatura: string): boolean {
  const esperada = Buffer.from(assinar(finalidade, texto));
  const recebida = Buffer.from(assinatura);
  return esperada.length === recebida.length && timingSafeEqual(esperada, recebida);
}

export function criarPedido(dados: DadosDoPedido, agora = Date.now()): PedidoDeLiberacao & { token: string } {
  const pedido: PedidoDeLiberacao = {
    dados,
    id: randomBytes(12).toString("base64url"),
    expira: agora + MINUTOS_PARA_CONFIRMAR * 60_000,
  };
  const corpo = Buffer.from(JSON.stringify(pedido)).toString("base64url");
  return { ...pedido, token: `${corpo}.${assinar("pedido", corpo)}` };
}

/** O pedido, se a assinatura conferir. O prazo quem confere é quem chama. */
export function lerPedido(token: unknown): PedidoDeLiberacao | null {
  if (typeof token !== "string" || token.length > 4_000) return null;
  const [corpo, assinatura] = token.split(".");
  if (!corpo || !assinatura || !assinaturaConfere("pedido", corpo, assinatura)) return null;
  try {
    return JSON.parse(Buffer.from(corpo, "base64url").toString("utf8")) as PedidoDeLiberacao;
  } catch {
    return null;
  }
}

/** Valor do cookie de catálogo liberado: o prazo e a assinatura dele. */
export function valorDoCookie(agora = Date.now()): string {
  const expira = String(agora + DIAS_DO_COOKIE * 86_400_000);
  return `${expira}.${assinar("liberado", expira)}`;
}

export function cookieValido(valor: string | undefined, agora = Date.now()): boolean {
  if (!valor) return false;
  const [expira, assinatura] = valor.split(".");
  if (!expira || !assinatura || !/^\d+$/.test(expira)) return false;
  return Number(expira) > agora && assinaturaConfere("liberado", expira, assinatura);
}
