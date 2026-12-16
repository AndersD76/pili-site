/**
 * Campanhas com link por pessoa: regras puras (sem banco), usadas pelo painel,
 * pela rota /c/<token> e pela API de eventos.
 *
 * Daniel, 16/12/2026: "quem abrir a msg deve gravar no site; no site, nao no
 * portal; vamos passar a fazer mais campanhas". Cada destinatario recebe um
 * link /c/<token>; a pagina da campanha registra abriu, iniciou, assistiu ate
 * o fim e clicou em "Conhecer a PILI". Os textos de WhatsApp e e-mail sao
 * modelos com {nome}, {empresa}, {cidade}, {uf} e {link}. Nada e enviado pelo
 * site: o painel so copia o texto ou abre o rascunho do WhatsApp.
 */

export const TIPOS_EVENTO = ["abriu", "iniciou", "assistiu_fim", "clicou_conhecer"] as const;
export type TipoEvento = (typeof TIPOS_EVENTO)[number];

export const TIPO_PARA_ENUM = {
  abriu: "ABRIU",
  iniciou: "INICIOU",
  assistiu_fim: "ASSISTIU_FIM",
  clicou_conhecer: "CLICOU_CONHECER",
} as const satisfies Record<TipoEvento, string>;

/** Textos padrao de uma campanha nova (o primeiro uso foi o Natal 2026). */
export const TEXTO_WHATSAPP_PADRAO =
  "Prezado(a) {nome}, da {empresa} ({cidade}/{uf}), a equipe PILI preparou uma mensagem de Natal especial para você. Abra com o som ligado 🔊\n{link}\nBoas festas!\nPILI – Erechim (RS)";

export const EMAIL_ASSUNTO_PADRAO = "Uma mensagem de Natal da PILI para você";

export const EMAIL_CORPO_PADRAO = [
  "Prezado(a) {nome},",
  "",
  "Neste fim de ano, preparamos uma mensagem especial para agradecer a parceria da {empresa} em 2026.",
  "",
  "Abrir a mensagem de Natal: {link}",
  "",
  "Recomendamos abrir com o som ligado.",
  "",
  "Desejamos a você, à sua família e à sua equipe um feliz Natal e um 2027 de saúde, paz e safra farta.",
  "",
  "Atenciosamente,",
  "PILI – Erechim (RS)",
].join("\n");

/** A campanha que ja nasce cadastrada (versao aprovada pela direcao). */
export const CAMPANHA_NATAL_2026 = {
  nome: "Natal 2026",
  slug: "natal-2026",
  paginaDestino: "/natal/animado",
  textoWhatsapp: TEXTO_WHATSAPP_PADRAO,
  emailAssunto: EMAIL_ASSUNTO_PADRAO,
  emailCorpo: EMAIL_CORPO_PADRAO,
};

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Token de 10 caracteres base62 (~59 bits), sem vies de modulo. */
export function gerarToken(tamanho = 10): string {
  let saida = "";
  while (saida.length < tamanho) {
    for (const b of globalThis.crypto.getRandomValues(new Uint8Array(tamanho * 2))) {
      // 248 = 4 * 62: descarta o resto para nao favorecer os primeiros simbolos.
      if (b < 248) saida += BASE62[b % 62];
      if (saida.length === tamanho) break;
    }
  }
  return saida;
}

export function tokenValido(token: string): boolean {
  return /^[0-9A-Za-z]{8,32}$/.test(token);
}

/** Tira o prefixo de idioma: /pt-BR/natal/animado -> /natal/animado. */
export function normalizarPagina(caminho: string): string {
  let p = caminho.split("?")[0]!.split("#")[0]!.trim();
  if (!p.startsWith("/")) p = `/${p}`;
  p = p.replace(/^\/(pt-BR|en|es)(?=\/|$)/, "");
  p = p.replace(/\/+$/, "");
  return p === "" ? "/" : p;
}

export interface DadosPessoa {
  nome: string;
  empresa?: string | null;
  cidade?: string | null;
  uf?: string | null;
}

/** Troca as variaveis; a que faltar vira texto vazio, sem deixar "{empresa}". */
export function preencherTexto(modelo: string, pessoa: DadosPessoa, link: string): string {
  const valores: Record<string, string> = {
    nome: pessoa.nome?.trim() ?? "",
    empresa: pessoa.empresa?.trim() ?? "",
    cidade: pessoa.cidade?.trim() ?? "",
    uf: pessoa.uf?.trim().toUpperCase() ?? "",
    link,
  };
  let texto = modelo.replace(/\{(nome|empresa|cidade|uf|link)\}/g, (_, k: string) => valores[k] ?? "");
  // Sem cidade ou UF: "(/)" some; "(Erechim/)" vira "(Erechim)"; "(/RS)" vira "(RS)".
  texto = texto
    .replace(/ ?\(\s*\/\s*\)/g, "")
    .replace(/\(([^()/\n]+)\/\s*\)/g, "($1)")
    .replace(/\(\s*\/([^()/\n]+)\)/g, "($1)");
  // Sem empresa: ", da , a equipe" vira ", a equipe".
  texto = texto.replace(/,? da\s*(?=[,.\n])/g, "");
  return texto.replace(/[ \t]{2,}/g, " ");
}

