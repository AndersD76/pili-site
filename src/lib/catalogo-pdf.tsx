/* eslint-disable jsx-a11y/alt-text -- @react-pdf/renderer Image nao tem prop alt */
import type { ReactElement } from "react";
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
  Font,
  Svg,
  Path,
  Circle,
  Line,
  Polyline,
  Polygon,
  Rect,
} from "@react-pdf/renderer";
import { join } from "node:path";
import type { FilialTipo, ProductCategory } from "@prisma/client";
import {
  TEXTOS,
  TIPOS_DE_UNIDADE,
  normalizar,
  traduzirChave,
  traduzirValor,
  type LocaleCatalogo,
  type TextosCatalogo,
} from "./catalogo-i18n";

/**
 * O catalogo da PILI em A4 retrato: o mesmo arquivo serve para folhear no
 * site e para mandar pelo WhatsApp, onde quase sempre e aberto no celular — e
 * no celular uma pagina em pe ocupa a tela inteira.
 *
 *   1      capa
 *   2      a PILI
 *   3      linha de tombadores (comparativo, configuracoes e indice)
 *   4      anatomia do tombador
 *   5-8    tombadores por tamanho: 10·11·12, 18·21, 26 e 30 metros
 *   9      tombador movel
 *  10      economizador
 *  11-12   coletores de amostras, fixo e movel
 *  13      projetos especiais (e qualquer produto novo do painel)
 *  14      contato
 *
 * Os numeros e textos de cada produto saem do banco; as fotos sao as de
 * public/catalogo, escolhidas a mao para cada pagina. Produto desativado no
 * painel tira a pagina dele, e o indice se renumera sozinho.
 *
 * Cores e fontes sao as do site (globals.css): neutros pili-*, vermelho
 * safety e as familias Archivo e IBM Plex Mono.
 */

const RED = "#E30613";
const BLACK = "#0A0A0A";
const GRAPHITE = "#1A1A1A";
const STEEL = "#2A2A2A";
const IRON = "#3D3D3D";
const CONCRETE = "#6B6B6B";
const CEMENT = "#9A9A9A";
const MIST = "#D4D4D4";
const PAPER = "#F5F5F5";
const WHITE = "#FFFFFF";

/** A4 retrato, em pontos. */
const W = 595.28;
const H = 841.89;
const M = 40;
/** Largura util entre as margens. */
const CW = W - 2 * M;
const ALTURA_RODAPE = 30;
const ALTURA_HEROI = 300;

/** A imagem da anatomia, de borda a borda (o arquivo tem 959 x 719 px e fundo branco). */
const ANATOMIA = { largura: W, altura: (W * 719) / 959 };

export interface CaixaFoto {
  arquivo: string;
  largura: number;
  altura: number;
  /** PNG com transparencia (o recorte da capa). */
  png?: boolean;
  /** Desenho tecnico: linhas finas pedem JPEG com menos perda. */
  desenho?: boolean;
  /** Onde o recorte ancora quando a foto e mais alta ou larga que a caixa. */
  posicao?: "centre" | "top" | "bottom" | "left" | "right";
}

const APLICACAO = { largura: (CW - 3 * 8) / 4, altura: 150 };
const MOVEL_MINI = { largura: (CW - 2 * 10) / 3, altura: 128 };

/**
 * Fotos fixas do catalogo (public/catalogo) e a caixa de cada uma, em
 * pontos. A montagem recorta cada arquivo exatamente nesse tamanho: o
 * react-pdf estica a imagem, mas nao corta o que sobra.
 */
export const FOTOS = {
  capa: { arquivo: "capa-tombador.png", largura: 330, altura: (330 * 1365) / 768, png: true },
  sobre: { arquivo: "sobre.jpg", largura: W, altura: 250 },
  bebidas: { arquivo: "aplicacao-bebidas.jpg", ...APLICACAO },
  graos: { arquivo: "aplicacao-graos.jpg", ...APLICACAO },
  fertilizantes: { arquivo: "aplicacao-fertilizantes.jpg", ...APLICACAO },
  siderurgia: { arquivo: "aplicacao-siderurgia.jpg", ...APLICACAO },
  anatomia: { arquivo: "anatomia-30m.jpg", ...ANATOMIA, desenho: true },
  tombador10a12: { arquivo: "tombador-10-12.jpg", largura: W, altura: ALTURA_HEROI },
  tombador18e21: { arquivo: "tombador-18-21.jpg", largura: W, altura: ALTURA_HEROI },
  tombador26: { arquivo: "tombador-26.jpg", largura: W, altura: ALTURA_HEROI },
  tombador30: { arquivo: "tombador-30.jpg", largura: W, altura: ALTURA_HEROI },
  movel: { arquivo: "movel.jpg", largura: W, altura: 270 },
  movelTravaChassi: { arquivo: "movel-trava-chassi.jpg", ...MOVEL_MINI },
  movelRodas: { arquivo: "movel-rodas.jpg", ...MOVEL_MINI },
  movelDescarga: { arquivo: "movel-descarga.jpg", ...MOVEL_MINI },
  economizador: { arquivo: "economizador.jpg", largura: 200, altura: 204 },
  coletorFixo: { arquivo: "coletor-fixo.jpg", largura: W, altura: H - 1 },
  coletorMovel: { arquivo: "coletor-movel-1.jpg", largura: 250, altura: 380 },
  coletorGiro: {
    arquivo: "coletor-movel-giro.jpg",
    largura: 250,
    altura: (250 * 341) / 697,
    desenho: true,
  },
  coletorVacuo: {
    arquivo: "coletor-movel-vacuo.jpg",
    largura: 92,
    altura: (92 * 245) / 320,
    desenho: true,
  },
  coletorDimensoes: {
    arquivo: "coletor-movel-dimensoes.jpg",
    largura: 250,
    altura: (250 * 675) / 705,
    desenho: true,
  },
} as const satisfies Record<string, CaixaFoto>;

export type IdFoto = keyof typeof FOTOS;

/** Foto de cada projeto especial conhecido. Produto novo usa a do painel. */
export const FOTO_DO_ESPECIAL: Record<string, string> = {
  "unidade-transbordo": "especial-transbordo.jpg",
  "tombador-com-sistema-de-pesagem": "especial-pesagem.jpg",
  "tombador-de-batatas": "especial-batatas.jpg",
  "tombador-industria-de-sucos": "especial-sucos.jpg",
  "tombador-26m-graos": "especial-26m-cilindro-externo.jpg",
};

/** Chave da foto de um projeto especial no mapa de fotos. */
export const fotoDoEspecial = (slug: string) => `especial:${slug}`;

/** Altura do topo da pagina de especiais ate a grade de cartoes. */
const TOPO_ESPECIAIS = 150;
const VAO_ESPECIAIS = 14;
/** Nome e resumo embaixo da foto de cada cartao. */
const TEXTO_DO_CARTAO = 64;

/**
 * A caixa da foto de cada cartao de projeto especial. Depende de quantos
 * cartoes ha: a grade de tres colunas ocupa a pagina inteira.
 */
export function caixaDoEspecial(cartoes: number): { largura: number; altura: number } {
  const linhas = Math.max(1, Math.ceil(cartoes / 3));
  const disponivel = H - TOPO_ESPECIAIS - ALTURA_RODAPE - 24;
  const porLinha = (disponivel - VAO_ESPECIAIS * (linhas - 1)) / linhas;
  return {
    largura: (CW - 2 * 10) / 3,
    altura: Math.min(200, Math.max(70, porLinha - TEXTO_DO_CARTAO)),
  };
}

/* ------------------------------------------------------------------ */
/* Dados                                                                */
/* ------------------------------------------------------------------ */

export interface ProdutoPdf {
  slug: string;
  category: ProductCategory;
  name: string;
  tagline: string;
  description: string;
  specs: { key: string; value: string }[];
  features: { title: string; description: string; icon: string | null }[];
}

export interface ContatoPdf {
  telefone: string;
  whatsapp: string;
  email: string;
  site: string;
  endereco: string;
  razaoSocial: string;
  cnpj: string;
}

/** Unidade alem da matriz (cadastro de filiais do painel). */
export interface UnidadePdf {
  nome: string;
  tipo: FilialTipo;
  endereco: string;
  cidade: string;
  uf: string;
  cep: string | null;
  telefone: string | null;
}

/** Os tombadores agrupados por pagina, com a foto de cada uma. */
const GRUPOS_DE_TOMBADORES: { foto: IdFoto; slugs: string[] }[] = [
  {
    foto: "tombador10a12",
    slugs: [
      "tombador-caminhao-10m-fixo",
      "tombador-caminhao-11m-fixo",
      "tombador-caminhao-12m-fixo",
    ],
  },
  {
    foto: "tombador18e21",
    slugs: ["tombador-caminhao-18m-fixo", "tombador-caminhao-21m-fixo"],
  },
  { foto: "tombador26", slugs: ["tombador-caminhao-26m-fixo"] },
  { foto: "tombador30", slugs: ["tombador-caminhao-30m-fixo"] },
];
const SLUG_MOVEL = "tombador-21m-movel";
/** A trava chassi do movel ja esta na pagina do movel. */
const SLUG_TRAVA_DO_MOVEL = "trava-chassi-21m-movel-patenteado";
const SLUG_COLETOR_FIXO = "coletor-amostras";
const SLUG_COLETOR_MOVEL = "coletor-de-amostra-de-graos-movel";

