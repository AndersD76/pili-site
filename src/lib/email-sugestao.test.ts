import { describe, expect, it } from "vitest";
import { sugestaoDeEmail } from "./email-sugestao";

describe("sugestaoDeEmail", () => {
  it("corrige o provedor digitado com uma letra errada, faltando ou trocada", () => {
    expect(sugestaoDeEmail("joao@gmial.com")).toBe("joao@gmail.com");
    expect(sugestaoDeEmail("joao@gmai.com")).toBe("joao@gmail.com");
    expect(sugestaoDeEmail("joao@gmail.con")).toBe("joao@gmail.com");
    expect(sugestaoDeEmail("joao@hotmal.com")).toBe("joao@hotmail.com");
    expect(sugestaoDeEmail("joao@outlok.com")).toBe("joao@outlook.com");
  });

  it("não mexe em provedor certo nem em domínio real parecido", () => {
    expect(sugestaoDeEmail("joao@gmail.com")).toBeNull();
    expect(sugestaoDeEmail("joao@mail.com")).toBeNull();
    expect(sugestaoDeEmail("joao@email.com")).toBeNull();
    expect(sugestaoDeEmail("joao@uol.com.br")).toBeNull();
    expect(sugestaoDeEmail("joao@bol.com.br")).toBeNull();
    // Empresa brasileira a duas letras de hotmail.com.
    expect(sugestaoDeEmail("joao@hotmart.com")).toBeNull();
    expect(sugestaoDeEmail("david.leite@bunge.com")).toBeNull();
  });

  it("sem @ não sugere nada", () => {
    expect(sugestaoDeEmail("joao")).toBeNull();
  });
});
