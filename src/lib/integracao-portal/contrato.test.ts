import { describe, expect, it } from "vitest";
import {
  avisoPortalSchema,
  categoriaDocumento,
  condicaoNr12,
  dataDoPortal,
  enderecoInstalado,
  linkSeguro,
  nivelDoAviso,
  nomeDoEquipamento,
  respostaSnapshotSchema,
  snapshotSchema,
  statusDoChamado,
  tituloDoDocumento,
  type Snapshot,
} from "./contrato";

/** Snapshot completo, no formato que o Portal devolve. */
function snapshotDeExemplo(parcial: Record<string, unknown> = {}): Snapshot {
  return snapshotSchema.parse({
    codigo: "EQ-000123",
    numero_serie: "TB21-0456",
    numero_opd: "1202026",
    produto: {
      tipo: "TOMBADOR",
      tamanho: "21 m",
      modelo: "TB-21",
      descricao: "Tombador 21 m",
    },
    local_instalacao: "Unidade Norte",
    municipio: "Passo Fundo",
    estado: "rs",
    situacao: "INSTALADO",
    instalado_em: "2026-11-10",
    garantia_inicio: "2026-11-10",
    garantia_ate: "2027-11-10",
    entrega_tecnica: {
      ticket_number: "MT-0042",
      aceite_em: "2026-11-12T17:30:00.000Z",
      representante_nome: "Responsável da unidade",
      condicionada: false,
      condicao: null,
    },
    cliente: {
      crm_id: 12,
      razao_social: "Cerealista Exemplo Ltda",
      nome_fantasia: "Cerealista Exemplo",
      cpf_cnpj: "11.222.333/0001-81",
      email: "Compras@Exemplo.com.br",
      telefone: "54999990000",
      municipio: "Passo Fundo",
      estado: "RS",
    },
    documentos: [
      {
        arquivo_id: "a1",
        categoria: "CIVIL",
        titulo: "Base civil",
        filename: "base-civil-rev2.pdf",
        mime_type: "application/pdf",
        tamanho: 1024,
      },
    ],
    manutencoes: [
      {
        ticket_id: 77,
        ticket_number: "AS-0077",
        tipo: "MANUTENCAO",
        tipo_legivel: "Manutenção",
        status: "EM_ANDAMENTO",
        status_legivel: "Em andamento",
        descricao: "Vazamento no cilindro",
        aberto_em: "2026-11-20T10:00:00.000Z",
        agendado_para: "2026-11-25",
        concluido_em: null,
        tecnico: "Técnico PILI",
        servico_realizado: null,
        pecas_substituidas: null,
        chamado_site_id: "ckchamado1",
      },
    ],
    preventiva: {
      periodicidade_meses: 6,
      proximo_vencimento: "2027-05-10",
      ultima_execucao: null,
    },
    avisos: [
      {
        chave: "preventiva-2027-05",
        tipo: "PREVENTIVA",
        nivel: "ATENCAO",
        titulo: "Preventiva vence em maio",
        mensagem: "Agende a preventiva semestral.",
        data: "2026-11-20",
        link: null,
      },
    ],
    atualizado_em: "2026-11-20T10:00:00.000Z",
    ...parcial,
  });
}

describe("avisoPortalSchema", () => {
  it("aceita o aviso do Portal", () => {
    const r = avisoPortalSchema.safeParse({
      evento: "ENTREGA_TECNICA",
      codigo: " EQ-000123 ",
    });
    expect(r.success && r.data.codigo).toBe("EQ-000123");
  });

  it("recusa código fora do formato", () => {
    for (const codigo of ["EQ-12", "eq-000123", "EQ-000123; drop", "000123"]) {
      expect(
        avisoPortalSchema.safeParse({ evento: "ATUALIZACAO", codigo }).success,
      ).toBe(false);
    }
  });

  it("recusa evento desconhecido", () => {
    expect(
      avisoPortalSchema.safeParse({ evento: "OPD_FINALIZADA", codigo: "EQ-0001" })
        .success,
    ).toBe(false);
  });
});

describe("snapshotSchema", () => {
  it("aceita o snapshot completo e troca texto vazio por nulo", () => {
    const s = snapshotDeExemplo({ local_instalacao: "   " });
    expect(s.local_instalacao).toBeNull();
    expect(s.documentos).toHaveLength(1);
    expect(s.entrega_tecnica?.ticket_number).toBe("MT-0042");
  });

  it("aceita arquivo_id numérico como texto", () => {
    const s = snapshotDeExemplo({
      documentos: [
        { arquivo_id: 9, categoria: "MANUAL", titulo: null, filename: "m.pdf", mime_type: null, tamanho: null },
      ],
    });
    expect(s.documentos[0]!.arquivo_id).toBe("9");
    expect(s.documentos[0]!.mime_type).toBe("application/octet-stream");
  });

  it("aceita listas e blocos opcionais ausentes", () => {
    const s = snapshotDeExemplo({
      documentos: undefined,
      manutencoes: undefined,
      avisos: undefined,
      preventiva: null,
      entrega_tecnica: null,
    });
    expect(s.documentos).toEqual([]);
    expect(s.preventiva).toBeNull();
    expect(s.entrega_tecnica).toBeNull();
  });

  it("exige o envelope { success, data }", () => {
    expect(respostaSnapshotSchema.safeParse(snapshotDeExemplo()).success).toBe(false);
    expect(
      respostaSnapshotSchema.safeParse({ success: true, data: snapshotDeExemplo() })
        .success,
    ).toBe(true);
  });
});