export interface PlanoCatalogo {
  grupos: { foto: IdFoto; produtos: ProdutoPdf[] }[];
  movel: ProdutoPdf | null;
  coletorFixo: ProdutoPdf | null;
  coletorMovel: ProdutoPdf | null;
  /** Os projetos especiais e todo produto que nao tem pagina propria. */
  especiais: ProdutoPdf[];
}

/** Distribui os produtos publicados pelas paginas do catalogo. */
export function planejar(produtos: ProdutoPdf[]): PlanoCatalogo {
  const porSlug = new Map(produtos.map((p) => [p.slug, p]));
  const usados = new Set<string>([SLUG_TRAVA_DO_MOVEL]);
  const pegar = (slug: string) => {
    const p = porSlug.get(slug);
    if (p) usados.add(slug);
    return p ?? null;
  };

  const grupos = GRUPOS_DE_TOMBADORES.map((g) => ({
    foto: g.foto,
    produtos: g.slugs.map(pegar).filter((p): p is ProdutoPdf => p !== null),
  })).filter((g) => g.produtos.length > 0);

  const movel = pegar(SLUG_MOVEL);
  const coletorFixo = pegar(SLUG_COLETOR_FIXO);
  const coletorMovel = pegar(SLUG_COLETOR_MOVEL);
  const especiais = produtos.filter((p) => !usados.has(p.slug));

  return { grupos, movel, coletorFixo, coletorMovel, especiais };
}

/** Quantas paginas o plano gera: a capa e uma por secao. */
export function totalDePaginas(plano: PlanoCatalogo): number {
  return (
    1 + // capa
    3 + // a PILI, linha de tombadores, anatomia
    plano.grupos.length +
    (plano.movel ? 1 : 0) +
    1 + // economizador
    (plano.coletorFixo ? 1 : 0) +
    (plano.coletorMovel ? 1 : 0) +
    (plano.especiais.length > 0 ? 1 : 0) +
    1 // contato
  );
}

/** A spec do produto pela chave, sem depender de acento ou caixa. */
function spec(p: ProdutoPdf, ...chaves: string[]) {
  for (const chave of chaves) {
    const alvo = normalizar(chave);
    const achada = p.specs.find((s) => normalizar(s.key) === alvo);
    if (achada) return achada;
  }
  return undefined;
}

/** Comprimento em metros: "10.000 mm" -> 10. Sem a spec, o numero do slug. */
function metrosDe(p: ProdutoPdf): number | null {
  const comprimento = spec(p, "Comprimento");
  if (comprimento) {
    const m = comprimento.value
      .replace(/\./g, "")
      .replace(",", ".")
      .match(/([\d.]+)\s*(mm|m)\b/i);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n)) return m[2]!.toLowerCase() === "mm" ? n / 1000 : n;
    }
  }
  const doSlug = p.slug.match(/(\d+)m/);
  return doSlug ? Number(doSlug[1]) : null;
}

