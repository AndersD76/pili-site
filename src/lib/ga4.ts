import "server-only";
import { createSign } from "node:crypto";

/**
 * Números do Google Analytics 4 para a página de analytics do painel.
 *
 * Fala direto com a Google Analytics Data API (REST) usando uma conta de
 * serviço com acesso de leitor à propriedade. O token sai de um JWT assinado
 * com `node:crypto`: a biblioteca oficial traria gRPC e dezenas de pacotes só
 * para três chamadas HTTP.
 *
 * Configuração, no ambiente do servidor:
 * - `GA4_PROPERTY_ID`: o número da propriedade (não o `G-…` da tag);
 * - `GA4_SERVICE_ACCOUNT_JSON`: o conteúdo inteiro do arquivo JSON da chave
 *   da conta de serviço.
 *
 * O GA4 só mede quem aceitou os cookies de análise no aviso do site, então os
 * números são menores que o tráfego real. Os leads saem do banco, que conta
 * todos.
 */

export const PERIODOS = [7, 28, 90] as const;
export type Periodo = (typeof PERIODOS)[number];

export function periodoDe(valor: string | undefined): Periodo {
  const n = Number(valor);
  return (PERIODOS as readonly number[]).includes(n) ? (n as Periodo) : 28;
}

/** Eventos do site que interessam no painel, na ordem do funil. */
export const EVENTOS_DO_SITE = [
  "catalogo_folhear",
  "catalogo_confirmacao",
  "calculadora_calcular",
  "whatsapp_click",
  "generate_lead",
] as const;

export interface Comparacao {
  atual: number;
  anterior: number;
}

export interface LinhaRanking {
  nome: string;
  valor: number;
}

export interface Dia {
  /** `aaaa-mm-dd` */
  data: string;
  usuarios: number;
  sessoes: number;
  visualizacoes: number;
}

export interface DadosAnalytics {
  periodo: Periodo;
  totais: {
    usuarios: Comparacao;
    novosUsuarios: Comparacao;
    sessoes: Comparacao;
    visualizacoes: Comparacao;
    engajamento: Comparacao;
    duracaoMedia: Comparacao;
  };
  dias: Dia[];
  paginas: LinhaRanking[];
  canais: LinhaRanking[];
  origens: LinhaRanking[];
  cidades: LinhaRanking[];
  paises: LinhaRanking[];
  dispositivos: LinhaRanking[];
  eventos: Record<(typeof EVENTOS_DO_SITE)[number], Comparacao>;
  geradoEm: Date;
}

export type ResultadoAnalytics =
  | { estado: "sem-configuracao" }
  | { estado: "erro"; mensagem: string; dica: string | null }
  | { estado: "ok"; dados: DadosAnalytics };

/* ------------------------------------------------------------ períodos */

/**
 * Intervalos em dias completos: o atual termina ontem, porque o dia de hoje
 * ainda está pela metade e puxaria a comparação para baixo. O tempo real
 * cobre o agora.
 */
export function intervalos(periodo: Periodo) {
  return {
    atual: { startDate: `${periodo}daysAgo`, endDate: "yesterday", name: "atual" },
    anterior: {
      startDate: `${periodo * 2}daysAgo`,
      endDate: `${periodo + 1}daysAgo`,
      name: "anterior",
    },
  };
}

/** `20261207` → `2026-12-07` */
export function dataDoGa(valor: string): string {
  return `${valor.slice(0, 4)}-${valor.slice(4, 6)}-${valor.slice(6, 8)}`;
}

/* ------------------------------------------------------------ credencial */

interface Credencial {
  propriedade: string;
  email: string;
  chave: string;
}

