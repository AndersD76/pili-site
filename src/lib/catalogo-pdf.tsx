/* eslint-disable jsx-a11y/alt-text -- @react-pdf/renderer Image nao tem prop alt */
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
} from "@react-pdf/renderer";
import { join } from "node:path";
import type { FilialTipo, ProductCategory } from "@prisma/client";
import {
  CATEGORIAS,
  TEXTOS,
  TIPOS_DE_UNIDADE,
  traduzirAplicacao,
  traduzirChave,
  traduzirValor,
  type LocaleCatalogo,
  type TextosCatalogo,
} from "./catalogo-i18n";

/**
 * O catalogo da PILI, folheado no site como uma revista.
 *
 * A ordem e a de um catalogo impresso:
 *
 *   1      capa
 *   2      verso da capa: indice
 *  (3)     a PILI — so quando o numero de produtos e impar (ver abaixo)
 *   ...    um produto por pagina
 *   N-1    frente da contracapa: enderecos, telefones e site
 *   N      contracapa
 *
 * O total precisa ser par, como num livro: a capa abre sozinha, as paginas
 * seguem aos pares e a contracapa fecha sozinha no verso. Com numero impar de
 * produtos a conta nao fecha, e a pagina "a PILI" entra depois do indice.
 *
 * Em cada produto a foto fica do lado de fora da folha — a esquerda nas
 * paginas pares, a direita nas impares — e o texto encosta na lombada: aberto
 * em duas paginas, o catalogo fica espelhado. O numero da pagina tambem vai no
 * canto de fora.
 */

// Vermelho Pili do manual (PANTONE 485 C · RAL 3020).
const RED = "#E30613";
const BLACK = "#0A0A0A";
const GRAPHITE = "#1A1A1A";
const STEEL = "#2A2A2A";
const CONCRETE = "#6B6B6B";
const CEMENT = "#9A9A9A";
const MIST = "#D4D4D4";
const WHITE = "#FFFFFF";

const MARGEM = 40;
/** A4 em paisagem, em pontos. */
const ALTURA_PAGINA = 595.28;
const ALTURA_BARRA = 30;
const ALTURA_RODAPE = 34;
/** O que sobra entre a barra vermelha e o rodape. */
const ALTURA_CORPO = ALTURA_PAGINA - ALTURA_BARRA - ALTURA_RODAPE;
/** Coluna da foto nas paginas de produto. */
const LARGURA_FOTO = 446;
const ALTURA_MINIATURA = 112;
const VAO = 3;

/**
 * O tamanho de cada foto na pagina do produto, em pontos: a grande e ate tres
 * miniaturas embaixo. A rota recorta as fotos exatamente nesses tamanhos — o
 * react-pdf estica a imagem com objectFit "cover" mas nao corta o que sobra,
 * e a sobra vazava por cima da barra e das miniaturas.
 */
export function caixasDasFotos(quantidade: number): { largura: number; altura: number }[] {
  if (quantidade <= 0) return [];
  const miniaturas = Math.min(quantidade - 1, 3);
  const grande = {
    largura: LARGURA_FOTO,
    altura: miniaturas > 0 ? ALTURA_CORPO - ALTURA_MINIATURA - VAO : ALTURA_CORPO,
  };
  const largura = (LARGURA_FOTO - VAO * (miniaturas - 1)) / miniaturas;
  return [
    grande,
    ...Array.from({ length: miniaturas }, () => ({ largura, altura: ALTURA_MINIATURA })),
  ];
}

/** A faixa de foto da capa, da contracapa e da pagina "a PILI". */
export const FAIXA = { largura: 841.89, altura: 170 };