export function linkPessoa(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/c/${token}`;
}

/** So os digitos; sem DDI, poe o 55 do Brasil. Nulo se nao parecer telefone. */
export function telefoneWhatsapp(telefone: string | null | undefined): string | null {
  const digitos = (telefone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (digitos.length < 10) return null;
  if (digitos.startsWith("55") && digitos.length >= 12) return digitos;
  return `55${digitos}`;
}

export function linkWhatsapp(telefone: string | null | undefined, texto: string): string | null {
  const numero = telefoneWhatsapp(telefone);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

export function aparelhoDoAgente(ua: string | null | undefined): "celular" | "computador" | null {
  if (!ua) return null;
  return /Mobi|Android|iPhone|iPad|iPod|Windows Phone/i.test(ua) ? "celular" : "computador";
}

export function navegadorDoAgente(ua: string | null | undefined): string | null {
  if (!ua) return null;
  if (/WhatsApp/i.test(ua)) return "WhatsApp";
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/FBAN|FBAV/i.test(ua)) return "Facebook";
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/SamsungBrowser/.test(ua)) return "Samsung";
  if (/CriOS|Chrome\//.test(ua)) return "Chrome";
  if (/FxiOS|Firefox\//.test(ua)) return "Firefox";
  if (/Safari\//.test(ua)) return "Safari";
  return "Outro";
}

export interface LinhaImportada {
  nome: string;
  empresa: string | null;
  cidade: string | null;
  uf: string | null;
  telefone: string | null;
  email: string | null;
}

const COLUNAS = ["nome", "empresa", "cidade", "uf", "telefone", "email"] as const;
const SINONIMOS: Record<string, (typeof COLUNAS)[number]> = {
  nome: "nome", contato: "nome", cliente: "nome",
  empresa: "empresa", "razao social": "empresa", "razão social": "empresa",
  cidade: "cidade", municipio: "cidade", município: "cidade",
  uf: "uf", estado: "uf",
  telefone: "telefone", fone: "telefone", celular: "telefone", whatsapp: "telefone",
  email: "email", "e-mail": "email",
};

/** Divide uma linha respeitando aspas ("Silva, Joao"). */
function dividir(linha: string, sep: string): string[] {
  const campos: string[] = [];
  let atual = "";
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i]!;
    if (ch === '"') {
      if (aspas && linha[i + 1] === '"') { atual += '"'; i++; } else aspas = !aspas;
    } else if (ch === sep && !aspas) {
      campos.push(atual); atual = "";
    } else atual += ch;
  }
  campos.push(atual);
  return campos.map(c => c.trim());
}

/**
 * Le a lista colada da planilha (tabulacao) ou um CSV (; ou ,). Com cabecalho,
 * as colunas vao pelo nome; sem cabecalho, pela ordem nome, empresa, cidade,
 * uf, telefone, email. Linha sem nome e ignorada.
 */
export function lerLista(texto: string): { linhas: LinhaImportada[]; ignoradas: number } {
  const brutas = texto.replace(/^﻿/, "").split(/\r?\n/).filter(l => l.trim() !== "");
  if (brutas.length === 0) return { linhas: [], ignoradas: 0 };
  const primeira = brutas[0]!;
  const sep = primeira.includes("\t") ? "\t" : primeira.split(";").length >= primeira.split(",").length ? ";" : ",";

  const cab = dividir(primeira, sep).map(c => SINONIMOS[c.toLowerCase()] ?? null);
  const temCabecalho = cab.includes("nome");
  const ordem: ((typeof COLUNAS)[number] | null)[] = temCabecalho ? cab : [...COLUNAS];
  const corpo = temCabecalho ? brutas.slice(1) : brutas;

  const linhas: LinhaImportada[] = [];
  let ignoradas = 0;
  for (const l of corpo) {
    const campos = dividir(l, sep);
    const reg: Record<string, string> = {};
    ordem.forEach((col, i) => { if (col && campos[i]) reg[col] = campos[i]!; });
    if (!reg.nome) { ignoradas++; continue; }
    linhas.push({
      nome: reg.nome,
      empresa: reg.empresa || null,
      cidade: reg.cidade || null,
      uf: reg.uf ? reg.uf.toUpperCase().slice(0, 2) : null,
      telefone: reg.telefone || null,
      email: reg.email ? reg.email.toLowerCase() : null,
    });
  }
  return { linhas, ignoradas };
}

/** Campo de CSV para o Excel (separador ;). */
export function campoCsv(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