/** Primeiro numero de um valor: "40 t" -> 40. */
function numeroDe(valor: string | undefined): number | null {
  const m = valor?.replace(/\./g, "").replace(",", ".").match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

const formatar = (n: number, locale: LocaleCatalogo) =>
  n.toLocaleString(locale === "es" ? "es-419" : "pt-BR");

/** "4" -> "04": o rodape e o indice mostram o numero igual. */
const dois = (n: number) => String(n).padStart(2, "0");

/** Valores diferentes de uma spec entre os produtos: "40 t" ou "80 t / 90 t". */
function valoresDe(produtos: ProdutoPdf[], locale: LocaleCatalogo, ...chaves: string[]) {
  const valores = produtos
    .map((p) => spec(p, ...chaves)?.value)
    .filter((v): v is string => Boolean(v))
    .map((v) => traduzirValor(v, locale));
  return [...new Set(valores)].join(" / ");
}

interface LinhaFicha {
  chave: string;
  /** Um valor so quando todos os tamanhos tem o mesmo. */
  valores: string[];
}

/**
 * A ficha tecnica de um grupo de tamanhos. As chaves seguem a ordem do
 * cadastro; a que so um tamanho tem entra logo depois da vizinha dela.
 */
function fichaDoGrupo(produtos: ProdutoPdf[], locale: LocaleCatalogo): LinhaFicha[] {
  const chaves: string[] = [];
  for (const p of produtos) {
    let anterior = -1;
    for (const s of p.specs) {
      const n = normalizar(s.key);
      const existente = chaves.findIndex((c) => normalizar(c) === n);
      if (existente >= 0) {
        anterior = existente;
        continue;
      }
      chaves.splice(anterior + 1, 0, s.key);
      anterior += 1;
    }
  }
  return chaves.map((chave) => {
    const valores = produtos.map((p) => {
      const v = spec(p, chave)?.value;
      return v ? traduzirValor(v, locale) : "—";
    });
    const iguais = valores.every((v) => v === valores[0]);
    return {
      chave: traduzirChave(chave, locale),
      valores: iguais ? [valores[0]!] : valores,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Fontes e estilos                                                     */
/* ------------------------------------------------------------------ */

/**
 * Fontes do site embarcadas em public/fonts: Archivo no texto e nos titulos,
 * IBM Plex Mono nos rotulos e numeros tecnicos. Sem registro, o react-pdf so
 * entrega Helvetica.
 */
let fontesRegistradas = false;
function registrarFontes() {
  if (fontesRegistradas) return;
  const dir = join(process.cwd(), "public", "fonts");
  Font.register({
    family: "Archivo",
    fonts: [
      { src: join(dir, "Archivo-Regular.ttf"), fontWeight: 400 },
      { src: join(dir, "Archivo-SemiBold.ttf"), fontWeight: 600 },
      { src: join(dir, "Archivo-Bold.ttf"), fontWeight: 700 },
      { src: join(dir, "Archivo-Black.ttf"), fontWeight: 900 },
    ],
  });
  Font.register({
    family: "PlexMono",
    fonts: [{ src: join(dir, "IBMPlexMono-Bold.ttf"), fontWeight: 700 }],
  });
  // Sem isto o react-pdf hifeniza no meio da palavra ("Especifica-coes").
  Font.registerHyphenationCallback((palavra) => [palavra]);
  fontesRegistradas = true;
}

const s = StyleSheet.create({
  page: { fontFamily: "Archivo", fontSize: 9, color: BLACK, backgroundColor: WHITE },
  escura: { backgroundColor: GRAPHITE, color: WHITE },

  rotulo: {
    fontFamily: "PlexMono",
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: RED,
  },
  titulo: { fontSize: 26, fontWeight: 900, lineHeight: 1.1, marginTop: 8 },
  lead: { fontSize: 9.5, color: STEEL, lineHeight: 1.55 },
  texto: { fontSize: 8.5, color: STEEL, lineHeight: 1.55 },
  topo: { paddingHorizontal: M, paddingTop: 44 },
  regua: { width: 32, height: 3, backgroundColor: RED },

  secaoTitulo: {
    fontFamily: "PlexMono",
    fontSize: 7,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: BLACK,
    paddingBottom: 5,
    marginBottom: 2,
    borderBottomWidth: 1.5,
    borderBottomColor: BLACK,
  },

  rodape: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: ALTURA_RODAPE,
    paddingHorizontal: M,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 0.75,
    borderTopColor: MIST,
    backgroundColor: WHITE,
  },
  rodapeEscuro: { backgroundColor: BLACK, borderTopColor: STEEL },
  rodapeTexto: { fontSize: 7, color: CONCRETE, letterSpacing: 0.4 },
  rodapeNumero: { fontFamily: "PlexMono", fontSize: 9, fontWeight: 700 },

  /* ---------- ficha tecnica ---------- */
  fichaLinha: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 4,
    borderBottomWidth: 0.75,
    borderBottomColor: MIST,
  },
  fichaCabecalho: {
    flexDirection: "row",
    paddingBottom: 5,
    borderBottomWidth: 1.5,
    borderBottomColor: BLACK,
  },
  fichaChave: { fontSize: 7.5, color: CONCRETE, paddingRight: 6 },
  fichaValor: { fontSize: 7.5, fontWeight: 700, paddingRight: 4 },
  fichaColuna: { fontFamily: "PlexMono", fontSize: 7.5, fontWeight: 700 },

  /* ---------- destaques ---------- */
  destaques: { flexDirection: "row", backgroundColor: PAPER, paddingHorizontal: M },
  destaque: { flex: 1, paddingVertical: 14, paddingRight: 8 },
  destaqueDivisor: { borderLeftWidth: 0.75, borderLeftColor: MIST, paddingLeft: 14 },
  destaqueValor: { fontFamily: "PlexMono", fontSize: 14, fontWeight: 700 },
  destaqueLabel: {
    fontSize: 6.5,
    fontWeight: 600,
    color: CONCRETE,
    letterSpacing: 1.2,
    marginTop: 4,
    textTransform: "uppercase",
  },

  /* ---------- faixa de titulo das paginas de produto ---------- */
  faixa: {
    backgroundColor: GRAPHITE,
    paddingHorizontal: M,
    paddingTop: 18,
    paddingBottom: 18,
  },
  faixaTitulo: { fontSize: 30, fontWeight: 900, color: WHITE, marginTop: 6, lineHeight: 1.05 },

  /* ---------- diferenciais ---------- */
  diferencial: { flexDirection: "row", marginTop: 10 },
  diferencialIcone: { width: 24, paddingTop: 1 },
  diferencialTitulo: { fontSize: 8.5, fontWeight: 700, marginBottom: 2 },
  diferencialTexto: { fontSize: 7.5, color: CONCRETE, lineHeight: 1.45 },
});

/* ------------------------------------------------------------------ */
/* Pecas                                                                */
/* ------------------------------------------------------------------ */

/**
 * Icones de linha desenhados aqui. O campo Feature.icon guarda nomes do
 * lucide, mas o react-pdf so desenha as primitivas de Svg.
 */
function Icone({ nome, cor = BLACK }: { nome: string | null; cor?: string }) {
  const traco = { stroke: cor, strokeWidth: 1.6, fill: "none" };

  function desenho() {
    switch (nome) {
      case "Truck":
        return (
          <>
            <Path d="M2 6 H14 V16 H2 Z" {...traco} />
            <Path d="M14 9 H18 L21 12 V16 H14 Z" {...traco} />
            <Circle cx="7" cy="19" r="2" {...traco} />
            <Circle cx="17" cy="19" r="2" {...traco} />
          </>
        );
      case "Zap":
        return <Path d="M13 2 L4 13 H10 L9 22 L19 10 H12 Z" {...traco} />;
      case "Shield":
        return (
          <>
            <Path d="M12 2 L20 5 V11 C20 16 16 20 12 22 C8 20 4 16 4 11 V5 Z" {...traco} />
            <Polyline points="9,12 11,14 15,9" {...traco} />
          </>
        );
      case "AlertTriangle":
        return (
          <>
            <Path d="M12 3 L22 20 H2 Z" {...traco} />
            <Line x1="12" y1="10" x2="12" y2="14" {...traco} />
            <Line x1="12" y1="17" x2="12" y2="17.6" {...traco} />
          </>
        );
      case "Weight":
        return (
          <>
            <Path d="M6 8 H18 L21 21 H3 Z" {...traco} />
            <Circle cx="12" cy="5" r="2.5" {...traco} />
          </>
        );
      case "Gauge":
        return (
          <>
            <Path d="M3 17 A9 9 0 0 1 21 17" {...traco} />
            <Line x1="12" y1="17" x2="16" y2="11" {...traco} />
          </>
        );
      case "Activity":
        return <Polyline points="2,12 7,12 10,4 15,20 18,12 22,12" {...traco} />;
      case "Wrench":
        return (
          <Path
            d="M17.5 2.5 L14 6 L16.5 8.5 L20 5 A6 6 0 0 1 12.5 12.5 L5 20 L3 18 L10.5 10.5 A6 6 0 0 1 17.5 2.5 Z"
            {...traco}
          />
        );
      case "Timer":
        return (
          <>
            <Circle cx="12" cy="14" r="8" {...traco} />
            <Line x1="12" y1="14" x2="12" y2="9" {...traco} />
            <Line x1="9" y1="2" x2="15" y2="2" {...traco} />
          </>
        );
      case "Factory":
        return (
          <>
            <Path d="M2 21 V11 L9 15 V11 L16 15 V6 H22 V21 Z" {...traco} />
            <Line x1="6" y1="18" x2="6" y2="18.6" {...traco} />
          </>
        );
      case "Ruler":
        return (
          <>
            <Path d="M3 15 L15 3 L21 9 L9 21 Z" {...traco} />
            <Line x1="7" y1="11" x2="10" y2="14" {...traco} />
            <Line x1="11" y1="7" x2="14" y2="10" {...traco} />
          </>
        );
      default:
        return (
          <>
            <Circle cx="12" cy="12" r="4" {...traco} />
            <Circle cx="12" cy="12" r="8.5" {...traco} />
            <Line x1="12" y1="1.5" x2="12" y2="5" {...traco} />
            <Line x1="12" y1="19" x2="12" y2="22.5" {...traco} />
            <Line x1="1.5" y1="12" x2="5" y2="12" {...traco} />
            <Line x1="19" y1="12" x2="22.5" y2="12" {...traco} />
          </>
        );
    }
  }

  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      {desenho()}
    </Svg>
  );
}

function Rodape({
  numero,
  secao,
  t,
  escuro = false,
}: {
  numero: number;
  secao: string;
  t: TextosCatalogo;
  escuro?: boolean;
}) {
  return (
    <View style={escuro ? [s.rodape, s.rodapeEscuro] : s.rodape}>
      <Text style={[s.rodapeTexto, escuro ? { color: CEMENT } : {}]}>
        {t.marca}
        {"   ·   "}
        {secao}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ width: 10, height: 2, backgroundColor: RED, marginRight: 6 }} />
        <Text style={[s.rodapeNumero, escuro ? { color: WHITE } : {}]}>{dois(numero)}</Text>
      </View>
    </View>
  );
}

/**
 * Onde a foto encaixa na pagina, alem do tamanho da caixa. Tipo, e nao
 * interface: o Style do react-pdf exige assinatura de indice implicita.
 */
type Encaixe = {
  position?: "absolute";
  top?: number;
  left?: number;
  right?: number;
  bottom?: number;
  marginTop?: number;
};

function Foto({
  src,
  caixa,
  style,
}: {
  src?: string;
  caixa: { largura: number; altura: number };
  style?: Encaixe;
}) {
  if (!src) {
    return (
      <View
        style={[{ width: caixa.largura, height: caixa.altura, backgroundColor: GRAPHITE }, style ?? {}]}
      />
    );
  }
  return <Image src={src} style={[{ width: caixa.largura, height: caixa.altura }, style ?? {}]} />;
}

/** Tabela de specs: uma coluna por tamanho, ou chave e valor. */
function Ficha({
  colunas,
  linhas,
  largura,
  escuro = false,
}: {
  colunas: string[] | null;
  linhas: LinhaFicha[];
  largura: number;
  escuro?: boolean;
}) {
  const n = colunas?.length ?? 1;
  const larguraChave = colunas && n > 1 ? largura * 0.34 : largura * 0.44;
  const linhaCor = escuro ? { borderBottomColor: IRON } : {};
  const chaveCor = escuro ? { color: CEMENT } : {};
  const valorCor = escuro ? { color: WHITE } : {};
  return (
    <View style={{ width: largura }}>
      {colunas && n > 1 ? (
        <View style={[s.fichaCabecalho, escuro ? { borderBottomColor: WHITE } : {}]}>
          <View style={{ width: larguraChave }} />
          {colunas.map((c) => (
            <Text key={c} style={[s.fichaColuna, { flex: 1, color: escuro ? WHITE : RED }]}>
              {c}
            </Text>
          ))}
        </View>
      ) : null}
      {linhas.map((l, i) => (
        <View key={i} style={[s.fichaLinha, linhaCor]} wrap={false}>
          <Text style={[s.fichaChave, chaveCor, { width: larguraChave }]}>{l.chave}</Text>
          {l.valores.length === 1 ? (
            <Text style={[s.fichaValor, valorCor, { flex: 1 }]}>{l.valores[0]}</Text>
          ) : (
            l.valores.map((v, j) => (
              <Text key={j} style={[s.fichaValor, valorCor, { flex: 1 }]}>
                {v}
              </Text>
            ))
          )}
        </View>
      ))}
    </View>
  );
}