/**
 * Fontes da marca embarcadas em public/fonts.
 *
 * O @react-pdf so entrega as Helvetica nativas sem registro, e o catalogo
 * precisa sair na tipografia do manual: Archivo no texto e nos titulos, IBM
 * Plex Mono nos rotulos e numeros tecnicos.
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
  page: { fontFamily: "Archivo", fontSize: 9, color: BLACK },

  barra: {
    height: ALTURA_BARRA,
    backgroundColor: RED,
    paddingHorizontal: MARGEM,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  barraTexto: { fontSize: 8, fontWeight: 700, color: WHITE, letterSpacing: 2 },

  eyebrow: {
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  regua: { width: 40, height: 3, backgroundColor: RED },

  /* ---------- Pagina de produto ---------- */
  produto: { height: ALTURA_CORPO, flexDirection: "row" },
  fotos: { width: LARGURA_FOTO, height: ALTURA_CORPO },
  semFoto: {
    width: "100%",
    height: ALTURA_CORPO,
    backgroundColor: GRAPHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  semFotoTexto: { fontSize: 8, color: CEMENT, letterSpacing: 2 },
  miniaturas: { flexDirection: "row", marginTop: VAO },
  texto: { flex: 1, paddingTop: 26, paddingBottom: 22, paddingHorizontal: 30 },
  nome: { fontSize: 21, fontWeight: 900, lineHeight: 1.12, marginTop: 8 },
  tagline: { fontSize: 9.5, color: CONCRETE, marginTop: 5, lineHeight: 1.35 },
  descricao: { fontSize: 8.5, color: STEEL, lineHeight: 1.5, marginTop: 14 },

  destaques: {
    flexDirection: "row",
    marginTop: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: MIST,
  },
  destaque: { flex: 1, paddingRight: 8 },
  destaqueDivisor: { borderLeftWidth: 1, borderLeftColor: MIST, paddingLeft: 12 },
  destaqueValor: { fontFamily: "PlexMono", fontSize: 13, fontWeight: 700 },
  destaqueLabel: {
    fontSize: 6.5,
    fontWeight: 600,
    color: CONCRETE,
    letterSpacing: 1.4,
    marginTop: 4,
    textTransform: "uppercase",
  },

  secao: { marginTop: 14 },
  secaoTitulo: { marginBottom: 6 },
  specColunas: { flexDirection: "row" },
  specColuna: { flex: 1 },
  specColunaDir: { marginLeft: 18 },
  specLinha: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingVertical: 4.5,
    borderBottomWidth: 1,
    borderBottomColor: MIST,
  },
  specChave: { fontSize: 8, color: STEEL, paddingRight: 6 },
  specValor: { fontSize: 8, fontWeight: 700, textAlign: "right" },

  diferenciais: { flexDirection: "row", flexWrap: "wrap" },
  diferencial: { width: "50%", flexDirection: "row", marginBottom: 9 },
  diferencialIcone: { width: 21, paddingTop: 1 },
  diferencialTexto: { flex: 1, paddingRight: 12 },
  diferencialTitulo: { fontSize: 8.5, fontWeight: 700, marginBottom: 2 },
  diferencialDesc: { fontSize: 7.3, color: CONCRETE, lineHeight: 1.4 },

  pedido: { marginTop: "auto", paddingTop: 14 },
  pedidoTitulo: { fontSize: 13, fontWeight: 900, marginTop: 10 },
  pedidoCanal: { fontFamily: "PlexMono", fontSize: 8, fontWeight: 700, color: STEEL, marginTop: 4 },

  rodape: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: ALTURA_RODAPE,
    paddingHorizontal: MARGEM,
    borderTopWidth: 1,
    borderTopColor: MIST,
    alignItems: "center",
    justifyContent: "space-between",
  },
  rodapeTexto: { fontSize: 7, color: CONCRETE, letterSpacing: 0.6 },
  rodapeSite: { fontSize: 7, fontWeight: 700, letterSpacing: 0.6 },
  rodapeNumero: { fontFamily: "PlexMono", fontSize: 10, fontWeight: 700 },

  /* ---------- Capa ---------- */
  capa: { backgroundColor: BLACK },
  // A faixa de foto comeca a 351 pt do topo: o texto da capa tem de acabar
  // antes, com folga — titulo e subtitulo numa linha so.
  capaCorpo: { paddingHorizontal: MARGEM, paddingTop: 52 },
  capaLogo: { width: 148, height: 46, objectFit: "contain", marginBottom: 38 },
  capaTitulo: { fontSize: 40, fontWeight: 900, color: WHITE, lineHeight: 1.1 },
  capaRegua: { width: 64, height: 4, backgroundColor: RED, marginVertical: 18 },
  capaSubtitulo: { fontSize: 12, color: CEMENT, lineHeight: 1.5 },
  capaChamada: {
    fontFamily: "PlexMono",
    fontSize: 11,
    fontWeight: 700,
    color: WHITE,
    marginTop: 14,
  },
  capaImagem: {
    position: "absolute",
    bottom: 74,
    left: 0,
    width: FAIXA.largura,
    height: FAIXA.altura,
  },
  capaRodape: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: MARGEM,
    paddingVertical: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: STEEL,
  },
  capaRodapeTexto: { fontSize: 8, color: CEMENT, letterSpacing: 1 },

  /* ---------- Indice ---------- */
  indice: { paddingHorizontal: MARGEM, paddingTop: 28 },
  indiceTitulo: { fontSize: 26, fontWeight: 900, marginBottom: 4 },
  indiceLegenda: { fontSize: 9, color: CONCRETE },
  indiceColunas: { flexDirection: "row", marginTop: 8 },
  indiceColuna: { flex: 1 },
  indiceColunaDir: { marginLeft: 36 },
  indiceGrupo: { marginTop: 16 },
  indiceGrupoTitulo: { color: RED, marginBottom: 4 },
  indiceLinha: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: MIST,
  },
  indicePagina: {
    fontFamily: "PlexMono",
    fontSize: 10,
    fontWeight: 700,
    color: RED,
    width: 30,
  },
  indiceNome: { fontSize: 9.5, fontWeight: 600, maxLines: 1, textOverflow: "ellipsis" },
  indiceResumo: {
    fontSize: 7,
    color: CONCRETE,
    marginTop: 1.5,
    maxLines: 1,
    textOverflow: "ellipsis",
  },

  /* ---------- A PILI ---------- */
  numeros: { flexDirection: "row", marginTop: 22 },
  numero: { flex: 1, paddingRight: 10 },
  numeroDivisor: { borderLeftWidth: 1, borderLeftColor: MIST, paddingLeft: 14 },
  numeroValor: { fontFamily: "PlexMono", fontSize: 20, fontWeight: 700 },
  numeroLabel: {
    fontSize: 6.5,
    fontWeight: 600,
    color: CONCRETE,
    letterSpacing: 1.4,
    marginTop: 5,
    textTransform: "uppercase",
  },
  declaracao: { flexDirection: "row", marginTop: 22 },
  declaracaoBarra: { width: 3, backgroundColor: RED, marginRight: 12 },
  declaracaoTexto: { fontSize: 11, fontWeight: 700, lineHeight: 1.45, flex: 1 },

  /* ---------- Enderecos (frente da contracapa) ---------- */
  contato: { paddingHorizontal: MARGEM, paddingTop: 44 },
  contatoTitulo: { fontSize: 30, fontWeight: 900, lineHeight: 1.15 },
  contatoTexto: {
    fontSize: 9.5,
    color: STEEL,
    lineHeight: 1.55,
    marginTop: 10,
    maxWidth: 440,
  },
  canais: {
    flexDirection: "row",
    marginTop: 34,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: MIST,
  },
  canal: { flex: 1, paddingRight: 10 },
  canalLabel: {
    fontSize: 6.5,
    fontWeight: 700,
    color: CONCRETE,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    marginBottom: 5,
  },
  canalValor: { fontFamily: "PlexMono", fontSize: 11, fontWeight: 700 },
  unidadesTitulo: { color: RED, marginTop: 34, marginBottom: 4 },
  unidades: { flexDirection: "row", flexWrap: "wrap" },
  unidade: { paddingRight: 16, paddingTop: 10 },
  unidadeNome: { fontSize: 10, fontWeight: 700 },
  unidadeTipo: {
    fontSize: 6,
    fontWeight: 600,
    color: CONCRETE,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginTop: 2,
  },
  unidadeEndereco: { fontSize: 8.5, color: STEEL, lineHeight: 1.5, marginTop: 5 },
  unidadeTelefone: { fontFamily: "PlexMono", fontSize: 9, fontWeight: 700, marginTop: 4 },
  chamada: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: ALTURA_RODAPE,
    height: 86,
    backgroundColor: GRAPHITE,
    paddingHorizontal: MARGEM,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chamadaTexto: { fontSize: 20, fontWeight: 900, color: WHITE },
  chamadaCanal: { fontFamily: "PlexMono", fontSize: 10, fontWeight: 700, color: RED },

  /* ---------- Contracapa ---------- */
  contracapa: { backgroundColor: BLACK },
  contracapaCorpo: { paddingHorizontal: MARGEM, paddingTop: 52 },
  contracapaTexto: {
    fontSize: 11,
    color: CEMENT,
    lineHeight: 1.6,
    maxWidth: 380,
  },
  contracapaSite: { fontSize: 22, fontWeight: 700, color: RED, marginTop: 26 },
  contracapaRazaoTexto: { fontSize: 7.5, color: CONCRETE, letterSpacing: 0.6 },
});