describe("statusDoChamado", () => {
  it.each([
    ["CONCLUIDO", "CONCLUIDA"],
    ["FECHADO", "CONCLUIDA"],
    ["CANCELADO", "CANCELADA"],
    ["AGENDADO", "EM_ANDAMENTO"],
    ["EM_ANDAMENTO", "EM_ANDAMENTO"],
    ["EM_ESPERA", "EM_ANDAMENTO"],
    ["AGUARDANDO_PECAS", "EM_ANDAMENTO"],
    ["ABERTO", "ABERTA"],
    ["NOVO_STATUS", "ABERTA"],
    ["concluido", "CONCLUIDA"],
  ])("%s vira %s", (portal, site) => {
    expect(statusDoChamado(portal)).toBe(site);
  });
});

describe("dataDoPortal", () => {
  it("mantém o dia em Brasília", () => {
    expect(dataDoPortal("2026-03-01")?.toISOString()).toBe("2026-03-01T15:00:00.000Z");
  });

  it("usa o instante completo como veio", () => {
    expect(dataDoPortal("2026-11-12T17:30:00.000Z")?.toISOString()).toBe(
      "2026-11-12T17:30:00.000Z",
    );
  });

  it("recusa nulo e data que não existe", () => {
    expect(dataDoPortal(null)).toBeNull();
    expect(dataDoPortal("2026-13-45")).toBeNull();
    expect(dataDoPortal("2026-02-31")).toBeNull();
    expect(dataDoPortal("ontem")).toBeNull();
  });
});

describe("equipamento", () => {
  it("usa a descrição do produto como nome", () => {
    expect(nomeDoEquipamento(snapshotDeExemplo())).toBe("Tombador 21 m");
  });

  it("cai no tipo sem gritar", () => {
    const s = snapshotDeExemplo({
      produto: { tipo: "COLETOR", tamanho: null, modelo: null, descricao: null },
    });
    expect(nomeDoEquipamento(s)).toBe("Coletor");
  });

  it("junta local e cidade/UF", () => {
    expect(enderecoInstalado(snapshotDeExemplo())).toBe("Unidade Norte — Passo Fundo/RS");
    expect(
      enderecoInstalado({ local_instalacao: null, municipio: null, estado: null }),
    ).toBeNull();
  });

  it("mostra a condição de NR-12 só quando a entrega foi condicionada", () => {
    expect(condicaoNr12(snapshotDeExemplo())).toBeNull();
    const condicionada = snapshotDeExemplo({
      entrega_tecnica: {
        ticket_number: "MT-1",
        aceite_em: null,
        representante_nome: null,
        condicionada: true,
        condicao: "Instalar proteção da plataforma até 30/12",
      },
    });
    expect(condicaoNr12(condicionada)).toBe("Instalar proteção da plataforma até 30/12");
  });
});

describe("documentos e avisos", () => {
  it("conhece só as categorias do site", () => {
    expect(categoriaDocumento("eletrico")).toBe("ELETRICO");
    expect(categoriaDocumento("PROJETO_EXECUTIVO")).toBeNull();
  });

  it("título do Portal ou nome do arquivo sem extensão", () => {
    expect(tituloDoDocumento({ titulo: "Manual", filename: "x.pdf" })).toBe("Manual");
    expect(tituloDoDocumento({ titulo: null, filename: "Base civil rev2.pdf" })).toBe(
      "Base civil rev2",
    );
  });

  it("nível desconhecido vira informativo", () => {
    expect(nivelDoAviso("urgente")).toBe("URGENTE");
    expect(nivelDoAviso("CRITICO")).toBe("INFO");
  });

  it("só deixa passar link http(s) ou caminho do site", () => {
    expect(linkSeguro("https://www.portalpili.com.br/q/abc")).toBe(
      "https://www.portalpili.com.br/q/abc",
    );
    expect(linkSeguro("/portal/avisos")).toBe("/portal/avisos");
    expect(linkSeguro("javascript:alert(1)")).toBeNull();
    expect(linkSeguro("//evil.example")).toBeNull();
    expect(linkSeguro("")).toBeNull();
  });
});