function Diferenciais({
  features,
  t,
  escuro = false,
}: {
  features: ProdutoPdf["features"];
  t: TextosCatalogo;
  escuro?: boolean;
}) {
  if (features.length === 0) return null;
  return (
    <View>
      <Text style={[s.secaoTitulo, escuro ? { color: WHITE, borderBottomColor: WHITE } : {}]}>
        {t.diferenciais}
      </Text>
      {features.map((f, i) => (
        <View key={i} style={s.diferencial} wrap={false}>
          <View style={s.diferencialIcone}>
            <Icone nome={f.icon} cor={escuro ? WHITE : BLACK} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.diferencialTitulo, escuro ? { color: WHITE } : {}]}>{f.title}</Text>
            <Text
              style={[
                s.diferencialTexto,
                escuro ? { color: CEMENT } : {},
                { maxLines: 3, textOverflow: "ellipsis" },
              ]}
            >
              {f.description}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function Destaques({ itens }: { itens: { valor: string; label: string }[] }) {
  const visiveis = itens.filter((d) => d.valor);
  if (visiveis.length === 0) return null;
  return (
    <View style={s.destaques}>
      {visiveis.map((d, i) => (
        <View key={i} style={i > 0 ? [s.destaque, s.destaqueDivisor] : s.destaque}>
          <Text style={[s.destaqueValor, i === 0 ? { color: RED } : {}]}>{d.valor}</Text>
          <Text style={s.destaqueLabel}>{d.label}</Text>
        </View>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Paginas                                                              */
/* ------------------------------------------------------------------ */

interface Contexto {
  t: TextosCatalogo;
  locale: LocaleCatalogo;
  fotos: Record<string, string>;
  contato: ContatoPdf;
}

function Capa({
  ctx,
  logo,
  fundacao,
  faixa,
  geradoEm,
}: {
  ctx: Contexto;
  logo: string;
  fundacao: number;
  faixa: string | null;
  geradoEm: string;
}) {
  const { t, fotos, contato } = ctx;
  return (
    <Page size="A4" style={[s.page, s.escura]}>
      <View
        style={{
          position: "absolute",
          top: 44,
          left: M,
          right: M,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Image src={logo} style={{ width: 140, height: 47 }} />
        <Text style={[s.rotulo, { color: CEMENT }]}>{t.desde(fundacao)}</Text>
      </View>

      <Foto
        src={fotos.capa}
        caixa={FOTOS.capa}
        style={{ position: "absolute", right: -18, bottom: 78 }}
      />

      <View style={{ position: "absolute", left: M, top: 380, width: 300 }}>
        <Text style={s.rotulo}>{t.catalogo}</Text>
        <Text style={{ fontSize: 44, fontWeight: 900, lineHeight: 1.02, marginTop: 14 }}>
          {t.capaTitulo}
        </Text>
        <Text style={{ fontSize: 15, color: MIST, lineHeight: 1.35, marginTop: 10, width: 240 }}>
          {t.capaSubtitulo}
        </Text>
        <View style={[s.regua, { width: 48, height: 4, marginTop: 22 }]} />
        {faixa ? (
          <Text
            style={{
              fontFamily: "PlexMono",
              fontWeight: 700,
              fontSize: 10,
              marginTop: 14,
              color: WHITE,
            }}
          >
            {faixa}
          </Text>
        ) : null}
      </View>

      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 60,
          backgroundColor: BLACK,
          borderTopWidth: 4,
          borderTopColor: RED,
          paddingHorizontal: M,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: 700 }}>{contato.site}</Text>
        <Text style={[s.rodapeTexto, { color: CEMENT }]}>{geradoEm}</Text>
      </View>
    </Page>
  );
}

function PaginaSobre({
  ctx,
  numero,
  fundacao,
  stats,
}: {
  ctx: Contexto;
  numero: number;
  fundacao: number;
  stats: { equipamentos: string; paises: string; anos: string };
}) {
  const { t, fotos } = ctx;
  const setores: { id: IdFoto; nome: string }[] = [
    { id: "bebidas", nome: t.setores[0] },
    { id: "graos", nome: t.setores[1] },
    { id: "fertilizantes", nome: t.setores[2] },
    { id: "siderurgia", nome: t.setores[3] },
  ];
  const numeros = [
    { valor: stats.equipamentos, label: t.statEquipamentos },
    { valor: stats.paises, label: t.statPaises },
    { valor: stats.anos, label: t.statAnos },
  ];
  return (
    <Page size="A4" style={s.page}>
      <Foto src={fotos.sobre} caixa={FOTOS.sobre} />
      <View style={{ paddingHorizontal: M, paddingTop: 28 }}>
        <Text style={s.rotulo}>
          {t.sobreRotulo}
          {"  ·  "}
          {t.desde(fundacao)}
        </Text>
        <Text style={s.titulo}>{t.sobreTitulo}</Text>

        <View style={{ flexDirection: "row", marginTop: 20 }}>
          <View style={{ flex: 1, paddingRight: 32 }}>
            {t.sobreTexto(fundacao).map((p, i) => (
              <Text key={i} style={[s.lead, { marginTop: i > 0 ? 9 : 0 }]}>
                {p}
              </Text>
            ))}
          </View>
          <View style={{ width: 160 }}>
            {numeros.map((d, i) => (
              <View
                key={i}
                style={{
                  paddingVertical: 9,
                  borderTopWidth: i === 0 ? 1.5 : 0.75,
                  borderTopColor: i === 0 ? BLACK : MIST,
                }}
              >
                <Text
                  style={{
                    fontFamily: "PlexMono",
                    fontWeight: 700,
                    fontSize: 22,
                    color: i === 0 ? RED : BLACK,
                  }}
                >
                  {d.valor}
                </Text>
                <Text style={[s.destaqueLabel, { marginTop: 2 }]}>{d.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={[s.secaoTitulo, { marginTop: 26 }]}>{t.setoresTitulo}</Text>
        <View style={{ flexDirection: "row", marginTop: 10 }}>
          {setores.map((st, i) => (
            <View key={st.id} style={{ marginLeft: i > 0 ? 8 : 0 }}>
              <Foto src={fotos[st.id]} caixa={FOTOS[st.id]} />
              <Text style={{ fontSize: 9, fontWeight: 700, marginTop: 6 }}>{st.nome}</Text>
            </View>
          ))}
        </View>
      </View>
      <Rodape numero={numero} secao={t.sobreRotulo} t={t} />
    </Page>
  );
}

interface EntradaIndice {
  titulo: string;
  numero: number;
}

function PaginaLinha({
  ctx,
  numero,
  plano,
  paginaDoGrupo,
  paginaDoMovel,
  indice,
}: {
  ctx: Contexto;
  numero: number;
  plano: PlanoCatalogo;
  paginaDoGrupo: number[];
  paginaDoMovel: number | null;
  indice: EntradaIndice[];
}) {
  const { t, locale } = ctx;
  const linhas = [
    ...plano.grupos.flatMap((g, gi) =>
      g.produtos.map((p) => ({ p, movel: false, pagina: paginaDoGrupo[gi]! })),
    ),
    ...(plano.movel && paginaDoMovel
      ? [{ p: plano.movel, movel: true, pagina: paginaDoMovel }]
      : []),
  ];
  const tombadores = linhas.map((l) => l.p);
  const colunas = [
    { label: t.colunaModelo, largura: 78 },
    { label: t.destaqueCapacidade, largura: 66, chaves: ["Capacidade"] },
    { label: t.destaqueMotor, largura: 56, chaves: ["Motor principal", "Motor"] },
    {
      label: t.destaqueReservatorio,
      largura: 72,
      chaves: ["Reservatório de óleo", "Reservatório"],
    },
    { label: traduzirChave("Peso", locale), largura: 62, chaves: ["Peso"] },
    { label: traduzirChave("Travamento", locale), largura: CW - 78 - 66 - 56 - 72 - 62 - 34, chaves: ["Travamento"] },
    { label: t.colunaPagina, largura: 34 },
  ];
  const configuracoes = [
    { label: traduzirChave("Cilindros", locale), valor: valoresDe(tombadores, locale, "Cilindros") },
    {
      label: traduzirChave("Ângulo de inclinação", locale),
      valor: valoresDe(tombadores, locale, "Ângulo de inclinação", "Angulo maximo"),
    },
    { label: traduzirChave("Voltagem", locale), valor: valoresDe(tombadores, locale, "Voltagem") },
    {
      label: traduzirChave("Óleo hidráulico", locale),
      valor: valoresDe(tombadores, locale, "Óleo hidráulico"),
    },
    {
      label: t.instalacao,
      valor: t.instalacaoValor,
      nota: plano.movel ? `${t.movelRotulo}: ${t.movelTitulo.toLowerCase()}` : undefined,
    },
    { label: t.opcionais, valor: t.opcionaisValor },
  ].filter((c) => c.valor);
  const metade = Math.ceil(indice.length / 2);
  const colunasDoIndice = [indice.slice(0, metade), indice.slice(metade)];

  return (
    <Page size="A4" style={s.page}>
      <View style={s.topo}>
        <Text style={s.rotulo}>{t.linhaRotulo}</Text>
        <Text style={s.titulo}>{t.linhaTitulo}</Text>
        <Text style={[s.texto, { marginTop: 8, width: 400, color: CONCRETE }]}>{t.linhaTexto}</Text>

        <View style={{ marginTop: 20 }}>
          <View style={{ flexDirection: "row", backgroundColor: GRAPHITE, paddingVertical: 7 }}>
            {colunas.map((c, i) => (
              <Text
                key={i}
                style={{
                  width: c.largura,
                  paddingLeft: i === 0 ? 10 : 0,
                  fontFamily: "PlexMono",
                  fontWeight: 700,
                  fontSize: 6.5,
                  letterSpacing: 1,
                  color: WHITE,
                  textTransform: "uppercase",
                }}
              >
                {c.label}
              </Text>
            ))}
          </View>
          {linhas.map(({ p, movel, pagina }, i) => {
            const metros = metrosDe(p);
            return (
              <View
                key={p.slug}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingVertical: 7,
                  backgroundColor: i % 2 === 1 ? PAPER : WHITE,
                  borderBottomWidth: 0.75,
                  borderBottomColor: MIST,
                }}
              >
                <View style={{ width: colunas[0]!.largura, paddingLeft: 10, flexDirection: "row", alignItems: "baseline" }}>
                  <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 11 }}>
                    {metros ? `${formatar(metros, locale)} m` : p.name}
                  </Text>
                  {movel ? (
                    <Text style={{ fontSize: 6.5, color: RED, fontWeight: 700, marginLeft: 4 }}>
                      {t.movel}
                    </Text>
                  ) : null}
                </View>
                {colunas.slice(1, -1).map((c, ci) => (
                  <Text key={ci} style={{ width: c.largura, fontSize: 8, fontWeight: ci === 0 ? 700 : 400, paddingRight: 4 }}>
                    {(() => {
                      const v = spec(p, ...(c.chaves ?? []))?.value;
                      return v ? traduzirValor(v, locale) : "—";
                    })()}
                  </Text>
                ))}
                <Text
                  style={{
                    width: colunas[colunas.length - 1]!.largura,
                    fontFamily: "PlexMono",
                    fontWeight: 700,
                    fontSize: 8.5,
                    color: RED,
                  }}
                >
                  {dois(pagina)}
                </Text>
              </View>
            );
          })}
        </View>

        <Text style={[s.secaoTitulo, { marginTop: 30 }]}>{t.configuracoesTitulo}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 4 }}>
          {configuracoes.map((c, i) => (
            <View
              key={i}
              style={{
                width: (CW - 2 * 12) / 3,
                marginLeft: i % 3 === 0 ? 0 : 12,
                marginTop: 10,
                paddingTop: 8,
                borderTopWidth: 2,
                borderTopColor: RED,
              }}
            >
              <Text style={[s.destaqueLabel, { marginTop: 0 }]}>{c.label}</Text>
              <Text style={{ fontSize: 11, fontWeight: 700, marginTop: 4 }}>{c.valor}</Text>
              {c.nota ? (
                <Text style={{ fontSize: 7, color: CONCRETE, marginTop: 2 }}>{c.nota}</Text>
              ) : null}
            </View>
          ))}
        </View>

        <Text style={[s.secaoTitulo, { marginTop: 30 }]}>{t.indiceTitulo}</Text>
        <View style={{ flexDirection: "row" }}>
          {colunasDoIndice.map((coluna, ci) => (
            <View key={ci} style={{ flex: 1, marginLeft: ci > 0 ? 24 : 0 }}>
              {coluna.map((e) => (
                <View
                  key={e.numero}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingVertical: 5,
                    borderBottomWidth: 0.75,
                    borderBottomColor: MIST,
                  }}
                >
                  <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 9, color: RED, width: 28 }}>
                    {dois(e.numero)}
                  </Text>
                  <Text style={{ fontSize: 9, fontWeight: 600 }}>{e.titulo}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </View>
      <Rodape numero={numero} secao={t.linhaRotulo} t={t} />
    </Page>
  );
}

/**
 * Pontos da imagem da anatomia (em pixels do arquivo de 959 x 719) e a peca
 * que cada um indica — o indice em `anatomiaPartes`. A trava chassi aparece
 * tres vezes ao longo da plataforma.
 */
const PONTOS_DA_ANATOMIA: { x: number; y: number; parte: number }[] = [
  { x: 697, y: 182, parte: 0 },
  { x: 585, y: 258, parte: 0 },
  { x: 437, y: 365, parte: 0 },
  { x: 772, y: 143, parte: 1 },
  { x: 380, y: 300, parte: 2 },
  { x: 230, y: 500, parte: 3 },
  { x: 150, y: 600, parte: 4 },
];

function PaginaAnatomia({ ctx, numero }: { ctx: Contexto; numero: number }) {
  const { t, fotos } = ctx;
  const escala = ANATOMIA.largura / 959;
  const raio = 8;
  return (
    <Page size="A4" style={s.page}>
      <View style={s.topo}>
        <Text style={s.rotulo}>{t.anatomiaRotulo}</Text>
        <Text style={s.titulo}>{t.anatomiaTitulo}</Text>
      </View>

      <View style={{ marginTop: 6, width: ANATOMIA.largura, height: ANATOMIA.altura }}>
          <Foto src={fotos.anatomia} caixa={ANATOMIA} />
          {PONTOS_DA_ANATOMIA.map((p, i) => (
            <View
              key={i}
              style={{
                position: "absolute",
                left: p.x * escala - raio,
                top: p.y * escala - raio,
                width: raio * 2,
                height: raio * 2,
                borderRadius: raio,
                backgroundColor: RED,
                borderWidth: 1.5,
                borderColor: WHITE,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 7.5, color: WHITE }}>
                {p.parte + 1}
              </Text>
            </View>
          ))}
      </View>

      <View style={{ paddingHorizontal: M }}>
        <View style={{ flexDirection: "row", marginTop: 6 }}>
          {t.anatomiaPartes.map((nome, i) => (
            <View key={i} style={{ flex: 1, flexDirection: "row", alignItems: "center", paddingRight: 6 }}>
              <View
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  backgroundColor: RED,
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 6,
                }}
              >
                <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 7, color: WHITE }}>
                  {i + 1}
                </Text>
              </View>
              <Text style={{ fontSize: 8, fontWeight: 700, flex: 1 }}>{nome}</Text>
            </View>
          ))}
        </View>

        <Text style={[s.secaoTitulo, { marginTop: 30 }]}>{t.comoFuncionaTitulo}</Text>
        <View style={{ flexDirection: "row", marginTop: 12 }}>
          {t.comoFunciona.map((passo, i) => (
            <View key={i} style={{ flex: 1, paddingRight: i < 3 ? 16 : 0 }}>
              <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 20, color: RED }}>
                {dois(i + 1)}
              </Text>
              <Text style={{ fontSize: 10, fontWeight: 700, marginTop: 6 }}>{passo.titulo}</Text>
              <Text style={[s.texto, { fontSize: 8, marginTop: 4 }]}>{passo.texto}</Text>
            </View>
          ))}
        </View>
      </View>
      <Rodape numero={numero} secao={t.anatomiaTitulo} t={t} />
    </Page>
  );
}

function PaginaGrupo({
  ctx,
  numero,
  foto,
  produtos,
  instalacaoMovel,
}: {
  ctx: Contexto;
  numero: number;
  foto: IdFoto;
  produtos: ProdutoPdf[];
  /** O movel vai ate 21 m: so os grupos ate esse tamanho oferecem as duas instalacoes. */
  instalacaoMovel: boolean;
}) {
  const { t, locale, fotos } = ctx;
  const metros = produtos.map((p) => metrosDe(p));
  const tamanhos = metros.map((m, i) => (m ? formatar(m, locale) : produtos[i]!.name));
  const unico = produtos.length === 1;
  const maior = Math.max(...metros.map((m) => m ?? 0));
  const ficha = fichaDoGrupo(produtos, locale);
  if (instalacaoMovel && maior <= 21) {
    ficha.push({ chave: t.instalacao, valores: [t.instalacaoValor] });
  }
  ficha.push({ chave: t.opcionais, valores: [t.opcionaisValor] });
  /**
   * Diferenciais do maior tamanho do grupo: os dele valem para todos ("motor
   * de 20 cv" no de 12 m vale para o de 10 m), enquanto os do menor costumam
   * citar algo so dele, como o ciclo de 180 s do de 10 m.
   */
  const comDiferenciais = [...produtos].reverse().find((p) => p.features.length > 0);
  const features = (comDiferenciais?.features ?? []).slice(0, unico ? 4 : 3);
  const larguraFicha = 300;

  return (
    <Page size="A4" style={s.page}>
      <Foto src={fotos[foto]} caixa={FOTOS[foto]} />
      <View style={s.faixa}>
        <Text style={s.rotulo}>{t.tombadorRotulo}</Text>
        <Text style={s.faixaTitulo}>
          {tamanhos.join(" · ")} {t.metros}
        </Text>
      </View>
      <Destaques
        itens={[
          { valor: valoresDe(produtos, locale, "Capacidade"), label: t.destaqueCapacidade },
          { valor: valoresDe(produtos, locale, "Motor principal", "Motor"), label: t.destaqueMotor },
          {
            valor: valoresDe(produtos, locale, "Reservatório de óleo", "Reservatório"),
            label: t.destaqueReservatorio,
          },
          {
            valor: valoresDe(produtos, locale, "Ângulo de inclinação", "Angulo maximo"),
            label: t.destaqueInclinacao,
          },
        ]}
      />

      <View style={{ flexDirection: "row", paddingHorizontal: M, paddingTop: 20 }}>
        <View style={{ flex: 1, paddingRight: 24 }}>
          {unico ? (
            <Text style={[s.lead, { fontSize: 9, maxLines: 7, textOverflow: "ellipsis" }]}>
              {produtos[0]!.description}
            </Text>
          ) : (
            <View>
              <Text style={s.secaoTitulo}>{t.indicadoPara}</Text>
              {produtos.map((p, i) => (
                <View key={p.slug} style={{ flexDirection: "row", marginTop: 8 }} wrap={false}>
                  <Text
                    style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 9, color: RED, width: 36 }}
                  >
                    {tamanhos[i]} m
                  </Text>
                  <Text style={[s.texto, { flex: 1, fontSize: 8 }]}>{p.tagline}</Text>
                </View>
              ))}
            </View>
          )}
          <View style={{ marginTop: 18 }}>
            <Diferenciais features={features} t={t} />
          </View>
        </View>
        <View style={{ width: larguraFicha }}>
          <Text style={[s.secaoTitulo, unico ? {} : { marginBottom: 0, borderBottomWidth: 0 }]}>
            {t.fichaTecnica}
          </Text>
          <Ficha
            colunas={unico ? null : tamanhos.map((tm) => `${tm} m`)}
            linhas={ficha}
            largura={larguraFicha}
          />
        </View>
      </View>
      <Rodape numero={numero} secao={`${t.tombadorRotulo} · ${tamanhos.join(" · ")} m`} t={t} />
    </Page>
  );
}

