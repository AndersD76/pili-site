import { describe, expect, it } from "vitest";
import {
  aparelhoDoAgente,
  campoCsv,
  EMAIL_CORPO_PADRAO,
  gerarToken,
  lerLista,
  linkPessoa,
  linkWhatsapp,
  navegadorDoAgente,
  normalizarPagina,
  preencherTexto,
  TEXTO_WHATSAPP_PADRAO,
  tokenValido,
} from "./campanhas";

describe("gerarToken", () => {
  it("gera 10 caracteres base62, todos diferentes entre si", () => {
    const tokens = new Set(Array.from({ length: 500 }, () => gerarToken()));
    expect(tokens.size).toBe(500);
    for (const t of tokens) {
      expect(t).toMatch(/^[0-9A-Za-z]{10}$/);
      expect(tokenValido(t)).toBe(true);
    }
  });

  it("recusa token curto ou com simbolos", () => {
    expect(tokenValido("abc")).toBe(false);
    expect(tokenValido("abc-def-ghi")).toBe(false);
    expect(tokenValido("../../etc")).toBe(false);
  });
});

describe("normalizarPagina", () => {
  it("tira o idioma, a query e a barra final", () => {
    expect(normalizarPagina("/pt-BR/natal/animado")).toBe("/natal/animado");
    expect(normalizarPagina("/natal/animado/?c=abc")).toBe("/natal/animado");
    expect(normalizarPagina("/en")).toBe("/");
    expect(normalizarPagina("natal")).toBe("/natal");
  });
});

describe("preencherTexto", () => {
  const link = "https://www.pili.ind.br/c/Ab12Cd34Ef";

  it("preenche o WhatsApp completo", () => {
    const t = preencherTexto(
      TEXTO_WHATSAPP_PADRAO,
      { nome: "Joao Silva", empresa: "Coop Alfa", cidade: "Cascavel", uf: "pr" },
      link,
    );
    expect(t).toContain("Prezado(a) Joao Silva, da Coop Alfa (Cascavel/PR), a equipe PILI");
    expect(t).toContain(link);
    expect(t).not.toMatch(/\{\w+\}/);
  });

  it("sem cidade e UF nao deixa \"(/)\"", () => {
    const t = preencherTexto(TEXTO_WHATSAPP_PADRAO, { nome: "Ana", empresa: "Beta" }, link);
    expect(t).toContain("Prezado(a) Ana, da Beta, a equipe PILI");
  });

  it("so com a cidade, sem a UF", () => {
    const t = preencherTexto(TEXTO_WHATSAPP_PADRAO, { nome: "Ana", empresa: "Beta", cidade: "Erechim" }, link);
    expect(t).toContain("da Beta (Erechim), a equipe");
  });

  it("sem empresa nem cidade", () => {
    const t = preencherTexto(TEXTO_WHATSAPP_PADRAO, { nome: "Ana" }, link);
    expect(t).toContain("Prezado(a) Ana, a equipe PILI");
  });

  it("e-mail sem empresa nao deixa \"da  em 2026\" quebrado", () => {
    const t = preencherTexto(EMAIL_CORPO_PADRAO, { nome: "Ana", empresa: "Beta" }, link);
    expect(t).toContain("a parceria da Beta em 2026.");
    expect(t).toContain(`Abrir a mensagem de Natal: ${link}`);
  });
});

describe("whatsapp", () => {
  it("poe o 55 e so os digitos", () => {
    expect(linkWhatsapp("(54) 99141-0842", "oi")).toBe("https://wa.me/5554991410842?text=oi");
    expect(linkWhatsapp("+55 54 99141-0842", "oi")).toBe("https://wa.me/5554991410842?text=oi");
    expect(linkWhatsapp("054 99141-0842", "oi")).toBe("https://wa.me/5554991410842?text=oi");
  });

  it("sem telefone valido nao gera link", () => {
    expect(linkWhatsapp("", "oi")).toBeNull();
    expect(linkWhatsapp("1234", "oi")).toBeNull();
    expect(linkWhatsapp(null, "oi")).toBeNull();
  });

  it("codifica o texto", () => {
    expect(linkWhatsapp("54991410842", "a b\nc")).toBe("https://wa.me/5554991410842?text=a%20b%0Ac");
  });
});

describe("linkPessoa", () => {
  it("monta /c/<token> sem barra dupla", () => {
    expect(linkPessoa("https://www.pili.ind.br/", "Ab12Cd34Ef")).toBe("https://www.pili.ind.br/c/Ab12Cd34Ef");
  });
});

describe("agente", () => {
  it("separa celular de computador", () => {
    expect(aparelhoDoAgente("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1")).toBe("celular");
    expect(aparelhoDoAgente("Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537.36")).toBe("celular");
    expect(aparelhoDoAgente("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36")).toBe("computador");
    expect(aparelhoDoAgente(null)).toBeNull();
  });

  it("reconhece o navegador", () => {
    expect(navegadorDoAgente("Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537.36 Edg/120")).toBe("Edge");
    expect(navegadorDoAgente("Mozilla/5.0 (iPhone) Version/17 Mobile Safari/604.1")).toBe("Safari");
    expect(navegadorDoAgente("Mozilla/5.0 (Linux; Android) Chrome/120 Mobile Safari")).toBe("Chrome");
  });
});

describe("lerLista", () => {
  it("le a colagem da planilha com cabecalho", () => {
    const { linhas, ignoradas } = lerLista(
      "Nome\tEmpresa\tCidade\tUF\tTelefone\tE-mail\nJoao Silva\tCoop Alfa\tCascavel\tpr\t(45) 99999-0000\tJOAO@ALFA.COM\n\tsem nome\n",
    );
    expect(ignoradas).toBe(1);
    expect(linhas).toEqual([
      { nome: "Joao Silva", empresa: "Coop Alfa", cidade: "Cascavel", uf: "PR", telefone: "(45) 99999-0000", email: "joao@alfa.com" },
    ]);
  });

  it("le CSV com ; e aspas, sem cabecalho, pela ordem padrao", () => {
    const { linhas } = lerLista('"Silva; Joao";Coop;Erechim;RS;54999990000;j@c.com');
    expect(linhas[0]).toMatchObject({ nome: "Silva; Joao", empresa: "Coop", uf: "RS", email: "j@c.com" });
  });

  it("le CSV com virgula e colunas em outra ordem", () => {
    const { linhas } = lerLista("email,nome,celular\nana@x.com,Ana,54 99999-1111");
    expect(linhas[0]).toMatchObject({ nome: "Ana", email: "ana@x.com", telefone: "54 99999-1111", empresa: null });
  });
});

describe("campoCsv", () => {
  it("poe aspas so quando precisa", () => {
    expect(campoCsv("abc")).toBe("abc");
    expect(campoCsv('a;"b"')).toBe('"a;""b"""');
    expect(campoCsv(null)).toBe("");
  });
});
