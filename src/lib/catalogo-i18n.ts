import type { FilialTipo, ProductCategory } from "@prisma/client";

/**
 * Textos e dicionarios do catalogo em PDF.
 *
 * As specs ficam no banco num idioma so — umas antigas sem acento ("Angulo
 * maximo"), as novas com ("Ângulo de inclinação"). A busca compara sem acento
 * e sem caixa, entao as duas formas caem na mesma traducao, e o PDF em
 * espanhol sai da mesma fonte que o em portugues.
 */
export type LocaleCatalogo = "pt-BR" | "es";

/** Rotulos fixos do catalogo. Tipado para o PDF nao indexar chave inexistente. */
export interface TextosCatalogo {
  marca: string;
  catalogo: string;
  desde: (ano: number) => string;

  capaTitulo: string;
  capaSubtitulo: string;
  capaFaixa: (metros: string, toneladas: string) => string;

  sobreRotulo: string;
  sobreTitulo: string;
  sobreTexto: (ano: number) => string[];
  statEquipamentos: string;
  statPaises: string;
  statAnos: string;
  setoresTitulo: string;
  setores: [string, string, string, string];

  linhaRotulo: string;
  linhaTitulo: string;
  linhaTexto: string;
  colunaModelo: string;
  colunaPagina: string;
  configuracoesTitulo: string;
  instalacao: string;
  instalacaoValor: string;
  opcionais: string;
  opcionaisValor: string;
  indiceTitulo: string;

  anatomiaRotulo: string;
  anatomiaTitulo: string;
  anatomiaPartes: [string, string, string, string, string];
  comoFuncionaTitulo: string;
  comoFunciona: { titulo: string; texto: string }[];

  tombadorRotulo: string;
  metros: string;
  indicadoPara: string;
  diferenciais: string;
  fichaTecnica: string;
  destaqueCapacidade: string;
  destaqueMotor: string;
  destaqueReservatorio: string;
  destaqueInclinacao: string;

  movelRotulo: string;
  /** "móvel" ao lado do tamanho, na tabela da linha. */
  movel: string;
  movelTitulo: string;
  movelChamada: string;
  movelTexto: string;
  movelLegendas: [string, string, string];
  movelFicha: (nome: string) => string;

  economizador: string;
  economizadorRotulo: string;
  economizadorTitulo: string;
  economizadorDisponivel: string;
  economizadorEconomia: string;
  economizadorTexto: [string, string];
  graficoTitulo: string;
  graficoConvencional: string;
  graficoPili: string;
  graficoEixo: string;
  graficoNota: string;
  graficoFases: string[];

  coletorRotulo: string;
  coletorFixo: string;
  coletorMovel: string;
  coletorVacuo: string;
  coletorGiro: string;
  coletorDimensoes: string;

  especiaisRotulo: string;
  especiaisTitulo: string;
  especiaisTexto: string;
  especiaisChamadaTitulo: string;
  especiaisChamadaTexto: string;

  contatoRotulo: string;
  contatoTitulo: string;
  contatoTexto: string;
  telefone: string;
  email: string;
  site: string;
  unidades: string;
  matriz: string;
  cta: string;
  geradoEm: string;
}

