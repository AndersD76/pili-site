import { describe, expect, it } from "vitest";
import { dataDoPortal, MAX_DOCUMENTO_BYTES, type DocumentoPortal } from "./contrato";
import {
  normalizarAviso,
  ordenarAvisos,
  planejarAvisos,
  planejarDocumentos,
  type AvisoExistente,
  type AvisoNormalizado,
} from "./diff";

const AGORA = new Date("2026-12-01T12:00:00.000Z");

function aviso(chave: string, parcial: Partial<AvisoNormalizado> = {}): AvisoNormalizado {
  return {
    chave,
    tipo: "PREVENTIVA",
    nivel: "ATENCAO",
    titulo: `Aviso ${chave}`,
    mensagem: "Texto",
    data: AGORA,
    link: null,
    ...parcial,
  };
}

function existente(
  chave: string,
  parcial: Partial<AvisoExistente> = {},
): AvisoExistente {
  return {
    id: `id-${chave}`,
    chave,
    nivel: "ATENCAO",
    titulo: `Aviso ${chave}`,
    mensagem: "Texto",
    resolvidoEm: null,
    ...parcial,
  };
}

describe("planejarAvisos", () => {
  it("cria os novos", () => {
    const p = planejarAvisos([], [aviso("a"), aviso("b")]);
    expect(p.criar.map((a) => a.chave)).toEqual(["a", "b"]);
    expect(p.atualizar).toEqual([]);
    expect(p.resolver).toEqual([]);
  });

  it("resolve os que saíram da lista, sem apagar", () => {
    const p = planejarAvisos([existente("a"), existente("b")], [aviso("a")]);
    expect(p.resolver).toEqual(["id-b"]);
    expect(p.criar).toEqual([]);
  });

  it("não resolve de novo o que já estava resolvido", () => {
    const p = planejarAvisos([existente("a", { resolvidoEm: AGORA })], []);
    expect(p.resolver).toEqual([]);
  });

  it("mantém lido quando nada mudou", () => {
    const p = planejarAvisos([existente("a")], [aviso("a")]);
    expect(p.atualizar).toEqual([
      { id: "id-a", aviso: aviso("a"), reabrir: false, zerarLido: false },
    ]);
  });

  it("volta a não lido quando o texto ou o nível muda", () => {
    const p = planejarAvisos(
      [existente("a"), existente("b")],
      [aviso("a", { nivel: "URGENTE" }), aviso("b", { mensagem: "Venceu" })],
    );
    expect(p.atualizar.map((u) => u.zerarLido)).toEqual([true, true]);
  });

  it("reabre o resolvido que voltou", () => {
    const p = planejarAvisos([existente("a", { resolvidoEm: AGORA })], [aviso("a")]);
    expect(p.atualizar[0]).toMatchObject({ reabrir: true, zerarLido: true });
  });

  it("chave repetida no Portal vale a última", () => {
    const p = planejarAvisos([], [aviso("a", { titulo: "1" }), aviso("a", { titulo: "2" })]);
    expect(p.criar).toHaveLength(1);
    expect(p.criar[0]!.titulo).toBe("2");
  });
});

describe("normalizarAviso", () => {
  it("normaliza nível, data e link", () => {
    const a = normalizarAviso(
      {
        chave: "k",
        tipo: "garantia",
        nivel: "desconhecido",
        titulo: " Garantia vence ",
        mensagem: " em 30 dias ",
        data: "2026-12-20",
        link: "javascript:alert(1)",
      },
      dataDoPortal,
      AGORA,
    );
    expect(a).toMatchObject({
      tipo: "GARANTIA",
      nivel: "INFO",
      titulo: "Garantia vence",
      mensagem: "em 30 dias",
      link: null,
    });
    expect(a.data.toISOString()).toBe("2026-12-20T15:00:00.000Z");
  });

  it("data inválida vira agora", () => {
    const a = normalizarAviso(
      { chave: "k", tipo: "X", nivel: "INFO", titulo: "t", mensagem: "", data: "?", link: null },
      dataDoPortal,
      AGORA,
    );
    expect(a.data).toBe(AGORA);
  });
});

describe("ordenarAvisos", () => {
  it("urgente, atenção, informativo; dentro, o mais recente", () => {
    const d = (dia: number) => new Date(Date.UTC(2026, 10, dia));
    const ordem = ordenarAvisos([
      { id: 1, nivel: "INFO", data: d(30) },
      { id: 2, nivel: "ATENCAO", data: d(1) },
      { id: 3, nivel: "URGENTE", data: d(2) },
      { id: 4, nivel: "ATENCAO", data: d(10) },
      { id: 5, nivel: "OUTRO", data: d(29) },
    ]).map((a) => a.id);
    expect(ordem).toEqual([3, 4, 2, 1, 5]);
  });
});

describe("planejarDocumentos", () => {
  function doc(id: string, parcial: Partial<DocumentoPortal> = {}): DocumentoPortal {
    return {
      arquivo_id: id,
      categoria: "CIVIL",
      titulo: null,
      filename: `${id}.pdf`,
      mime_type: "application/pdf",
      tamanho: 100,
      ...parcial,
    };
  }

  it("baixa só os novos e os de tamanho diferente", () => {
    const p = planejarDocumentos(
      [
        { id: "d1", origemArquivoId: "a", size: 100 },
        { id: "d2", origemArquivoId: "b", size: 100 },
      ],
      [doc("a"), doc("b", { tamanho: 200 }), doc("c")],
    );
    expect(p.baixar.map((d) => d.arquivo_id)).toEqual(["b", "c"]);
    expect(p.manter.map((d) => d.arquivo_id)).toEqual(["a"]);
    expect(p.remover).toEqual([]);
  });

  it("sem tamanho declarado, mantém o que já tem", () => {
    const p = planejarDocumentos(
      [{ id: "d1", origemArquivoId: "a", size: 100 }],
      [doc("a", { tamanho: null })],
    );
    expect(p.baixar).toEqual([]);
    expect(p.manter).toHaveLength(1);
  });

  it("remove o que saiu do Portal", () => {
    const p = planejarDocumentos([{ id: "d1", origemArquivoId: "a", size: 100 }], []);
    expect(p.remover).toEqual(["d1"]);
  });

  it("ignora categoria desconhecida e arquivo grande demais", () => {
    const p = planejarDocumentos(
      [],
      [
        doc("a", { categoria: "PROJETO_EXECUTIVO" }),
        doc("b", { tamanho: MAX_DOCUMENTO_BYTES + 1 }),
      ],
    );
    expect(p.baixar).toEqual([]);
    expect(p.ignorados.map((i) => i.doc.arquivo_id)).toEqual(["a", "b"]);
  });

  it("arquivo repetido na lista entra uma vez", () => {
    const p = planejarDocumentos([], [doc("a"), doc("a")]);
    expect(p.baixar).toHaveLength(1);
  });
});
