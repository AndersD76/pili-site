import { describe, it, expect } from "vitest";
import {
  leadRequestSchema,
  catalogFormSchema,
  calculatorGateSchema,
  jobApplicationFormSchema,
  LEAD_SOURCES,
} from "./lead";

/**
 * Estes testes existem por causa de dois defeitos reais encontrados em
 * auditoria: os formulários de catálogo e calculadora enviavam `phone: "N/A"`
 * (3 caracteres, reprovado por `min(8)`) e "Trabalhe conosco" enviava um
 * `source` que não existia no enum. Ambos respondiam HTTP 400 em produção e
 * nenhum teste acusava.
 */

const leadBase = {
  name: "Maria Silva",
  email: "maria@cooperativa.com.br",
  company: "Cooperativa Central",
  country: "BR",
  consent: true as const,
};

describe("leadRequestSchema", () => {
  it("aceita o payload do formulário completo", () => {
    const r = leadRequestSchema.safeParse({
      ...leadBase,
      phone: "54999990000",
      source: "FORMULARIO",
    });
    expect(r.success).toBe(true);
  });

  it("aceita payload sem telefone (gates de catálogo e calculadora)", () => {
    const r = leadRequestSchema.safeParse({ ...leadBase, source: "CATALOGO" });
    expect(r.success).toBe(true);
  });

  it("rejeita telefone curto em vez de aceitar um marcador como N/A", () => {
    const r = leadRequestSchema.safeParse({ ...leadBase, phone: "N/A" });
    expect(r.success).toBe(false);
  });

  it("aceita TRABALHE_CONOSCO como origem", () => {
    const r = leadRequestSchema.safeParse({
      ...leadBase,
      phone: "54999990000",
      source: "TRABALHE_CONOSCO",
    });
    expect(r.success).toBe(true);
  });

  it("rejeita origem fora do enum", () => {
    const r = leadRequestSchema.safeParse({ ...leadBase, source: "INVENTADA" });
    expect(r.success).toBe(false);
  });

  it("usa FORMULARIO como origem padrão", () => {
    const r = leadRequestSchema.parse(leadBase);
    expect(r.source).toBe("FORMULARIO");
  });

  it("exige consentimento explícito", () => {
    const r = leadRequestSchema.safeParse({ ...leadBase, consent: false });
    expect(r.success).toBe(false);
  });

  it("rejeita país fora do formato ISO alpha-2", () => {
    expect(leadRequestSchema.safeParse({ ...leadBase, country: "BRA" }).success).toBe(false);
    expect(leadRequestSchema.safeParse({ ...leadBase, country: "ZZ" }).success).toBe(true);
  });

  it("aceita utm como mapa de strings e rejeita escalar", () => {
    expect(
      leadRequestSchema.safeParse({ ...leadBase, utm: { source: "google" } }).success,
    ).toBe(true);
    expect(leadRequestSchema.safeParse({ ...leadBase, utm: "google" }).success).toBe(false);
  });
});

