import { describe, expect, it } from "vitest";
import {
  avisoSchema,
  dataDoPortal,
  documentoAceito,
  enderecoInstalado,
  motivoPendencia,
  nomeDoEquipamento,
  opdSchema,
  tituloDoDocumento,
  type OpdPortal,
} from "./contrato";

/** OPD completa, no formato que o Portal devolve. */
function opd(parcial: Partial<OpdPortal> = {}): OpdPortal {
  return opdSchema.parse({
    numero_opd: "2302026",
    tipo_produto: "TOMBADOR",
    finalizada: true,
    finalizada_em: "2026-11-20T14:03:00.000Z",
    modelo: null,
    cliente: {
      crm_id: 12,
      razao_social: "Cerealista Exemplo Ltda",
      nome_fantasia: "Cerealista Exemplo",
      cpf_cnpj: "11222333000181",
      email: "compras@exemplo.com.br",
      telefone: "54999990000",
    },
    equipamento: {
      codigo: "EQ-000123",
      numero_serie: null,
      tipo: "TOMBADOR",
      modelo: "Tombador 30 m",
      local_instalacao: "Unidade Norte",
      municipio: "Passo Fundo",
      estado: "rs",
      situacao: "CADASTRADO",
      instalado_em: null,
      garantia_ate: null,
    },
    documentos: [],
    ...parcial,
  });
}

describe("avisoSchema", () => {
  it("aceita o aviso do Portal", () => {
    const r = avisoSchema.safeParse({
      evento: "OPD_FINALIZADA",
      numero_opd: " 2302026 ",
    });
    expect(r.success && r.data.numero_opd).toBe("2302026");
  });

  it("recusa número que não é só dígitos", () => {
    expect(
      avisoSchema.safeParse({ evento: "OPD_FINALIZADA", numero_opd: "1; drop" })
        .success,
    ).toBe(false);
  });

  it("recusa evento desconhecido", () => {
    expect(
      avisoSchema.safeParse({ evento: "OUTRO", numero_opd: "1" }).success,
    ).toBe(false);
  });
});

describe("opdSchema", () => {
  it("troca texto vazio por nulo", () => {
    const o = opd({ modelo: "   " });
    expect(o.modelo).toBeNull();
  });
});

describe("motivoPendencia", () => {
  it("libera a OPD completa", () => {
    expect(motivoPendencia(opd())).toBeNull();
  });

  it("segura a OPD não finalizada", () => {
    expect(motivoPendencia(opd({ finalizada: false }))).toMatch(/não foi finalizada/);
  });

  it("libera a não finalizada quando o equipamento já foi instalado", () => {
    const base = opd({ finalizada: false });
    const instalado = {
      ...base,
      equipamento: { ...base.equipamento!, situacao: "INSTALADO" },
    };
    expect(motivoPendencia(instalado)).toBeNull();
  });

  it("aponta equipamento ausente", () => {
    expect(motivoPendencia(opd({ equipamento: null }))).toMatch(/módulo de Serviços/);
  });

  it("aponta cliente ausente", () => {
    expect(motivoPendencia(opd({ cliente: null }))).toMatch(/cliente do CRM/);
  });

  it("aponta cliente sem e-mail nem documento", () => {
    const base = opd();
    const semContato = {
      ...base,
      cliente: { ...base.cliente!, email: null, cpf_cnpj: "--" },
    };
    expect(motivoPendencia(semContato)).toMatch(/e-mail nem CPF\/CNPJ/);
  });

  it("aceita cliente só com CNPJ (a conta pode já existir no site)", () => {
    const base = opd();
    const soCnpj = { ...base, cliente: { ...base.cliente!, email: null } };
    expect(motivoPendencia(soCnpj)).toBeNull();
  });
});

describe("nomeDoEquipamento", () => {
  it("prefere o modelo da preparação", () => {
    expect(nomeDoEquipamento(opd({ modelo: "Tombador 26 m 60 t" }))).toBe(
      "Tombador 26 m 60 t",
    );
  });

  it("cai no modelo do equipamento", () => {
    expect(nomeDoEquipamento(opd())).toBe("Tombador 30 m");
  });

  it("cai no tipo do produto, sem gritar", () => {
    const base = opd();
    const semModelo = {
      ...base,
      equipamento: { ...base.equipamento!, modelo: null },
    };
    expect(nomeDoEquipamento(semModelo)).toBe("Tombador");
  });
});

describe("enderecoInstalado", () => {
  it("junta local e cidade/UF", () => {
    expect(enderecoInstalado(opd().equipamento!)).toBe(
      "Unidade Norte — Passo Fundo/RS",
    );
  });

  it("devolve nulo sem nada", () => {
    const eq = {
      ...opd().equipamento!,
      local_instalacao: null,
      municipio: null,
      estado: null,
    };
    expect(enderecoInstalado(eq)).toBeNull();
  });
});

describe("dataDoPortal", () => {
  it("mantém o dia em Brasília", () => {
    const d = dataDoPortal("2026-03-01");
    expect(d?.toISOString()).toBe("2026-03-01T15:00:00.000Z");
  });

  it("aceita nulo e data inválida", () => {
    expect(dataDoPortal(null)).toBeNull();
    expect(dataDoPortal("2026-13-45")).toBeNull();
  });
});

describe("documentos", () => {
  const doc = {
    arquivo_id: 9,
    categoria: "CIVIL" as const,
    filename: "Base civil rev2.pdf",
    mime_type: "application/pdf",
    tamanho: 1024,
  };

  it("aceita PDF e imagem", () => {
    expect(documentoAceito(doc)).toBe(true);
    expect(documentoAceito({ ...doc, mime_type: "image/jpeg" })).toBe(true);
  });

  it("recusa DWG e arquivo grande", () => {
    expect(documentoAceito({ ...doc, mime_type: "application/acad" })).toBe(false);
    expect(documentoAceito({ ...doc, tamanho: 50 * 1024 * 1024 })).toBe(false);
  });

  it("tira a extensão do título", () => {
    expect(tituloDoDocumento("Base civil rev2.pdf")).toBe("Base civil rev2");
    expect(tituloDoDocumento("sem-extensao")).toBe("sem-extensao");
  });
});