function PaginaMovel({ ctx, numero, produto }: { ctx: Contexto; numero: number; produto: ProdutoPdf }) {
  const { t, locale, fotos } = ctx;
  const ficha = fichaDoGrupo([produto], locale);
  const minis: { id: IdFoto; legenda: string }[] = [
    { id: "movelTravaChassi", legenda: t.movelLegendas[0] },
    { id: "movelRodas", legenda: t.movelLegendas[1] },
    { id: "movelDescarga", legenda: t.movelLegendas[2] },
  ];
  return (
    <Page size="A4" style={s.page}>
      <Foto src={fotos.movel} caixa={FOTOS.movel} />
      <View style={s.faixa}>
        <Text style={s.rotulo}>{t.movelRotulo}</Text>
        <Text style={s.faixaTitulo}>{t.movelTitulo}</Text>
      </View>

      <View style={{ flexDirection: "row", paddingHorizontal: M, paddingTop: 20 }}>
        <View style={{ flex: 1, paddingRight: 24 }}>
          <View style={s.regua} />
          <Text style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.35, marginTop: 10 }}>
            {t.movelChamada}
          </Text>
          <Text style={[s.lead, { marginTop: 10, fontSize: 9 }]}>{t.movelTexto}</Text>
          {produto.tagline ? (
            <Text style={[s.texto, { marginTop: 10, color: CONCRETE }]}>
              {produto.name} — {produto.tagline.charAt(0).toLowerCase() + produto.tagline.slice(1)}
            </Text>
          ) : null}
        </View>
        <View style={{ width: 280 }}>
          <Text style={s.secaoTitulo}>{t.movelFicha(produto.name)}</Text>
          <Ficha colunas={null} linhas={ficha} largura={280} />
        </View>
      </View>

      <View
        style={{
          position: "absolute",
          left: M,
          right: M,
          bottom: ALTURA_RODAPE + 18,
          flexDirection: "row",
        }}
      >
        {minis.map((m, i) => (
          <View key={m.id} style={{ marginLeft: i > 0 ? 10 : 0 }}>
            <Foto src={fotos[m.id]} caixa={FOTOS[m.id]} />
            <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6 }}>
              <View style={{ width: 8, height: 2, backgroundColor: RED, marginRight: 5 }} />
              <Text style={{ fontSize: 8, fontWeight: 700 }}>{m.legenda}</Text>
            </View>
          </View>
        ))}
      </View>
      <Rodape numero={numero} secao={t.movelRotulo} t={t} />
    </Page>
  );
}