export const TEXTOS: Record<LocaleCatalogo, TextosCatalogo> = {
  "pt-BR": {
    marca: "PILI Industrial",
    catalogo: "Catálogo de produtos",
    desde: (ano) => `Desde ${ano}`,

    capaTitulo: "Tombadores hidráulicos",
    capaSubtitulo: "e coletores de amostras de grãos",
    capaFaixa: (m, t) => `${m} metros · ${t} toneladas`,

    sobreRotulo: "A PILI",
    sobreTitulo: "Engenharia própria, da estrutura ao painel de comando",
    sobreTexto: (ano) => [
      `Desde ${ano}, a PILI projeta e fabrica em Erechim, no Rio Grande do Sul, tombadores hidráulicos e equipamentos para a descarga de granéis.`,
      "Projeto, fabricação, montagem e assistência técnica são próprios: cada componente é dimensionado pela nossa engenharia.",
      "Os equipamentos seguem a NR-12 e a NR-10, com estrutura em aço ASTM A572 Gr.50.",
    ],
    statEquipamentos: "Equipamentos entregues",
    statPaises: "Países atendidos",
    statAnos: "Anos de fábrica",
    setoresTitulo: "Setores atendidos",
    setores: ["Bebidas", "Grãos", "Fertilizantes", "Siderurgia"],

    linhaRotulo: "Linha de tombadores",
    linhaTitulo: "Um tamanho para cada operação",
    linhaTexto:
      "Valores de referência. Cada projeto é confirmado pela engenharia PILI para o caminhão, a carga e a obra do cliente.",
    colunaModelo: "Modelo",
    colunaPagina: "Pág.",
    configuracoesTitulo: "Configurações",
    instalacao: "Instalação",
    instalacaoValor: "Fixa ou móvel",
    opcionais: "Opcionais",
    opcionaisValor: "Sob consulta",
    indiceTitulo: "Neste catálogo",

    anatomiaRotulo: "Tombador de 30 m · cilindro interno",
    anatomiaTitulo: "Anatomia de um tombador",
    anatomiaPartes: [
      "Trava chassi",
      "Garras para ancoragem",
      "Calhas laterais",
      "Grelhas",
      "Trava rodas",
    ],
    comoFuncionaTitulo: "Como funciona a descarga",
    comoFunciona: [
      {
        titulo: "Posicionamento",
        texto: "O caminhão sobe na plataforma e para na posição de descarga.",
      },
      {
        titulo: "Travamento",
        texto: "A trava rodas e, nos modelos maiores, a trava chassi prendem o veículo.",
      },
      {
        titulo: "Basculamento",
        texto: "Os cilindros hidráulicos inclinam a plataforma a 35° ou 40°.",
      },
      {
        titulo: "Descarga",
        texto: "A carga escoa pelas grelhas e a plataforma volta à posição inicial.",
      },
    ],

    tombadorRotulo: "Tombador hidráulico",
    metros: "metros",
    indicadoPara: "Indicado para",
    diferenciais: "Diferenciais",
    fichaTecnica: "Ficha técnica",
    destaqueCapacidade: "Capacidade",
    destaqueMotor: "Motor",
    destaqueReservatorio: "Reservatório",
    destaqueInclinacao: "Inclinação",

    movelRotulo: "Tombador móvel",
    movel: "móvel",
    movelTitulo: "De 10 a 21 metros",
    movelChamada: "Sistema patenteado de trava chassi para tombadores móveis.",
    movelTexto:
      "Com funcionamento articulado, a trava se recolhe no momento da movimentação da plataforma: o tombador opera com segurança e atende equipamentos maiores.",
    movelLegendas: [
      "Trava chassi patenteada",
      "Rodas de movimentação",
      "Descarga em operação",
    ],
    movelFicha: (nome) => `Ficha técnica · ${nome}`,

    economizador: "Economizador",
    economizadorRotulo: "Economizador PILI · sistema patenteado",
    economizadorTitulo: "Menos energia, menos óleo, menos desgaste",
    economizadorDisponivel: "Disponível para tombadores de 21, 26 e 30 metros",
    economizadorEconomia: "de economia aproximada de eletricidade",
    economizadorTexto: [
      "O economizador dispensa o trocador de calor porque usa um motor para cada operação: um motor de 4 cv aciona as travas, e o motor de 50 cv entra só no basculamento da plataforma. No resto do tempo os dois ficam desligados, e o óleo quase não aquece.",
      "O sistema usa menos óleo, facilita a filtragem na manutenção, degrada pouco o óleo, poupa mangueiras e conexões e consome menos energia elétrica.",
    ],
    graficoTitulo: "Consumo de energia ao longo de uma descarga",
    graficoConvencional: "Sistema convencional",
    graficoPili: "Sistema PILI",
    graficoEixo: "Consumo",
    graficoNota:
      "Representação ilustrativa. A área cinza acima da vermelha é a energia que o sistema convencional gasta a mais.",
    graficoFases: [
      "Partida",
      "Espera do caminhão",
      "Travamento",
      "Abertura das tampas",
      "Subida da plataforma",
      "Descida da plataforma",
      "Fechamento das tampas",
      "Destravamento",
    ],

    coletorRotulo: "Coletor de amostras de grãos",
    coletorFixo: "Coletor fixo",
    coletorMovel: "Coletor móvel",
    coletorVacuo:
      "Tecnologia de vácuo “0” na face bocal: entra na sonda só o material da parte interna, para uma amostra de maior qualidade.",
    coletorGiro: "Giro do braço",
    coletorDimensoes: "Dimensões em milímetros",

    especiaisRotulo: "Projetos especiais",
    especiaisTitulo: "Equipamentos sob medida",
    especiaisTexto:
      "Além da linha padrão, a PILI desenvolve tombadores e sistemas para culturas e processos específicos.",
    especiaisChamadaTitulo: "Sua operação é diferente?",
    especiaisChamadaTexto: "A engenharia PILI desenha o equipamento para ela.",

    contatoRotulo: "Contato",
    contatoTitulo: "Fale com a engenharia PILI",
    contatoTexto:
      "Projeto, fabricação, montagem e assistência técnica próprios. Atendemos Brasil, Paraguai, Argentina e Uruguai.",
    telefone: "Telefone",
    email: "E-mail",
    site: "Site",
    unidades: "Unidades",
    matriz: "Matriz",
    cta: "Solicite um orçamento",
    geradoEm: "Catálogo gerado em",
  },
  es: {
    marca: "PILI Industrial",
    catalogo: "Catálogo de productos",
    desde: (ano) => `Desde ${ano}`,

    capaTitulo: "Volcadores hidráulicos",
    capaSubtitulo: "y caladores de muestras de granos",
    capaFaixa: (m, t) => `${m} metros · ${t} toneladas`,

    sobreRotulo: "PILI",
    sobreTitulo: "Ingeniería propia, de la estructura al panel de mando",
    sobreTexto: (ano) => [
      `Desde ${ano}, PILI diseña y fabrica en Erechim, Rio Grande do Sul (Brasil), volcadores hidráulicos y equipos para la descarga de graneles.`,
      "Proyecto, fabricación, montaje y asistencia técnica son propios: cada componente es dimensionado por nuestra ingeniería.",
      "Los equipos cumplen la NR-12 y la NR-10, con estructura en acero ASTM A572 Gr.50.",
    ],
    statEquipamentos: "Equipos entregados",
    statPaises: "Países atendidos",
    statAnos: "Años de fábrica",
    setoresTitulo: "Sectores atendidos",
    setores: ["Bebidas", "Granos", "Fertilizantes", "Siderurgia"],

    linhaRotulo: "Línea de volcadores",
    linhaTitulo: "Un tamaño para cada operación",
    linhaTexto:
      "Valores de referencia. Cada proyecto es confirmado por la ingeniería PILI para el camión, la carga y la obra del cliente.",
    colunaModelo: "Modelo",
    colunaPagina: "Pág.",
    configuracoesTitulo: "Configuraciones",
    instalacao: "Instalación",
    instalacaoValor: "Fija o móvil",
    opcionais: "Opcionales",
    opcionaisValor: "A consultar",
    indiceTitulo: "En este catálogo",

    anatomiaRotulo: "Volcador de 30 m · cilindro interno",
    anatomiaTitulo: "Anatomía de un volcador",
    anatomiaPartes: [
      "Traba de chasis",
      "Garras de anclaje",
      "Canaletas laterales",
      "Rejillas",
      "Traba de ruedas",
    ],
    comoFuncionaTitulo: "Cómo funciona la descarga",
    comoFunciona: [
      {
        titulo: "Posicionamiento",
        texto: "El camión sube a la plataforma y se detiene en la posición de descarga.",
      },
      {
        titulo: "Trabado",
        texto: "La traba de ruedas y, en los modelos mayores, la traba de chasis sujetan el vehículo.",
      },
      {
        titulo: "Volcado",
        texto: "Los cilindros hidráulicos inclinan la plataforma a 35° o 40°.",
      },
      {
        titulo: "Descarga",
        texto: "La carga cae por las rejillas y la plataforma vuelve a la posición inicial.",
      },
    ],

    tombadorRotulo: "Volcador hidráulico",
    metros: "metros",
    indicadoPara: "Indicado para",
    diferenciais: "Diferenciales",
    fichaTecnica: "Ficha técnica",
    destaqueCapacidade: "Capacidad",
    destaqueMotor: "Motor",
    destaqueReservatorio: "Depósito",
    destaqueInclinacao: "Inclinación",

    movelRotulo: "Volcador móvil",
    movel: "móvil",
    movelTitulo: "De 10 a 21 metros",
    movelChamada: "Sistema patentado de traba de chasis para volcadores móviles.",
    movelTexto:
      "Con funcionamiento articulado, la traba se recoge al mover la plataforma: el volcador opera con seguridad y atiende equipos mayores.",
    movelLegendas: [
      "Traba de chasis patentada",
      "Ruedas de desplazamiento",
      "Descarga en operación",
    ],
    movelFicha: (nome) => `Ficha técnica · ${nome}`,

    economizador: "Economizador",
    economizadorRotulo: "Economizador PILI · sistema patentado",
    economizadorTitulo: "Menos energía, menos aceite, menos desgaste",
    economizadorDisponivel: "Disponible para volcadores de 21, 26 y 30 metros",
    economizadorEconomia: "de ahorro aproximado de electricidad",
    economizadorTexto: [
      "El economizador prescinde del intercambiador de calor porque usa un motor para cada operación: un motor de 4 cv acciona las trabas, y el motor de 50 cv entra solo en el volcado de la plataforma. El resto del tiempo ambos quedan apagados, y el aceite casi no se calienta.",
      "El sistema usa menos aceite, facilita el filtrado en el mantenimiento, degrada poco el aceite, preserva mangueras y conexiones y consume menos energía eléctrica.",
    ],
    graficoTitulo: "Consumo de energía a lo largo de una descarga",
    graficoConvencional: "Sistema convencional",
    graficoPili: "Sistema PILI",
    graficoEixo: "Consumo",
    graficoNota:
      "Representación ilustrativa. El área gris sobre la roja es la energía que el sistema convencional gasta de más.",
    graficoFases: [
      "Arranque",
      "Espera del camión",
      "Trabado",
      "Apertura de tapas",
      "Subida de la plataforma",
      "Bajada de la plataforma",
      "Cierre de tapas",
      "Destrabado",
    ],

    coletorRotulo: "Calador de muestras de granos",
    coletorFixo: "Calador fijo",
    coletorMovel: "Calador móvil",
    coletorVacuo:
      "Tecnología de vacío “0” en la boca: entra en la sonda solo el material de la parte interna, para una muestra de mayor calidad.",
    coletorGiro: "Giro del brazo",
    coletorDimensoes: "Dimensiones en milímetros",

    especiaisRotulo: "Proyectos especiales",
    especiaisTitulo: "Equipos a medida",
    especiaisTexto:
      "Además de la línea estándar, PILI desarrolla volcadores y sistemas para cultivos y procesos específicos.",
    especiaisChamadaTitulo: "¿Su operación es diferente?",
    especiaisChamadaTexto: "La ingeniería PILI diseña el equipo para ella.",

    contatoRotulo: "Contacto",
    contatoTitulo: "Hable con la ingeniería PILI",
    contatoTexto:
      "Proyecto, fabricación, montaje y asistencia técnica propios. Atendemos Brasil, Paraguay, Argentina y Uruguay.",
    telefone: "Teléfono",
    email: "Correo electrónico",
    site: "Sitio web",
    unidades: "Unidades",
    matriz: "Casa matriz",
    cta: "Solicite una cotización",
    geradoEm: "Catálogo generado en",
  },
};