/**
 * Icones de linha desenhados aqui.
 *
 * O campo Feature.icon guarda nomes do lucide, mas o react-pdf nao renderiza
 * componentes React arbitrarios dentro do PDF — so as primitivas de Svg.
 */
function Icone({ nome }: { nome: string | null }) {
  const traco = { stroke: BLACK, strokeWidth: 1.6, fill: "none" };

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
            <Path
              d="M12 2 L20 5 V11 C20 16 16 20 12 22 C8 20 4 16 4 11 V5 Z"
              {...traco}
            />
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
    <Svg width={17} height={17} viewBox="0 0 24 24">
      {desenho()}
    </Svg>
  );
}

export interface ProdutoPdf {
  slug: string;
  category: ProductCategory;
  name: string;
  tagline: string;
  description: string;
  specs: { key: string; value: string }[];
  features: { title: string; description: string; icon: string | null }[];
  aplicacoes: string[];
  /**
   * A primeira e a foto grande; as seguintes, ate tres, as miniaturas — ja
   * recortadas nos tamanhos de `caixasDasFotos`.
   */
  imagens: string[];
  /** A primeira foto recortada na FAIXA, para capa e contracapa. */
  faixa: string | null;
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

export interface CatalogoPdfProps {
  produtos: ProdutoPdf[];
  locale: LocaleCatalogo;
  /** Numeros institucionais do site, usados na pagina "a PILI". */
  stats: { equipamentos: string; paises: string; anos: string };
  logoWhiteDataUri: string;
  contato: ContatoPdf;
  unidades: UnidadePdf[];
  geradoEm: string;
}

const ORDEM_CATEGORIAS: ProductCategory[] = [
  "TOMBADOR_FIXO",
  "TOMBADOR_MOVEL",
  "COLETOR_AMOSTRAS",
  "UNIDADE_TRANSBORDO",
  "ESPECIAL",
];

/** Agrupa por categoria preservando a ordem definida no admin. */
function ordenar(produtos: ProdutoPdf[]): ProdutoPdf[] {
  return [...produtos].sort(
    (a, b) =>
      ORDEM_CATEGORIAS.indexOf(a.category) -
      ORDEM_CATEGORIAS.indexOf(b.category),
  );
}

/** "4" -> "04": o numero da pagina e o do indice saem iguais. */
const numeroDaPagina = (n: number) => String(n).padStart(2, "0");

/** Os tres numeros de destaque do produto. */
function destaques(
  p: ProdutoPdf,
  t: TextosCatalogo,
  locale: LocaleCatalogo,
) {
  const achar = (chave: string) => p.specs.find((sp) => sp.key === chave);
  const escolhidos: { valor: string; label: string }[] = [];
  const capacidade = achar("Capacidade") ?? achar("Forca");
  const comprimento = achar("Comprimento") ?? achar("Profundidade");
  const ciclo = achar("Ciclo") ?? achar("Motor");

  if (capacidade) {
    escolhidos.push({
      valor: traduzirValor(capacidade.value, locale),
      label: capacidade.key === "Capacidade" ? t.statCapacidade : traduzirChave(capacidade.key, locale),
    });
  }
  if (comprimento) {
    escolhidos.push({
      valor: traduzirValor(comprimento.value, locale),
      label:
        comprimento.key === "Comprimento"
          ? t.statComprimento
          : traduzirChave(comprimento.key, locale),
    });
  }
  if (ciclo) {
    escolhidos.push({
      valor: traduzirValor(ciclo.value, locale),
      label: ciclo.key === "Ciclo" ? t.statCiclo : traduzirChave(ciclo.key, locale),
    });
  }
  return escolhidos;
}

/**
 * Divide os grupos do indice em duas colunas sem partir nenhum grupo: a
 * primeira coluna leva grupos ate passar da metade das linhas.
 */
function colunasDoIndice<G extends { itens: unknown[] }>(grupos: G[]): [G[], G[]] {
  const peso = (g: G) => g.itens.length + 1.5;
  const total = grupos.reduce((n, g) => n + peso(g), 0);
  let acumulado = 0;
  let corte = grupos.length;
  for (const [i, g] of grupos.entries()) {
    if (i > 0 && acumulado + peso(g) / 2 > total / 2) {
      corte = i;
      break;
    }
    acumulado += peso(g);
  }
  return [grupos.slice(0, corte), grupos.slice(corte)];
}

function Cabecalho({ t }: { t: TextosCatalogo }) {
  return (
    <View style={s.barra}>
      <Text style={s.barraTexto}>{t.marca}</Text>
      <Text style={s.barraTexto}>{t.desde}</Text>
    </View>
  );
}

/**
 * Rodape das paginas internas: o numero no canto de fora da folha (esquerda
 * nas pares, direita nas impares) e o assunto da pagina do lado da lombada.
 */
function Rodape({
  numero,
  texto,
  site,
}: {
  numero: number;
  texto: string;
  site: string;
}) {
  const par = numero % 2 === 0;
  return (
    <View style={[s.rodape, { flexDirection: par ? "row" : "row-reverse" }]}>
      <View style={{ flexDirection: par ? "row" : "row-reverse", alignItems: "center" }}>
        <Text style={s.rodapeNumero}>{numeroDaPagina(numero)}</Text>
        <View
          style={{
            width: 1,
            height: 10,
            backgroundColor: MIST,
            marginHorizontal: 10,
          }}
        />
        <Text style={s.rodapeSite}>{site}</Text>
      </View>
      <Text style={s.rodapeTexto}>{texto}</Text>
    </View>
  );
}

function PaginaProduto({
  p,
  t,
  locale,
  numero,
  contato,
}: {
  p: ProdutoPdf;
  t: TextosCatalogo;
  locale: LocaleCatalogo;
  numero: number;
  contato: ContatoPdf;
}) {
  const numeros = destaques(p, t, locale);
  const caixas = caixasDasFotos(p.imagens.length);
  const metade = Math.ceil(p.specs.length / 2);
  const colunas = [p.specs.slice(0, metade), p.specs.slice(metade)].filter((c) => c.length > 0);
  const diferenciais = p.features.slice(0, 4);
  /**
   * Produto com pouca ficha tecnica tem mais texto de apresentacao: a
   * descricao ganha as linhas que a tabela nao usa.
   */
  const linhasDaDescricao = p.specs.length > 4 ? 5 : p.specs.length > 0 ? 8 : 12;
  const aplicacoes = p.aplicacoes.map((a) => traduzirAplicacao(a, locale));
  const rodape = [CATEGORIAS[p.category][locale], ...aplicacoes].join("  ·  ");

  return (
    <Page size="A4" orientation="landscape" style={s.page}>
      <Cabecalho t={t} />
      <View style={[s.produto, { flexDirection: numero % 2 === 0 ? "row" : "row-reverse" }]}>
        <View style={s.fotos}>
          {p.imagens[0] && caixas[0] ? (
            <Image
              src={p.imagens[0]}
              style={{ width: caixas[0].largura, height: caixas[0].altura }}
            />
          ) : (
            <View style={s.semFoto}>
              <Text style={s.semFotoTexto}>{t.semFoto.toUpperCase()}</Text>
            </View>
          )}
          {caixas.length > 1 ? (
            <View style={s.miniaturas}>
              {caixas.slice(1).map((caixa, i) => (
                <Image
                  key={i}
                  src={p.imagens[i + 1]}
                  style={{
                    width: caixa.largura,
                    height: caixa.altura,
                    marginLeft: i > 0 ? VAO : 0,
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>

        <View style={s.texto}>
          <Text style={[s.eyebrow, { color: RED }]}>{CATEGORIAS[p.category][locale]}</Text>
          <Text style={[s.nome, { maxLines: 3 }]}>{p.name}</Text>
          {p.tagline ? <Text style={s.tagline}>{p.tagline}</Text> : null}
          {p.description ? (
            <Text style={[s.descricao, { maxLines: linhasDaDescricao, textOverflow: "ellipsis" }]}>
              {p.description}
            </Text>
          ) : null}

          {numeros.length > 0 ? (
            <View style={s.destaques}>
              {numeros.map((d, i) => (
                <View key={i} style={[s.destaque, i > 0 ? s.destaqueDivisor : {}]}>
                  <Text style={[s.destaqueValor, i === 0 ? { color: RED } : {}]}>
                    {d.valor}
                  </Text>
                  <Text style={s.destaqueLabel}>{d.label}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {colunas.length > 0 ? (
            <View style={s.secao}>
              <Text style={[s.eyebrow, s.secaoTitulo]}>{t.specsTitulo}</Text>
              <View style={s.specColunas}>
                {colunas.map((coluna, ci) => (
                  <View key={ci} style={[s.specColuna, ci === 1 ? s.specColunaDir : {}]}>
                    {coluna.map((sp, i) => (
                      <View key={i} style={s.specLinha}>
                        <Text style={s.specChave}>{traduzirChave(sp.key, locale)}</Text>
                        <Text style={s.specValor}>{traduzirValor(sp.value, locale)}</Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {diferenciais.length > 0 ? (
            <View style={s.secao}>
              <Text style={[s.eyebrow, s.secaoTitulo]}>{t.diferenciais}</Text>
              <View style={s.diferenciais}>
                {diferenciais.map((f, i) => (
                  <View key={i} style={s.diferencial} wrap={false}>
                    <View style={s.diferencialIcone}>
                      <Icone nome={f.icon} />
                    </View>
                    <View style={s.diferencialTexto}>
                      <Text style={s.diferencialTitulo}>{f.title}</Text>
                      <Text style={[s.diferencialDesc, { maxLines: 3, textOverflow: "ellipsis" }]}>
                        {f.description}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* Toda pagina de produto termina pedindo o orcamento. */}
          <View style={s.pedido}>
            <View style={s.regua} />
            <Text style={s.pedidoTitulo}>{t.cta}</Text>
            <Text style={s.pedidoCanal}>
              WhatsApp {contato.whatsapp}    {contato.email}
            </Text>
          </View>
        </View>
      </View>
      <Rodape numero={numero} texto={rodape} site={contato.site} />
    </Page>
  );
}

export function CatalogoPdf({
  produtos,
  locale,
  stats,
  logoWhiteDataUri,
  contato,
  unidades,
  geradoEm,
}: CatalogoPdfProps) {
  registrarFontes();

  const t = TEXTOS[locale];
  const lista = ordenar(produtos);
  const temSobre = lista.length % 2 === 1;
  const primeiraDoProduto = temSobre ? 4 : 3;
  const paginaDosEnderecos = primeiraDoProduto + lista.length;

  const grupos = ORDEM_CATEGORIAS.map((cat) => ({
    cat,
    label: CATEGORIAS[cat][locale],
    itens: lista
      .map((p, i) => ({ p, pagina: primeiraDoProduto + i }))
      .filter(({ p }) => p.category === cat),
  })).filter((g) => g.itens.length > 0);
  const colunasIndice = colunasDoIndice(grupos);
  /** Ate tres unidades dividem a linha; mais que isso, quatro por linha. */
  const larguraDaUnidade = unidades.length + 1 <= 3 ? "33.33%" : "25%";

  /**
   * Capa, contracapa e "a PILI" com fotos de categorias diferentes: produtos
   * da mesma linha costumam ter fotos quase iguais (o tombador de 10 m e o de
   * 11 m, por exemplo), e capa e contracapa pareceriam repetidas.
   */
  const comFoto = lista.filter((p) => p.faixa);
  const capa = comFoto[0];
  const outra = (usadas: (ProdutoPdf | undefined)[]) =>
    comFoto.find((p) => !usadas.some((u) => u && u.category === p.category)) ??
    comFoto.find((p) => !usadas.includes(p)) ??
    capa;
  const contracapa = outra([capa]);
  const sobre = outra([capa, contracapa]);
  const fotoDaCapa = capa?.faixa;
  const fotoDaContracapa = contracapa?.faixa;
  const fotoDoSobre = sobre?.faixa;

  return (
    <Document
      title={`${t.capaTitulo} — PILI Industrial`}
      author="PILI Industrial"
      subject={t.capaSubtitulo}
      language={locale === "es" ? "es-419" : locale}
    >
      {/* 1 — capa */}
      <Page size="A4" orientation="landscape" style={[s.page, s.capa]}>
        <Cabecalho t={t} />
        <View style={s.capaCorpo}>
          <Image src={logoWhiteDataUri} style={s.capaLogo} />
          <Text style={s.capaTitulo}>{t.capaTitulo}</Text>
          <View style={s.capaRegua} />
          <Text style={s.capaSubtitulo}>{t.capaSubtitulo}</Text>
          <Text style={s.capaChamada}>{t.capaChamada}</Text>
        </View>
        {fotoDaCapa ? <Image src={fotoDaCapa} style={s.capaImagem} /> : null}
        <View style={s.capaRodape}>
          <Text style={s.capaRodapeTexto}>{contato.site}</Text>
          <Text style={s.capaRodapeTexto}>{geradoEm}</Text>
        </View>
      </Page>

      {/* 2 — verso da capa: indice */}
      <Page size="A4" orientation="landscape" style={s.page}>
        <Cabecalho t={t} />
        <View style={s.indice}>
          <Text style={s.indiceTitulo}>{t.indiceTitulo}</Text>
          <Text style={s.indiceLegenda}>{t.indiceLegenda}</Text>
          <View style={s.indiceColunas}>
            {colunasIndice.map((coluna, ci) => (
              <View key={ci} style={[s.indiceColuna, ci === 1 ? s.indiceColunaDir : {}]}>
                {coluna.map((g) => (
                  <View key={g.cat} style={s.indiceGrupo}>
                    <Text style={[s.eyebrow, s.indiceGrupoTitulo]}>{g.label}</Text>
                    {g.itens.map(({ p, pagina }) => (
                      <View key={p.slug} style={s.indiceLinha}>
                        <Text style={s.indicePagina}>{numeroDaPagina(pagina)}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={s.indiceNome}>{p.name}</Text>
                          {p.tagline ? <Text style={s.indiceResumo}>{p.tagline}</Text> : null}
                        </View>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </View>
        <Rodape numero={2} texto={t.indiceTitulo} site={contato.site} />
      </Page>

      {/* 3 — a PILI, so para fechar o total par */}
      {temSobre ? (
        <Page size="A4" orientation="landscape" style={s.page}>
          <Cabecalho t={t} />
          <View style={[s.contato, { paddingTop: 40 }]}>
            <Text style={[s.eyebrow, { color: RED }]}>{t.desde}</Text>
            <Text style={[s.nome, { fontSize: 30 }]}>{t.sobreTitulo}</Text>
            <Text style={[s.tagline, { fontSize: 11, marginTop: 8 }]}>{t.capaSubtitulo}</Text>
            <View style={{ flexDirection: "row", marginTop: 4 }}>
              <View style={{ flex: 1, paddingRight: 36 }}>
                <View style={s.declaracao}>
                  <View style={s.declaracaoBarra} />
                  <Text style={s.declaracaoTexto}>{t.declaracao}</Text>
                </View>
                <Text style={[s.descricao, { marginTop: 16 }]}>{t.normasTexto}</Text>
              </View>
              <View style={[s.numeros, { flex: 1 }]}>
                {[
                  { valor: stats.equipamentos, label: t.statEquipamentos },
                  { valor: stats.paises, label: t.statPaises },
                  { valor: stats.anos, label: t.statAnos },
                ].map((d, i) => (
                  <View key={i} style={[s.numero, i > 0 ? s.numeroDivisor : {}]}>
                    <Text style={[s.numeroValor, i === 0 ? { color: RED } : {}]}>{d.valor}</Text>
                    <Text style={s.numeroLabel}>{d.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
          {fotoDoSobre ? (
            <Image src={fotoDoSobre} style={[s.capaImagem, { bottom: ALTURA_RODAPE }]} />
          ) : null}
          <Rodape numero={3} texto={t.sobreTitulo} site={contato.site} />
        </Page>
      ) : null}

      {/* um produto por pagina */}
      {lista.map((p, i) => (
        <PaginaProduto
          key={p.slug}
          p={p}
          t={t}
          locale={locale}
          numero={primeiraDoProduto + i}
          contato={contato}
        />
      ))}

      {/* frente da contracapa: enderecos e site */}
      <Page size="A4" orientation="landscape" style={s.page}>
        <Cabecalho t={t} />
        <View style={s.contato}>
          <Text style={s.contatoTitulo}>{t.contatoTitulo}</Text>
          <Text style={s.contatoTexto}>{t.contatoTexto}</Text>

          <View style={s.canais}>
            {[
              { label: t.telefone, valor: contato.telefone },
              { label: "WhatsApp", valor: contato.whatsapp },
              { label: t.email, valor: contato.email },
              { label: t.site, valor: contato.site, destaque: true },
            ].map((c) => (
              <View key={c.label} style={s.canal}>
                <Text style={s.canalLabel}>{c.label}</Text>
                <Text style={[s.canalValor, c.destaque ? { color: RED, fontSize: 12 } : {}]}>
                  {c.valor}
                </Text>
              </View>
            ))}
          </View>

          <Text style={[s.eyebrow, s.unidadesTitulo]}>{t.unidades}</Text>
          <View style={s.unidades}>
            <View style={[s.unidade, { width: larguraDaUnidade }]} wrap={false}>
              <Text style={s.unidadeNome}>{t.matriz}</Text>
              <Text style={s.unidadeEndereco}>{contato.endereco}</Text>
              <Text style={s.unidadeTelefone}>{contato.telefone}</Text>
            </View>
            {unidades.map((u, i) => (
              <View key={i} style={[s.unidade, { width: larguraDaUnidade }]} wrap={false}>
                <Text style={s.unidadeNome}>{u.nome}</Text>
                <Text style={s.unidadeTipo}>{TIPOS_DE_UNIDADE[u.tipo][locale]}</Text>
                <Text style={s.unidadeEndereco}>
                  {u.endereco}
                  {"\n"}
                  {u.cidade}/{u.uf}
                  {u.cep ? ` — ${u.cep}` : ""}
                </Text>
                {u.telefone ? <Text style={s.unidadeTelefone}>{u.telefone}</Text> : null}
              </View>
            ))}
          </View>
        </View>
        <View style={s.chamada}>
          <Text style={s.chamadaTexto}>{t.cta}</Text>
          <Text style={s.chamadaCanal}>
            {contato.site}    WhatsApp {contato.whatsapp}
          </Text>
        </View>
        <Rodape numero={paginaDosEnderecos} texto={t.unidades} site={contato.site} />
      </Page>

      {/* contracapa */}
      <Page size="A4" orientation="landscape" style={[s.page, s.contracapa]}>
        <Cabecalho t={t} />
        <View style={s.contracapaCorpo}>
          <Image src={logoWhiteDataUri} style={s.capaLogo} />
          <Text style={s.contracapaTexto}>{t.declaracao}</Text>
          <Text style={s.contracapaSite}>{contato.site}</Text>
        </View>
        {fotoDaContracapa ? <Image src={fotoDaContracapa} style={s.capaImagem} /> : null}
        <View style={s.capaRodape}>
          <Text style={s.contracapaRazaoTexto}>
            {contato.razaoSocial} — CNPJ {contato.cnpj}
          </Text>
          <Text style={s.contracapaRazaoTexto}>
            {t.geradoEm} {geradoEm}
          </Text>
        </View>
      </Page>
    </Document>
  );
}