export function lerCredencial(
  env: Record<string, string | undefined> = process.env,
): Credencial | null {
  const propriedade = env.GA4_PROPERTY_ID?.trim().replace(/^properties\//, "");
  const json = env.GA4_SERVICE_ACCOUNT_JSON?.trim();
  if (!propriedade || !json) return null;
  try {
    const conta = JSON.parse(json) as { client_email?: string; private_key?: string };
    if (!conta.client_email || !conta.private_key) return null;
    // Colada como variável de uma linha, a chave chega com "\n" literal.
    return {
      propriedade,
      email: conta.client_email,
      chave: conta.private_key.replace(/\\n/g, "\n"),
    };
  } catch {
    return null;
  }
}

const base64url = (dados: string | Buffer) =>
  Buffer.from(dados).toString("base64url");

let tokenGuardado: { valor: string; expira: number; email: string } | null = null;

async function token(cred: Credencial): Promise<string> {
  const agora = Math.floor(Date.now() / 1000);
  if (tokenGuardado && tokenGuardado.email === cred.email && tokenGuardado.expira - 60 > agora) {
    return tokenGuardado.valor;
  }

  const cabecalho = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const corpo = base64url(
    JSON.stringify({
      iss: cred.email,
      scope: "https://www.googleapis.com/auth/analytics.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: agora,
      exp: agora + 3600,
    }),
  );
  const assinatura = createSign("RSA-SHA256")
    .update(`${cabecalho}.${corpo}`)
    .sign(cred.chave)
    .toString("base64url");

  const resposta = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${cabecalho}.${corpo}.${assinatura}`,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await resposta.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!resposta.ok || !json.access_token) {
    throw new ErroGa(
      `Login da conta de serviço recusado: ${json.error_description ?? json.error ?? resposta.status}`,
      "Confira se GA4_SERVICE_ACCOUNT_JSON tem o arquivo de chave inteiro e se a chave não foi apagada no Google Cloud.",
    );
  }
  tokenGuardado = {
    valor: json.access_token,
    expira: agora + (json.expires_in ?? 3600),
    email: cred.email,
  };
  return json.access_token;
}

/* ------------------------------------------------------------ chamadas */

class ErroGa extends Error {
  constructor(
    mensagem: string,
    readonly dica: string | null,
  ) {
    super(mensagem);
  }
}

interface Relatorio {
  dimensionHeaders?: { name: string }[];
  metricHeaders?: { name: string }[];
  rows?: {
    dimensionValues?: { value: string }[];
    metricValues?: { value: string }[];
  }[];
}

/** Explica os erros que aparecem na configuração. */
function dicaPara(status: string | undefined, mensagem: string): string | null {
  if (status === "PERMISSION_DENIED" && /has not been used|is disabled|SERVICE_DISABLED/i.test(mensagem)) {
    return "Ative a Google Analytics Data API no projeto do Google Cloud da conta de serviço.";
  }
  if (status === "PERMISSION_DENIED") {
    return "No Google Analytics, em Administrador > Gerenciamento de acesso da propriedade, adicione o e-mail da conta de serviço como Leitor.";
  }
  if (status === "NOT_FOUND" || status === "INVALID_ARGUMENT") {
    return "Confira GA4_PROPERTY_ID: é o número da propriedade (Administrador > Detalhes da propriedade), não o código G-… da tag.";
  }
  return null;
}

async function chamar<T>(cred: Credencial, metodo: string, corpo: unknown): Promise<T> {
  const resposta = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${cred.propriedade}:${metodo}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await token(cred)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    },
  );
  const json = (await resposta.json()) as T & {
    error?: { message?: string; status?: string };
  };
  if (!resposta.ok) {
    const mensagem = json.error?.message ?? `HTTP ${resposta.status}`;
    throw new ErroGa(mensagem, dicaPara(json.error?.status, mensagem));
  }
  return json;
}

/* ------------------------------------------------------------ leitura */

const numero = (v: string | undefined) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Linhas de um relatório com uma dimensão e uma métrica, já ordenadas. */
export function ranking(relatorio: Relatorio, rotulo?: (v: string) => string): LinhaRanking[] {
  return (relatorio.rows ?? []).map((r) => {
    const bruto = r.dimensionValues?.[0]?.value ?? "";
    return {
      nome: rotulo ? rotulo(bruto) : bruto,
      valor: numero(r.metricValues?.[0]?.value),
    };
  });
}

/**
 * Métricas de um relatório com dois intervalos. O GA acrescenta a dimensão
 * `dateRange` sozinho; a posição dela é lida do cabeçalho, não presumida.
 */
export function porIntervalo(
  relatorio: Relatorio,
  metrica: string,
  chave?: string,
): Comparacao {
  const iMetrica = (relatorio.metricHeaders ?? []).findIndex((m) => m.name === metrica);
  const dims = relatorio.dimensionHeaders ?? [];
  const iIntervalo = dims.findIndex((d) => d.name === "dateRange");
  const iChave = dims.findIndex((d) => d.name !== "dateRange");
  const resultado: Comparacao = { atual: 0, anterior: 0 };
  for (const linha of relatorio.rows ?? []) {
    const valores = linha.dimensionValues ?? [];
    if (chave !== undefined && valores[iChave]?.value !== chave) continue;
    const intervalo = valores[iIntervalo]?.value;
    const valor = numero(linha.metricValues?.[iMetrica]?.value);
    if (intervalo === "atual") resultado.atual += valor;
    if (intervalo === "anterior") resultado.anterior += valor;
  }
  return resultado;
}

const ROTULO_DISPOSITIVO: Record<string, string> = {
  desktop: "Computador",
  mobile: "Celular",
  tablet: "Tablet",
  "smart tv": "TV",
};

const ROTULO_CANAL: Record<string, string> = {
  "Organic Search": "Busca orgânica",
  Direct: "Direto",
  Referral: "Outros sites",
  "Organic Social": "Redes sociais",
  "Paid Search": "Busca paga",
  "Paid Social": "Redes sociais pagas",
  Email: "E-mail",
  Unassigned: "Não identificado",
  "Organic Video": "Vídeo",
  Display: "Display",
  "Cross-network": "Campanhas Google",
  "Paid Other": "Outros pagos",
};

const naoDefinido = (v: string) => (v === "(not set)" || v === "" ? "Não identificado" : v);

const regioes = new Intl.DisplayNames(["pt-BR"], { type: "region" });

/** O GA devolve o nome do país em inglês; pelo código ISO sai em português. */
export function nomeDoPais(codigo: string): string {
  if (!/^[A-Z]{2}$/.test(codigo)) return naoDefinido(codigo);
  try {
    return regioes.of(codigo) ?? codigo;
  } catch {
    return codigo;
  }
}

async function buscar(cred: Credencial, periodo: Periodo): Promise<DadosAnalytics> {
  const { atual, anterior } = intervalos(periodo);
  const dois = [atual, anterior];
  const um = [atual];
  const top = (dimensao: string, metrica: string, limite: number) => ({
    dateRanges: um,
    dimensions: [{ name: dimensao }],
    metrics: [{ name: metrica }],
    orderBys: [{ metric: { metricName: metrica }, desc: true }],
    limit: limite,
  });

  const [a, b] = await Promise.all([
    chamar<{ reports: Relatorio[] }>(cred, "batchRunReports", {
      requests: [
        {
          dateRanges: dois,
          metrics: [
            { name: "activeUsers" },
            { name: "newUsers" },
            { name: "sessions" },
            { name: "screenPageViews" },
            { name: "engagementRate" },
            { name: "averageSessionDuration" },
          ],
        },
        {
          dateRanges: um,
          dimensions: [{ name: "date" }],
          metrics: [{ name: "activeUsers" }, { name: "sessions" }, { name: "screenPageViews" }],
          orderBys: [{ dimension: { dimensionName: "date" } }],
          limit: 400,
        },
        top("pagePath", "screenPageViews", 10),
        top("sessionDefaultChannelGroup", "sessions", 8),
        top("sessionSourceMedium", "sessions", 8),
      ],
    }),
    chamar<{ reports: Relatorio[] }>(cred, "batchRunReports", {
      requests: [
        top("city", "activeUsers", 8),
        top("countryId", "activeUsers", 6),
        top("deviceCategory", "activeUsers", 4),
        {
          dateRanges: dois,
          dimensions: [{ name: "eventName" }],
          metrics: [{ name: "eventCount" }],
          dimensionFilter: {
            filter: {
              fieldName: "eventName",
              inListFilter: { values: [...EVENTOS_DO_SITE] },
            },
          },
        },
      ],
    }),
  ]);

  const [totais, diario, paginas, canais, origens] = a.reports;
  const [cidades, paises, dispositivos, eventos] = b.reports;
  const vazio: Relatorio = {};

  const dias: Dia[] = ((diario ?? vazio).rows ?? []).map((r) => ({
    data: dataDoGa(r.dimensionValues?.[0]?.value ?? ""),
    usuarios: numero(r.metricValues?.[0]?.value),
    sessoes: numero(r.metricValues?.[1]?.value),
    visualizacoes: numero(r.metricValues?.[2]?.value),
  }));

  const t = totais ?? vazio;
  const e = eventos ?? vazio;
  return {
    periodo,
    totais: {
      usuarios: porIntervalo(t, "activeUsers"),
      novosUsuarios: porIntervalo(t, "newUsers"),
      sessoes: porIntervalo(t, "sessions"),
      visualizacoes: porIntervalo(t, "screenPageViews"),
      engajamento: porIntervalo(t, "engagementRate"),
      duracaoMedia: porIntervalo(t, "averageSessionDuration"),
    },
    dias: completarDias(dias, periodo),
    paginas: ranking(paginas ?? vazio),
    canais: ranking(canais ?? vazio, (v) => ROTULO_CANAL[v] ?? naoDefinido(v)),
    origens: ranking(origens ?? vazio, naoDefinido),
    cidades: ranking(cidades ?? vazio, naoDefinido),
    paises: ranking(paises ?? vazio, nomeDoPais),
    dispositivos: ranking(dispositivos ?? vazio, (v) => ROTULO_DISPOSITIVO[v] ?? v),
    eventos: Object.fromEntries(
      EVENTOS_DO_SITE.map((nome) => [nome, porIntervalo(e, "eventCount", nome)]),
    ) as DadosAnalytics["eventos"],
    geradoEm: new Date(),
  };
}

/**
 * O GA não devolve linha para dia sem visita. Sem completar, o gráfico ligaria
 * direto o dia anterior ao seguinte e o buraco sumiria.
 */
export function completarDias(dias: Dia[], periodo: Periodo, hoje: Date = new Date()): Dia[] {
  const porData = new Map(dias.map((d) => [d.data, d]));
  const formato = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const resultado: Dia[] = [];
  for (let i = periodo; i >= 1; i--) {
    const data = formato.format(new Date(hoje.getTime() - i * 86_400_000));
    resultado.push(porData.get(data) ?? { data, usuarios: 0, sessoes: 0, visualizacoes: 0 });
  }
  return resultado;
}

/* ------------------------------------------------------------ cache */

/**
 * Dez minutos por período: o painel é aberto várias vezes ao dia, e a cota
 * da Data API é por propriedade. Guardar a promessa divide a mesma busca
 * entre pedidos simultâneos.
 */
const DEZ_MINUTOS = 10 * 60 * 1000;
const guardados = new Map<Periodo, { expira: number; dados: Promise<DadosAnalytics> }>();

export async function getAnalytics(periodo: Periodo): Promise<ResultadoAnalytics> {
  const cred = lerCredencial();
  if (!cred) return { estado: "sem-configuracao" };

  let guardado = guardados.get(periodo);
  if (!guardado || guardado.expira < Date.now()) {
    guardado = { expira: Date.now() + DEZ_MINUTOS, dados: buscar(cred, periodo) };
    guardados.set(periodo, guardado);
    // Falha não fica guardada: o próximo pedido tenta de novo.
    guardado.dados.catch(() => {
      if (guardados.get(periodo) === guardado) guardados.delete(periodo);
    });
  }

  try {
    return { estado: "ok", dados: await guardado.dados };
  } catch (err) {
    if (err instanceof ErroGa) return { estado: "erro", mensagem: err.message, dica: err.dica };
    return {
      estado: "erro",
      mensagem: err instanceof Error ? err.message : "Falha ao consultar o Google Analytics.",
      dica: null,
    };
  }
}

/** Usuários ativos nos últimos 30 minutos; `null` se não der para saber. */
export async function getTempoReal(): Promise<number | null> {
  const cred = lerCredencial();
  if (!cred) return null;
  try {
    const r = await chamar<Relatorio>(cred, "runRealtimeReport", {
      metrics: [{ name: "activeUsers" }],
    });
    return numero(r.rows?.[0]?.metricValues?.[0]?.value);
  } catch {
    return null;
  }
}