export const CATEGORIAS: Record<
  ProductCategory,
  Record<LocaleCatalogo, string>
> = {
  TOMBADOR_FIXO: { "pt-BR": "Tombadores fixos", es: "Volcadores fijos" },
  TOMBADOR_MOVEL: { "pt-BR": "Tombadores móveis", es: "Volcadores móviles" },
  COLETOR_AMOSTRAS: {
    "pt-BR": "Coletores de amostras",
    es: "Caladores de muestras",
  },
  UNIDADE_TRANSBORDO: {
    "pt-BR": "Unidades de transbordo",
    es: "Unidades de trasbordo",
  },
  ESPECIAL: { "pt-BR": "Equipamentos especiais", es: "Equipos especiales" },
};

/** Tipo de cada unidade, como o rodapé do site mostra. */
export const TIPOS_DE_UNIDADE: Record<FilialTipo, Record<LocaleCatalogo, string>> = {
  FILIAL: { "pt-BR": "Filial", es: "Sucursal" },
  ESCRITORIO: { "pt-BR": "Escritório comercial", es: "Oficina comercial" },
  ASSISTENCIA: { "pt-BR": "Assistência técnica", es: "Asistencia técnica" },
};

/**
 * Forma de comparar chaves e valores: sem acento, sem caixa e com espacos
 * normalizados. "Ângulo de inclinação" e "Angulo de inclinacao" sao a mesma.
 */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