/**
 * Consumo de energia ao longo de uma descarga, redesenhado do catalogo da
 * PILI. Valores relativos (0 a 1), em fases de largura igual: e uma
 * ilustracao do comportamento, nao uma medicao — a pagina diz isso.
 */
const CONSUMO_CONVENCIONAL: [number, number][] = [
  [0, 0], [0, 0.12], [0.35, 0.38], [0.45, 0.3], [0.8, 0.56], [1, 0.56],
  [1, 0.25], [2, 0.25],
  [2, 0.62], [3, 0.62],
  [3, 0.25], [4, 0.25],
  [4, 0.45], [5, 0.47],
  [5, 0.25], [6, 0.25],
  [6, 0.2], [7, 0.2],
  [7, 0.5], [7.75, 0.5], [7.75, 0.15], [8, 0.15],
  [8, 0],
];
const CONSUMO_PILI: [number, number][] = [
  [0, 0], [0, 0.03], [2, 0.03],
  [2, 0.16], [3, 0.16],
  [3, 0.05], [3.2, 0.2], [4, 0.2],
  [4, 0.36], [5, 0.36],
  [5, 0.03], [7, 0.03],
  [7, 0.16], [7.75, 0.16], [7.75, 0.03], [8, 0.03],
  [8, 0],
];

function GraficoEconomizador({ t }: { t: TextosCatalogo }) {
  const fases = t.graficoFases.length;
  const largura = CW;
  const altura = 210;
  const topo = 0.7;
  const x = (v: number) => (v * largura) / fases;
  const y = (v: number) => altura - (v * altura) / topo;
  const pontos = (serie: [number, number][]) =>
    serie.map(([a, b]) => `${x(a).toFixed(1)},${y(b).toFixed(1)}`).join(" ");

  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 10, marginBottom: 10 }}>
        {[
          { cor: CEMENT, nome: t.graficoConvencional },
          { cor: RED, nome: t.graficoPili },
        ].map((l) => (
          <View key={l.nome} style={{ flexDirection: "row", alignItems: "center", marginRight: 18 }}>
            <View style={{ width: 10, height: 10, backgroundColor: l.cor, marginRight: 5 }} />
            <Text style={{ fontSize: 8, fontWeight: 600 }}>{l.nome}</Text>
          </View>
        ))}
      </View>
      <Svg width={largura} height={altura + 1}>
        {Array.from({ length: fases - 1 }, (_, i) => (
          <Line
            key={i}
            x1={x(i + 1)}
            y1={0}
            x2={x(i + 1)}
            y2={altura}
            stroke={MIST}
            strokeWidth={0.75}
            strokeDasharray="2,2"
          />
        ))}
        <Polygon points={pontos(CONSUMO_CONVENCIONAL)} fill={CEMENT} />
        <Polygon points={pontos(CONSUMO_PILI)} fill={RED} />
        <Rect x={0} y={altura} width={largura} height={1} fill={BLACK} />
      </Svg>
      <View style={{ flexDirection: "row", marginTop: 6 }}>
        {t.graficoFases.map((fase, i) => (
          <View key={i} style={{ width: largura / fases, paddingRight: 6 }}>
            <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 7, color: RED }}>
              {i + 1}
            </Text>
            <Text style={{ fontSize: 6.8, color: STEEL, lineHeight: 1.3, marginTop: 1 }}>{fase}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 7, color: CONCRETE, marginTop: 10 }}>{t.graficoNota}</Text>
    </View>
  );
}

function PaginaEconomizador({ ctx, numero }: { ctx: Contexto; numero: number }) {
  const { t, fotos } = ctx;
  return (
    <Page size="A4" style={s.page}>
      <View style={[s.faixa, { paddingTop: 40, paddingBottom: 22 }]}>
        <Text style={s.rotulo}>{t.economizadorRotulo}</Text>
        <Text style={[s.faixaTitulo, { fontSize: 24, width: 440 }]}>{t.economizadorTitulo}</Text>
        <Text style={[s.rotulo, { color: CEMENT, marginTop: 12, letterSpacing: 1 }]}>
          {t.economizadorDisponivel}
        </Text>
      </View>

      <View style={{ flexDirection: "row", paddingHorizontal: M, paddingTop: 24 }}>
        <Foto src={fotos.economizador} caixa={FOTOS.economizador} />
        <View style={{ flex: 1, paddingLeft: 24 }}>
          <Text style={{ fontSize: 40, fontWeight: 900, color: RED, lineHeight: 1 }}>19,44%</Text>
          <Text style={[s.destaqueLabel, { marginTop: 2 }]}>{t.economizadorEconomia}</Text>
          {t.economizadorTexto.map((p, i) => (
            <Text key={i} style={[s.texto, { marginTop: i === 0 ? 14 : 8 }]}>
              {p}
            </Text>
          ))}
        </View>
      </View>

      <View style={{ paddingHorizontal: M, marginTop: 26 }}>
        <Text style={s.secaoTitulo}>{t.graficoTitulo}</Text>
        <GraficoEconomizador t={t} />
      </View>
      <Rodape numero={numero} secao={t.economizador} t={t} />
    </Page>
  );
}

