import { describe, expect, it, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";

vi.mock("server-only", () => ({}));

const {
  periodoDe,
  intervalos,
  dataDoGa,
  lerCredencial,
  porIntervalo,
  ranking,
  completarDias,
  nomeDoPais,
} = await import("./ga4");

describe("nomeDoPais", () => {
  it("traduz o código ISO para português", () => {
    expect(nomeDoPais("BR")).toBe("Brasil");
    expect(nomeDoPais("PY")).toBe("Paraguai");
  });

  it("trata o que o GA não identificou", () => {
    expect(nomeDoPais("(not set)")).toBe("Não identificado");
    expect(nomeDoPais("")).toBe("Não identificado");
  });
});

describe("periodoDe", () => {
  it("aceita só os períodos do filtro e cai em 28 dias", () => {
    expect(periodoDe("7")).toBe(7);
    expect(periodoDe("90")).toBe(90);
    expect(periodoDe("30")).toBe(28);
    expect(periodoDe(undefined)).toBe(28);
    expect(periodoDe("abc")).toBe(28);
  });
});

describe("intervalos", () => {
  it("compara dias completos com o mesmo número de dias logo antes", () => {
    expect(intervalos(7)).toEqual({
      atual: { startDate: "7daysAgo", endDate: "yesterday", name: "atual" },
      anterior: { startDate: "14daysAgo", endDate: "8daysAgo", name: "anterior" },
    });
  });
});

describe("dataDoGa", () => {
  it("converte o formato do GA", () => {
    expect(dataDoGa("20261207")).toBe("2026-12-07");
  });
});

describe("lerCredencial", () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 1024 });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const json = JSON.stringify({ client_email: "leitor@projeto.iam.gserviceaccount.com", private_key: pem });

  it("lê o arquivo de chave colado na variável", () => {
    const cred = lerCredencial({ GA4_PROPERTY_ID: "534863467", GA4_SERVICE_ACCOUNT_JSON: json });
    expect(cred?.propriedade).toBe("534863467");
    expect(cred?.email).toBe("leitor@projeto.iam.gserviceaccount.com");
    expect(cred?.chave).toContain("BEGIN PRIVATE KEY");
  });

  it("aceita o id com prefixo e a chave com \\n literal", () => {
    const umaLinha = JSON.stringify({
      client_email: "a@b.iam.gserviceaccount.com",
      private_key: pem.replace(/\n/g, "\\n"),
    });
    const cred = lerCredencial({ GA4_PROPERTY_ID: "properties/123", GA4_SERVICE_ACCOUNT_JSON: umaLinha });
    expect(cred?.propriedade).toBe("123");
    expect(cred?.chave.split("\n").length).toBeGreaterThan(3);
  });

  it("sem configuração ou com JSON quebrado devolve null", () => {
    expect(lerCredencial({})).toBeNull();
    expect(lerCredencial({ GA4_PROPERTY_ID: "1" })).toBeNull();
    expect(lerCredencial({ GA4_PROPERTY_ID: "1", GA4_SERVICE_ACCOUNT_JSON: "{quebrado" })).toBeNull();
    expect(lerCredencial({ GA4_PROPERTY_ID: "1", GA4_SERVICE_ACCOUNT_JSON: "{}" })).toBeNull();
  });
});

describe("porIntervalo", () => {
  it("soma por intervalo sem presumir a posição da dimensão dateRange", () => {
    const relatorio = {
      dimensionHeaders: [{ name: "eventName" }, { name: "dateRange" }],
      metricHeaders: [{ name: "eventCount" }],
      rows: [
        { dimensionValues: [{ value: "generate_lead" }, { value: "atual" }], metricValues: [{ value: "12" }] },
        { dimensionValues: [{ value: "generate_lead" }, { value: "anterior" }], metricValues: [{ value: "8" }] },
        { dimensionValues: [{ value: "whatsapp_click" }, { value: "atual" }], metricValues: [{ value: "30" }] },
      ],
    };
    expect(porIntervalo(relatorio, "eventCount", "generate_lead")).toEqual({ atual: 12, anterior: 8 });
    expect(porIntervalo(relatorio, "eventCount", "whatsapp_click")).toEqual({ atual: 30, anterior: 0 });
    expect(porIntervalo(relatorio, "eventCount", "catalogo_folhear")).toEqual({ atual: 0, anterior: 0 });
  });

  it("lê a métrica certa quando há várias", () => {
    const relatorio = {
      dimensionHeaders: [{ name: "dateRange" }],
      metricHeaders: [{ name: "activeUsers" }, { name: "sessions" }],
      rows: [
        { dimensionValues: [{ value: "anterior" }], metricValues: [{ value: "90" }, { value: "120" }] },
        { dimensionValues: [{ value: "atual" }], metricValues: [{ value: "100" }, { value: "150" }] },
      ],
    };
    expect(porIntervalo(relatorio, "sessions")).toEqual({ atual: 150, anterior: 120 });
  });

  it("relatório sem linhas é zero", () => {
    expect(porIntervalo({}, "activeUsers")).toEqual({ atual: 0, anterior: 0 });
  });
});

describe("ranking", () => {
  it("aplica o rótulo e converte o valor", () => {
    const relatorio = {
      rows: [
        { dimensionValues: [{ value: "mobile" }], metricValues: [{ value: "70" }] },
        { dimensionValues: [{ value: "desktop" }], metricValues: [{ value: "30" }] },
      ],
    };
    expect(ranking(relatorio, (v) => v.toUpperCase())).toEqual([
      { nome: "MOBILE", valor: 70 },
      { nome: "DESKTOP", valor: 30 },
    ]);
  });
});

describe("completarDias", () => {
  it("preenche com zero os dias sem visita, do mais antigo a ontem", () => {
    const hoje = new Date("2026-12-09T15:00:00Z");
    const dias = completarDias(
      [{ data: "2026-12-07", usuarios: 5, sessoes: 6, visualizacoes: 9 }],
      7,
      hoje,
    );
    expect(dias).toHaveLength(7);
    expect(dias[0]?.data).toBe("2026-12-02");
    expect(dias[6]?.data).toBe("2026-12-08");
    expect(dias.find((d) => d.data === "2026-12-07")?.usuarios).toBe(5);
    expect(dias.find((d) => d.data === "2026-12-05")?.usuarios).toBe(0);
  });
});
