import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { criarPedido, lerPedido, valorDoCookie, cookieValido, MINUTOS_PARA_CONFIRMAR } =
  await import("./catalogo-liberacao");

const dados = {
  name: "Maria Silva",
  email: "maria@cooperativa.com.br",
  phone: "(54) 99999-0000",
  company: "Cooperativa Central",
  country: "BR",
};

beforeAll(() => {
  process.env.AUTH_SECRET = "segredo-de-teste";
});

describe("pedido de liberação do catálogo", () => {
  it("gera identificador novo e prazo de 30 minutos, e o pedido volta inteiro", () => {
    const agora = 1_000_000;
    const p = criarPedido(dados, agora);
    expect(p.id).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(criarPedido(dados, agora).id).not.toBe(p.id);
    expect(p.expira).toBe(agora + MINUTOS_PARA_CONFIRMAR * 60_000);
    expect(lerPedido(p.token)).toEqual({ dados, id: p.id, expira: p.expira });
  });

  it("recusa pedido com o identificador ou os dados trocados", () => {
    const p = criarPedido(dados);
    const [corpo, assinatura] = p.token.split(".");
    const alterado = JSON.parse(Buffer.from(corpo!, "base64url").toString());
    alterado.id = "outro-pedido-qualquer";
    const forjado = `${Buffer.from(JSON.stringify(alterado)).toString("base64url")}.${assinatura}`;
    expect(lerPedido(forjado)).toBeNull();
    expect(lerPedido("lixo")).toBeNull();
    expect(lerPedido(undefined)).toBeNull();
  });
});

describe("cookie de catálogo liberado", () => {
  it("vale por 30 dias e não aceita prazo trocado", () => {
    const agora = Date.now();
    const valor = valorDoCookie(agora);
    expect(cookieValido(valor, agora)).toBe(true);
    expect(cookieValido(valor, agora + 31 * 86_400_000)).toBe(false);
    const [, assinatura] = valor.split(".");
    expect(cookieValido(`${agora + 999 * 86_400_000}.${assinatura}`, agora)).toBe(false);
    expect(cookieValido(undefined)).toBe(false);
  });
});