function PaginaColetorFixo({ ctx, numero, produto }: { ctx: Contexto; numero: number; produto: ProdutoPdf }) {
  const { t, locale, fotos } = ctx;
  const ficha = fichaDoGrupo([produto], locale);
  const alturaPainel = 330;
  return (
    <Page size="A4" style={[s.page, s.escura]}>
      {/*
        A foto cobre a folha. Solta na pagina, com a altura exata da folha, o
        react-pdf a empurrava para uma pagina propria; dentro de um bloco
        absoluto e um ponto mais baixa, fica onde esta. (Com wrap={false} na
        pagina, a folha saia com altura zero.)
      */}
      <View style={{ position: "absolute", top: 0, left: 0, width: W, height: H - 1 }}>
        <Foto src={fotos.coletorFixo} caixa={FOTOS.coletorFixo} />
      </View>
      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: alturaPainel + ALTURA_RODAPE,
          backgroundColor: BLACK,
          opacity: 0.9,
        }}
      />
      <View
        style={{
          position: "absolute",
          left: M,
          right: M,
          bottom: ALTURA_RODAPE + 22,
          height: alturaPainel - 44,
        }}
      >
        <Text style={s.rotulo}>{t.coletorRotulo}</Text>
        <Text style={[s.faixaTitulo, { fontSize: 28 }]}>{t.coletorFixo}</Text>
        <View style={{ flexDirection: "row", marginTop: 14 }}>
          <View style={{ flex: 1, paddingRight: 24 }}>
            <Text style={{ fontSize: 9, color: MIST, lineHeight: 1.5, maxLines: 5, textOverflow: "ellipsis" }}>
              {produto.description}
            </Text>
            <View style={{ marginTop: 14 }}>
              <Diferenciais features={produto.features.slice(0, 2)} t={t} escuro />
            </View>
          </View>
          <View style={{ width: 230 }}>
            <Text style={[s.secaoTitulo, { color: WHITE, borderBottomColor: WHITE }]}>{t.fichaTecnica}</Text>
            <Ficha colunas={null} linhas={ficha} largura={230} escuro />
          </View>
        </View>
      </View>
      <Rodape numero={numero} secao={t.coletorFixo} t={t} escuro />
    </Page>
  );
}

function PaginaColetorMovel({ ctx, numero, produto }: { ctx: Contexto; numero: number; produto: ProdutoPdf }) {
  const { t, locale, fotos } = ctx;
  const ficha = fichaDoGrupo([produto], locale);
  const colunaDireita = CW - FOTOS.coletorMovel.largura - 24;
  return (
    <Page size="A4" style={s.page}>
      <View style={s.topo}>
        <Text style={s.rotulo}>{t.coletorRotulo}</Text>
        <Text style={s.titulo}>{t.coletorMovel}</Text>

        <View style={{ flexDirection: "row", marginTop: 18 }}>
          <Foto src={fotos.coletorMovel} caixa={FOTOS.coletorMovel} />
          <View style={{ width: colunaDireita, marginLeft: 24 }}>
            {produto.tagline ? (
              <Text style={{ fontSize: 11, fontWeight: 700, lineHeight: 1.35 }}>{produto.tagline}</Text>
            ) : null}
            <Text style={[s.secaoTitulo, { marginTop: 14 }]}>{t.fichaTecnica}</Text>
            <Ficha colunas={null} linhas={ficha} largura={colunaDireita} />

            <View style={{ flexDirection: "row", marginTop: 20, alignItems: "flex-start" }}>
              <Foto src={fotos.coletorVacuo} caixa={FOTOS.coletorVacuo} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={s.regua} />
                <Text style={[s.texto, { marginTop: 8, fontSize: 8 }]}>{t.coletorVacuo}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={{ flexDirection: "row", marginTop: 22 }}>
          <View style={{ width: FOTOS.coletorGiro.largura }}>
            <Text style={s.secaoTitulo}>{t.coletorGiro}</Text>
            <Foto src={fotos.coletorGiro} caixa={FOTOS.coletorGiro} style={{ marginTop: 8 }} />
            <View style={{ flexDirection: "row", marginTop: 6 }}>
              {["180°", "270°"].map((g) => (
                <Text
                  key={g}
                  style={{ flex: 1, textAlign: "center", fontFamily: "PlexMono", fontWeight: 700, fontSize: 11 }}
                >
                  {g}
                </Text>
              ))}
            </View>
          </View>
          <View style={{ width: FOTOS.coletorDimensoes.largura, marginLeft: CW - 2 * FOTOS.coletorGiro.largura }}>
            <Text style={s.secaoTitulo}>{t.coletorDimensoes}</Text>
            <Foto src={fotos.coletorDimensoes} caixa={FOTOS.coletorDimensoes} style={{ marginTop: 8 }} />
          </View>
        </View>
      </View>
      <Rodape numero={numero} secao={t.coletorMovel} t={t} />
    </Page>
  );
}

function PaginaEspeciais({
  ctx,
  numero,
  produtos,
}: {
  ctx: Contexto;
  numero: number;
  produtos: ProdutoPdf[];
}) {
  const { t, fotos, contato } = ctx;
  const cartoes = produtos.length + 1;
  const caixa = caixaDoEspecial(cartoes);
  const alturaCartao = caixa.altura + TEXTO_DO_CARTAO;
  return (
    <Page size="A4" style={s.page}>
      <View style={[s.topo, { height: TOPO_ESPECIAIS }]}>
        <Text style={s.rotulo}>{t.especiaisRotulo}</Text>
        <Text style={s.titulo}>{t.especiaisTitulo}</Text>
        <Text style={[s.lead, { marginTop: 8, width: 420 }]}>{t.especiaisTexto}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", paddingHorizontal: M }}>
        {produtos.map((p, i) => (
          <View
            key={p.slug}
            style={{
              width: caixa.largura,
              height: alturaCartao,
              marginLeft: i % 3 === 0 ? 0 : 10,
              marginBottom: VAO_ESPECIAIS,
            }}
            wrap={false}
          >
            <Foto src={fotos[fotoDoEspecial(p.slug)]} caixa={caixa} />
            <Text style={{ fontSize: 9.5, fontWeight: 700, marginTop: 8, maxLines: 2, textOverflow: "ellipsis" }}>
              {p.name}
            </Text>
            {p.tagline ? (
              <Text
                style={[s.texto, { fontSize: 7.5, color: CONCRETE, marginTop: 3, maxLines: 2, textOverflow: "ellipsis" }]}
              >
                {p.tagline}
              </Text>
            ) : null}
          </View>
        ))}
        <View
          style={{
            width: caixa.largura,
            height: caixa.altura,
            marginLeft: produtos.length % 3 === 0 ? 0 : 10,
            backgroundColor: RED,
            padding: 16,
            justifyContent: "space-between",
          }}
          wrap={false}
        >
          <View>
            <Text style={{ fontSize: 15, fontWeight: 900, color: WHITE, lineHeight: 1.15 }}>
              {t.especiaisChamadaTitulo}
            </Text>
            <Text style={{ fontSize: 8.5, color: WHITE, marginTop: 8, lineHeight: 1.4 }}>
              {t.especiaisChamadaTexto}
            </Text>
          </View>
          <View>
            <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 7, color: WHITE, letterSpacing: 1 }}>
              WHATSAPP
            </Text>
            <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 10, color: WHITE, marginTop: 2 }}>
              {contato.whatsapp}
            </Text>
          </View>
        </View>
      </View>
      <Rodape numero={numero} secao={t.especiaisRotulo} t={t} />
    </Page>
  );
}

