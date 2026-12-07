import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { criarPedido, lerPedido, valorDoCookie, cookieValido, MINUTOS_DO_CODIGO } =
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
  it("gera código de 6 dígitos e prazo de 30 minutos, e o pedido volta inteiro", () => {
    const agora = 1_000_000;
    const p = criarPedido(dados, agora);
    expect(p.codigo).toMatch(/^\d{6}$/);
    expect(p.expira).toBe(agora + MINUTOS_DO_CODIGO * 60_000);
    expect(lerPedido(p.token)).toEqual({ dados, codigo: p.codigo, expira: p.expira });
  });

  it("recusa pedido com o código ou os dados trocados", () => {
    const p = criarPedido(dados);
    const [corpo, assinatura] = p.token.split(".");
    const alterado = JSON.parse(Buffer.from(corpo!, "base64url").toString());
    alterado.codigo = "000000";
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