type Par = [string, string];

/** Monta o dicionario ja com as chaves normalizadas. */
function dicionario(entradas: Record<string, Par>): Map<string, Par> {
  return new Map(Object.entries(entradas).map(([k, v]) => [normalizar(k), v]));
}

/** Chaves de spec -> [pt-BR, es]. Chave fora daqui sai como esta no banco. */
const CHAVES = dicionario({
  Capacidade: ["Capacidade", "Capacidad"],
  Comprimento: ["Comprimento", "Longitud"],
  Largura: ["Largura", "Ancho"],
  "Angulo maximo": ["Ângulo máximo", "Ángulo máximo"],
  "Angulo de inclinacao": ["Ângulo de inclinação", "Ángulo de inclinación"],
  Ciclo: ["Ciclo", "Ciclo"],
  Motor: ["Motor", "Motor"],
  "Motor principal": ["Motor principal", "Motor principal"],
  Estrutura: ["Estrutura", "Estructura"],
  Peso: ["Peso", "Peso"],
  Tipo: ["Tipo", "Tipo"],
  Acionamento: ["Acionamento", "Accionamiento"],
  Normas: ["Normas", "Normas"],
  Instalacao: ["Instalação", "Instalación"],
  Forca: ["Força", "Fuerza"],
  "Abertura maxima": ["Abertura máxima", "Apertura máxima"],
  Material: ["Material", "Material"],
  Amostra: ["Amostra", "Muestra"],
  Reservatorio: ["Reservatório", "Depósito"],
  "Reservatorio de oleo": ["Reservatório de óleo", "Depósito de aceite"],
  "Oleo hidraulico": ["Óleo hidráulico", "Aceite hidráulico"],
  "Quantidade de oleo": ["Quantidade de óleo", "Cantidad de aceite"],
  Cilindros: ["Cilindros", "Cilindros"],
  Travamento: ["Travamento", "Traba"],
  Voltagem: ["Voltagem", "Tensión"],
  Descarga: ["Descarga", "Descarga"],
  Profundidade: ["Profundidade", "Profundidad"],
  Resfriamento: ["Resfriamento", "Refrigeración"],
  Curso: ["Curso", "Carrera"],
  Vazao: ["Vazão", "Caudal"],
  Mobilidade: ["Mobilidade", "Movilidad"],
  Alimentacao: ["Alimentação", "Alimentación"],
  Rastreabilidade: ["Rastreabilidade", "Trazabilidad"],
  Comando: ["Comando", "Mando"],
  Cabine: ["Cabine", "Cabina"],
  Mesa: ["Mesa", "Mesa"],
  Integracao: ["Integração", "Integración"],
  Pressao: ["Pressão", "Presión"],
  Lamina: ["Lâmina", "Cuchilla"],
  Filtragem: ["Filtragem", "Filtrado"],
  Aplicacao: ["Aplicação", "Aplicación"],
  Metragem: ["Metragem", "Metraje"],
  Giro: ["Giro", "Giro"],
  Sonda: ["Sonda", "Sonda"],
  Tecnologia: ["Tecnologia", "Tecnología"],
  "Alcance horizontal": ["Alcance horizontal", "Alcance horizontal"],
  Altura: ["Altura", "Altura"],
  "Quantidade de celulas de carga": [
    "Quantidade de células de carga",
    "Cantidad de celdas de carga",
  ],
  "Alta capacidade": ["Alta capacidade", "Alta capacidad"],
  Cultura: ["Cultura", "Cultivo"],
  Projeto: ["Projeto", "Proyecto"],
  "Industria de bebidas": ["Indústria de bebidas", "Industria de bebidas"],
});