function PaginaContato({
  ctx,
  logo,
  unidades,
  geradoEm,
}: {
  ctx: Contexto;
  logo: string;
  unidades: UnidadePdf[];
  geradoEm: string;
}) {
  const { t, locale, contato } = ctx;
  const canais = [
    { label: "WhatsApp", valor: contato.whatsapp },
    { label: t.telefone, valor: contato.telefone },
    { label: t.email, valor: contato.email },
    { label: t.site, valor: contato.site, destaque: true },
  ];
  return (
    <Page size="A4" style={[s.page, { backgroundColor: BLACK, color: WHITE }]}>
      <View style={{ height: 6, backgroundColor: RED }} />
      <View style={{ paddingHorizontal: M, paddingTop: 48 }}>
        <Image src={logo} style={{ width: 140, height: 47 }} />
        <Text style={[s.rotulo, { marginTop: 70 }]}>{t.contatoRotulo}</Text>
        <Text style={{ fontSize: 36, fontWeight: 900, lineHeight: 1.05, marginTop: 10, width: 400 }}>
          {t.contatoTitulo}
        </Text>
        <Text style={{ fontSize: 10, color: CEMENT, lineHeight: 1.55, marginTop: 14, width: 400 }}>
          {t.contatoTexto}
        </Text>

        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 34 }}>
          {canais.map((c, i) => (
            <View
              key={c.label}
              style={{
                width: (CW - 20) / 2,
                marginLeft: i % 2 === 0 ? 0 : 20,
                paddingVertical: 12,
                borderTopWidth: 0.75,
                borderTopColor: IRON,
              }}
            >
              <Text style={[s.destaqueLabel, { color: CEMENT, marginTop: 0 }]}>{c.label}</Text>
              <Text
                style={{
                  fontFamily: "PlexMono",
                  fontWeight: 700,
                  fontSize: 13,
                  marginTop: 5,
                  color: c.destaque ? RED : WHITE,
                }}
              >
                {c.valor}
              </Text>
            </View>
          ))}
        </View>

        <Text style={[s.secaoTitulo, { color: WHITE, borderBottomColor: WHITE, marginTop: 30 }]}>
          {t.unidades}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {[
            { nome: t.matriz, tipo: null, linhas: [contato.endereco], telefone: contato.telefone },
            ...unidades.map((u) => ({
              nome: u.nome,
              tipo: TIPOS_DE_UNIDADE[u.tipo][locale],
              linhas: [u.endereco, `${u.cidade}/${u.uf}${u.cep ? ` — ${u.cep}` : ""}`],
              telefone: u.telefone,
            })),
          ].map((u, i) => (
            <View
              key={i}
              style={{ width: (CW - 2 * 16) / 3, marginLeft: i % 3 === 0 ? 0 : 16, marginTop: 12 }}
              wrap={false}
            >
              <Text style={{ fontSize: 9.5, fontWeight: 700 }}>{u.nome}</Text>
              {u.tipo ? (
                <Text style={[s.destaqueLabel, { color: CEMENT, marginTop: 2 }]}>{u.tipo}</Text>
              ) : null}
              <Text style={{ fontSize: 8, color: MIST, lineHeight: 1.45, marginTop: 4 }}>
                {u.linhas.join("\n")}
              </Text>
              {u.telefone ? (
                <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 8.5, marginTop: 3 }}>
                  {u.telefone}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      </View>

      {/* O catalogo fecha pedindo o orcamento, com o canal mais rapido. */}
      <View
        style={{
          position: "absolute",
          left: M,
          right: M,
          bottom: 78,
          backgroundColor: RED,
          paddingHorizontal: 22,
          paddingVertical: 20,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text style={{ fontSize: 20, fontWeight: 900, color: WHITE }}>{t.cta}</Text>
        <View>
          <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 7, color: WHITE, letterSpacing: 1 }}>
            WHATSAPP
          </Text>
          <Text style={{ fontFamily: "PlexMono", fontWeight: 700, fontSize: 12, color: WHITE, marginTop: 2 }}>
            {contato.whatsapp}
          </Text>
        </View>
      </View>

      <View
        style={{
          position: "absolute",
          left: M,
          right: M,
          bottom: 28,
          paddingTop: 12,
          borderTopWidth: 0.75,
          borderTopColor: IRON,
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <Text style={[s.rodapeTexto, { color: CEMENT }]}>
          {contato.razaoSocial} — CNPJ {contato.cnpj}
        </Text>
        <Text style={[s.rodapeTexto, { color: CEMENT }]}>
          {t.geradoEm} {geradoEm}
        </Text>
      </View>
    </Page>
  );
}

/* ------------------------------------------------------------------ */
/* Documento                                                            */
/* ------------------------------------------------------------------ */

export interface CatalogoPdfProps {
  plano: PlanoCatalogo;
  locale: LocaleCatalogo;
  /** Data URIs ja recortadas: as de FOTOS pelo id, as de especiais por `fotoDoEspecial`. */
  fotos: Record<string, string>;
  logoBranco: string;
  fundacao: number;
  stats: { equipamentos: string; paises: string; anos: string };
  contato: ContatoPdf;
  unidades: UnidadePdf[];
  geradoEm: string;
}

export function CatalogoPdf({
  plano,
  locale,
  fotos,
  logoBranco,
  fundacao,
  stats,
  contato,
  unidades,
  geradoEm,
}: CatalogoPdfProps) {
  registrarFontes();
  const t = TEXTOS[locale];
  const ctx: Contexto = { t, locale, fotos, contato };

  // A faixa da capa: do menor ao maior tombador, em metros e toneladas.
  const tombadores = plano.grupos.flatMap((g) => g.produtos);
  const metros = tombadores.map(metrosDe).filter((n): n is number => n !== null);
  const toneladas = tombadores
    .map((p) => numeroDe(spec(p, "Capacidade")?.value))
    .filter((n): n is number => n !== null);
  const intervalo = (ns: number[]) => {
    const min = Math.min(...ns);
    const max = Math.max(...ns);
    return min === max ? formatar(min, locale) : `${formatar(min, locale)} a ${formatar(max, locale)}`;
  };
  const faixa =
    metros.length > 0 && toneladas.length > 0
      ? t.capaFaixa(intervalo(metros), intervalo(toneladas))
      : null;

  /**
   * Cada secao vira uma pagina, na ordem do catalogo. O numero sai da
   * posicao na lista (a capa e a 1), e o indice da pagina 3 le daqui — por
   * isso as paginas so sao desenhadas depois da lista pronta.
   */
  const secoes: { titulo: string; desenhar: (n: number) => ReactElement }[] = [];
  const numeroDa = (titulo: string) => secoes.findIndex((x) => x.titulo === titulo) + 2;

  secoes.push({
    titulo: t.sobreRotulo,
    desenhar: (n) => <PaginaSobre key="sobre" ctx={ctx} numero={n} fundacao={fundacao} stats={stats} />,
  });
  const tituloDoGrupo = (produtos: ProdutoPdf[]) =>
    `${t.tombadorRotulo} ${produtos
      .map((p) => {
        const m = metrosDe(p);
        return m ? formatar(m, locale) : p.name;
      })
      .join(" · ")} m`;
  secoes.push({
    titulo: t.linhaRotulo,
    desenhar: (n) => (
      <PaginaLinha
        key="linha"
        ctx={ctx}
        numero={n}
        plano={plano}
        paginaDoGrupo={plano.grupos.map((g) => numeroDa(tituloDoGrupo(g.produtos)))}
        paginaDoMovel={plano.movel ? numeroDa(t.movelRotulo) : null}
        indice={secoes.map((x, i) => ({ titulo: x.titulo, numero: i + 2 }))}
      />
    ),
  });
  secoes.push({
    titulo: t.anatomiaTitulo,
    desenhar: (n) => <PaginaAnatomia key="anatomia" ctx={ctx} numero={n} />,
  });
  for (const g of plano.grupos) {
    secoes.push({
      titulo: tituloDoGrupo(g.produtos),
      desenhar: (n) => (
        <PaginaGrupo
          key={g.foto}
          ctx={ctx}
          numero={n}
          foto={g.foto}
          produtos={g.produtos}
          instalacaoMovel={plano.movel !== null}
        />
      ),
    });
  }
  if (plano.movel) {
    const movel = plano.movel;
    secoes.push({
      titulo: t.movelRotulo,
      desenhar: (n) => <PaginaMovel key="movel" ctx={ctx} numero={n} produto={movel} />,
    });
  }
  secoes.push({
    titulo: t.economizador,
    desenhar: (n) => <PaginaEconomizador key="economizador" ctx={ctx} numero={n} />,
  });
  if (plano.coletorFixo) {
    const fixo = plano.coletorFixo;
    secoes.push({
      titulo: t.coletorFixo,
      desenhar: (n) => <PaginaColetorFixo key="coletor-fixo" ctx={ctx} numero={n} produto={fixo} />,
    });
  }
  if (plano.coletorMovel) {
    const movel = plano.coletorMovel;
    secoes.push({
      titulo: t.coletorMovel,
      desenhar: (n) => <PaginaColetorMovel key="coletor-movel" ctx={ctx} numero={n} produto={movel} />,
    });
  }
  if (plano.especiais.length > 0) {
    secoes.push({
      titulo: t.especiaisRotulo,
      desenhar: (n) => (
        <PaginaEspeciais key="especiais" ctx={ctx} numero={n} produtos={plano.especiais} />
      ),
    });
  }
  secoes.push({
    titulo: t.contatoRotulo,
    desenhar: () => (
      <PaginaContato key="contato" ctx={ctx} logo={logoBranco} unidades={unidades} geradoEm={geradoEm} />
    ),
  });

  return (
    <Document
      title={`${t.catalogo} — PILI Industrial`}
      author="PILI Industrial"
      subject={`${t.capaTitulo} ${t.capaSubtitulo}`}
      language={locale === "es" ? "es-419" : locale}
    >
      <Capa ctx={ctx} logo={logoBranco} fundacao={fundacao} faixa={faixa} geradoEm={geradoEm} />
      {secoes.map((x, i) => x.desenhar(i + 2))}
    </Document>
  );
}
