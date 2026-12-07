import { describe, expect, it } from "vitest";
import { chavesDoCliente, decidirConta } from "./conta";
import type { ClientePortal } from "./contrato";

function cliente(parcial: Partial<ClientePortal> = {}): ClientePortal {
  return {
    crm_id: 1,
    razao_social: "Cerealista Exemplo Ltda",
    nome_fantasia: null,
    cpf_cnpj: "11.222.333/0001-81",
    email: " Compras@Exemplo.com.br ",
    telefone: null,
    municipio: null,
    estado: null,
    ...parcial,
  };
}

describe("chavesDoCliente", () => {
  it("normaliza documento e e-mail", () => {
    const c = chavesDoCliente(cliente());
    expect(c.documento).toBe("11222333000181");
    expect(c.documentoFormas).toEqual(["11222333000181", "11.222.333/0001-81"]);
    expect(c.email).toBe("compras@exemplo.com.br");
  });

  it("descarta documento sem tamanho de CPF/CNPJ e e-mail inválido", () => {
    const c = chavesDoCliente(cliente({ cpf_cnpj: "123", email: "sem-arroba" }));
    expect(c.documento).toBeNull();
    expect(c.documentoFormas).toEqual([]);
    expect(c.email).toBeNull();
  });

  it("aceita CPF", () => {
    expect(chavesDoCliente(cliente({ cpf_cnpj: "529.982.247-25" })).documento).toBe(
      "52998224725",
    );
  });
});

describe("decidirConta", () => {
  const chaves = chavesDoCliente(cliente());

  it("prefere a conta pelo CPF/CNPJ", () => {
    expect(
      decidirConta(
        chaves,
        { id: "doc", role: "CLIENTE" },
        { id: "mail", role: "CLIENTE" },
      ),
    ).toEqual({ tipo: "EXISTENTE", userId: "doc" });
  });

  it("cai no e-mail quando o documento não acha", () => {
    expect(decidirConta(chaves, null, { id: "mail", role: "CLIENTE" })).toEqual({
      tipo: "EXISTENTE",
      userId: "mail",
    });
  });

  it("não entrega equipamento para conta da equipe", () => {
    const d = decidirConta(chaves, null, { id: "staff", role: "COMERCIAL" });
    expect(d.tipo).toBe("PENDENTE");
  });

  it("cria conta nova com o e-mail normalizado", () => {
    expect(decidirConta(chaves, null, null)).toEqual({
      tipo: "CRIAR",
      email: "compras@exemplo.com.br",
    });
  });

  it("sem conta e sem e-mail fica pendente", () => {
    const semEmail = chavesDoCliente(cliente({ email: null }));
    const d = decidirConta(semEmail, null, null);
    expect(d.tipo).toBe("PENDENTE");
  });
});