/** Valores textuais de spec. Numeros e unidades passam direto. */
const VALORES = dicionario({
  "Aco ASTM A572 Gr.50": ["Aço ASTM A572 Gr.50", "Acero ASTM A572 Gr.50"],
  "Aco inox nos pontos de contato": [
    "Aço inox nos pontos de contato",
    "Acero inoxidable en los puntos de contacto",
  ],
  "Aco temperado": ["Aço temperado", "Acero templado"],
  "Ar ou agua": ["Ar ou água", "Aire o agua"],
  "Ate 3 microns": ["Até 3 mícrons", "Hasta 3 micrones"],
  "Automatico / Manual": ["Automático / Manual", "Automático / Manual"],
  Configuravel: ["Configurável", "Configurable"],
  "Conforme projeto": ["Conforme projeto", "Según proyecto"],
  "Eletrica trifasica": ["Elétrica trifásica", "Eléctrica trifásica"],
  "Fechada, climatizada": ["Fechada, climatizada", "Cerrada, climatizada"],
  "Graos a granel": ["Grãos a granel", "Granos a granel"],
  Hidraulico: ["Hidráulico", "Hidráulico"],
  "Movel / Portatil": ["Móvel / Portátil", "Móvil / Portátil"],
  "PLC com IHM": ["PLC com IHM", "PLC con HMI"],
  Pneumatico: ["Pneumático", "Neumático"],
  "Rapida, sem fundacao especial": [
    "Rápida, sem fundação especial",
    "Rápida, sin fundación especial",
  ],
  "Sob medida": ["Sob medida", "A medida"],
  "Tombadores PILI": ["Tombadores PILI", "Volcadores PILI"],
  "Transbordo intermodal": ["Transbordo intermodal", "Trasbordo intermodal"],
  Transportavel: ["Transportável", "Transportable"],
  "60 a 200 t (configuravel)": [
    "60 a 200 t (configurável)",
    "60 a 200 t (configurable)",
  ],
  "35° ou 40°": ["35° ou 40°", "35° o 40°"],
  "Interno ou externo": ["Interno ou externo", "Interno o externo"],
  "Trava rodas": ["Trava rodas", "Traba de ruedas"],
  "Trava rodas e trava chassi": [
    "Trava rodas e trava chassi",
    "Traba de ruedas y de chasis",
  ],
  "220 V ou 380 V": ["220 V ou 380 V", "220 V o 380 V"],
  "Caminhoes, toco e truck": [
    "Caminhões, toco e truck",
    "Camiones de eje simple y tándem",
  ],
  "180° ou 270°": ["180° ou 270°", "180° o 270°"],
  'Ø 3" ou 4"': ['Ø 3" ou 4"', 'Ø 3" o 4"'],
  'Vacuo "0" na face bocal': ['Vácuo "0" na face bocal', 'Vacío "0" en la boca'],
  "a partir 10m": ["A partir de 10 m", "Desde 10 m"],
  Avaliar: ["Sob consulta", "A consultar"],
  "4 Cilindros": ["4 cilindros", "4 cilindros"],
  Batata: ["Batata", "Papa"],
  Personalizado: ["Personalizado", "Personalizado"],
  "Coco, laranjas e macas": ["Coco, laranjas e maçãs", "Coco, naranjas y manzanas"],
  "MAPA / CONAB": ["MAPA / CONAB", "MAPA / CONAB"],
  "1 a 3 kg": ["1 a 3 kg", "1 a 3 kg"],
});

const APLICACOES = dicionario({
  porto: ["Portos", "Puertos"],
  cooperativa: ["Cooperativas", "Cooperativas"],
  industria: ["Indústria alimentícia", "Industria alimentaria"],
  fertilizante: ["Fertilizantes", "Fertilizantes"],
  cimento: ["Cimento", "Cemento"],
});

const indice = (locale: LocaleCatalogo) => (locale === "es" ? 1 : 0);

export function traduzirChave(key: string, locale: LocaleCatalogo): string {
  return CHAVES.get(normalizar(key))?.[indice(locale)] ?? key;
}

export function traduzirValor(value: string, locale: LocaleCatalogo): string {
  const traduzido = VALORES.get(normalizar(value))?.[indice(locale)];
  if (traduzido) return traduzido;
  // "Ate 2,5 m", "Até 6.000 mm": so o "até" muda; o numero passa direto.
  const ate = /^at[eé]\s+/i;
  if (ate.test(value)) {
    return value.replace(ate, locale === "es" ? "Hasta " : "Até ");
  }
  return value;
}

export function traduzirAplicacao(
  slug: string,
  locale: LocaleCatalogo,
): string {
  return APLICACOES.get(normalizar(slug))?.[indice(locale)] ?? slug;
}