describe("schemas por formulário", () => {
  // Os 26 leads do catálogo até 03/12/2026 chegaram sem telefone e sem
  // documento: no Brasil o gate pede os dois.
  const catalogoBR = {
    ...leadBase,
    phone: "(54) 99999-0000",
    cnpj: "529.982.247-25",
  };

  it("catálogo no Brasil aceita WhatsApp e CPF/CNPJ válidos", () => {
    expect(catalogFormSchema.safeParse(catalogoBR).success).toBe(true);
  });

  it("catálogo no Brasil recusa sem WhatsApp, com DDD inexistente ou sem documento", () => {
    const campos = (dados: object) => {
      const r = catalogFormSchema.safeParse(dados);
      return r.success ? [] : r.error.issues.map((i) => i.path[0]);
    };
    expect(campos({ ...catalogoBR, phone: "" })).toContain("phone");
    expect(campos({ ...catalogoBR, phone: "(23) 99999-0000" })).toContain("phone");
    expect(campos({ ...catalogoBR, cnpj: undefined })).toEqual(["cnpj"]);
    expect(campos({ ...catalogoBR, cnpj: "111.111.111-11" })).toEqual(["cnpj"]);
  });

  it("catálogo fora do Brasil aceita telefone estrangeiro sem documento", () => {
    const boliviano = { ...leadBase, country: "BO", phone: "+591 71234567" };
    expect(catalogFormSchema.safeParse(boliviano).success).toBe(true);
    expect(
      catalogFormSchema.safeParse({ ...boliviano, phone: "1234" }).success,
    ).toBe(false);
  });

  it("sem o aceite, a mensagem é em português", () => {
    const r = catalogFormSchema.safeParse({ ...catalogoBR, consent: false });
    expect(r.error?.issues[0]?.message).toBe("Aceite a política de privacidade");
  });

  it("catálogo no site em espanhol exige escolher o país", () => {
    const r = catalogFormSchema.safeParse({ ...catalogoBR, country: "" });
    expect(r.success).toBe(false);
  });

  it("e-mail com provedor digitado errado sugere a correção", () => {
    const r = catalogFormSchema.safeParse({
      ...catalogoBR,
      email: "maria@gmial.com",
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain("maria@gmail.com");
  });

  it("gate da calculadora exige e-mail e consentimento", () => {
    expect(
      calculatorGateSchema.safeParse({ email: "a@b.com", consent: true }).success,
    ).toBe(true);
    expect(
      calculatorGateSchema.safeParse({ email: "a@b.com", consent: false }).success,
    ).toBe(false);
    expect(
      calculatorGateSchema.safeParse({ email: "invalido", consent: true }).success,
    ).toBe(false);
  });

  it("candidatura exige telefone e área", () => {
    const base = {
      name: "João Souza",
      email: "joao@exemplo.com",
      phone: "5499999000",
      consent: true as const,
    };
    expect(jobApplicationFormSchema.safeParse({ ...base, area: "Engenharia" }).success).toBe(true);
    expect(jobApplicationFormSchema.safeParse({ ...base, area: "" }).success).toBe(false);
    expect(
      jobApplicationFormSchema.safeParse({ ...base, phone: "123", area: "Engenharia" }).success,
    ).toBe(false);
  });
});

describe("LEAD_SOURCES", () => {
  it("não tem valores duplicados", () => {
    expect(new Set(LEAD_SOURCES).size).toBe(LEAD_SOURCES.length);
  });
});

/**
 * Regras de 04/11/2026, depois de um lead de criança pedindo Robux: telefone
 * com DDD inexistente e um telefone no campo de empresa. Os casos que NÃO
 * podem ser recusados importam tanto quanto os que devem: cada falso positivo
 * é um cliente que viu "erro" e desistiu.
 */
describe("leadRequestSchema — telefone, empresa e documento", () => {
  const completo = { ...leadBase, source: "FORMULARIO" as const };

  it("recusa o lead do Robux", () => {
    const r = leadRequestSchema.safeParse({
      ...completo,
      phone: "(23) 19850-7853",
      company: "34998963866",
      pageUrl: "https://www.pili.ind.br/pt-BR/orcamento",
    });
    expect(r.success).toBe(false);
    const campos = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(campos).toContain("phone");
    expect(campos).toContain("company");
  });

  it("aceita telefone brasileiro real, com e sem mascara", () => {
    for (const phone of ["(54) 99141-2971", "(54) 3522-2828", "+55 54 99141-2971"]) {
      expect(leadRequestSchema.safeParse({ ...completo, phone }).success).toBe(true);
    }
  });

  it("aceita telefone de outro pais com DDI", () => {
    const r = leadRequestSchema.safeParse({ ...completo, phone: "+59175016944" });
    expect(r.success).toBe(true);
  });

  // O formulario manda pais "BR" ate no site em espanhol; o numero de la nao
  // pode ser cobrado no formato brasileiro.
  it("aceita qualquer formato vindo do site em espanhol", () => {
    const r = leadRequestSchema.safeParse({
      ...completo,
      phone: "0981 123 456",
      pageUrl: "https://www.pili.ind.br/es/orcamento",
    });
    expect(r.success).toBe(true);
  });

  it("aceita CPF e CNPJ validos, e documento em branco", () => {
    for (const cnpj of ["05.620.512/0001-74", "529.982.247-25", "", undefined]) {
      expect(leadRequestSchema.safeParse({ ...completo, cnpj }).success).toBe(true);
    }
  });

  it("recusa documento que nao fecha como CPF nem CNPJ", () => {
    const r = leadRequestSchema.safeParse({ ...completo, cnpj: "34998963866" });
    expect(r.success).toBe(false);
  });

  it("empresa com nome em espanhol passa", () => {
    const r = leadRequestSchema.safeParse({ ...completo, company: "Agrícola San José S.A." });
    expect(r.success).toBe(true);
  });
});

/**
 * Regras de 06/11/2026: um lead com telefone e CPF válidos, empresa
 * "Automotivo" e mensagem "Amor" passou por tudo. O formulário completo passa
 * a pedir a necessidade em uma frase e a cidade (e o estado, em português).
 */
describe("leadRequestSchema — formulário completo", () => {
  const qualificado = {
    ...leadBase,
    source: "FORMULARIO" as const,
    formulario: "completo" as const,
    pageUrl: "https://www.pili.ind.br/pt-BR/orcamento",
    message: "Preciso de um tombador para bitrem, descarga de soja",
    city: "Erechim",
    state: "RS",
  };

  function camposRecusados(dados: Record<string, unknown>) {
    const r = leadRequestSchema.safeParse(dados);
    return r.success ? [] : r.error.issues.map((i) => i.path[0]);
  }

  it("aceita um pedido de orçamento de verdade", () => {
    expect(camposRecusados(qualificado)).toEqual([]);
  });

  it("recusa o lead da mensagem \"Amor\"", () => {
    const campos = camposRecusados({
      ...qualificado,
      message: "Amor",
      city: undefined,
      state: undefined,
    });
    expect(campos).toEqual(expect.arrayContaining(["message", "city", "state"]));
  });

  it("recusa mensagem comprida sem palavras", () => {
    expect(camposRecusados({ ...qualificado, message: "aaaaaaaaaaaaaaaaaaaaaaaaa" })).toContain(
      "message",
    );
  });

  it("recusa estado fora da lista", () => {
    expect(camposRecusados({ ...qualificado, state: "XX" })).toContain("state");
  });

  // Lead do Paraguai: sem UF, só a cidade.
  it("no site em espanhol não cobra estado", () => {
    expect(
      camposRecusados({
        ...qualificado,
        pageUrl: "https://www.pili.ind.br/es/orcamento",
        state: undefined,
        city: "Ciudad del Este",
      }),
    ).toEqual([]);
  });

  // O formulário compacto da home não tem mensagem nem cidade.
  it("formulário compacto continua só com os campos básicos", () => {
    expect(
      camposRecusados({
        ...leadBase,
        source: "FORMULARIO",
        formulario: "compacto",
        pageUrl: "https://www.pili.ind.br/pt-BR",
      }),
    ).toEqual([]);
  });
});

