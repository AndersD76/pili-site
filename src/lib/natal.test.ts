import { describe, expect, it } from "vitest";
import { scriptAberturaNatal, temporadaNatal } from "./natal";

describe("temporadaNatal", () => {
  it("dezembro abre a temporada do ano corrente", () => {
    expect(temporadaNatal(new Date("2026-12-01T03:00:00Z"))).toEqual({
      ano: 2026,
      proximo: 2027,
      chave: "pili-abertura-natal-2026",
    });
    expect(temporadaNatal(new Date("2026-12-31T23:00:00Z"))?.proximo).toBe(2027);
  });

  it("até 6 de janeiro ainda é a temporada que começou em dezembro", () => {
    expect(temporadaNatal(new Date("2027-01-06T12:00:00Z"))).toEqual({
      ano: 2026,
      proximo: 2027,
      chave: "pili-abertura-natal-2026",
    });
  });

  it("fora da temporada não há abertura", () => {
    expect(temporadaNatal(new Date("2027-01-07T12:00:00Z"))).toBeNull();
    expect(temporadaNatal(new Date("2026-11-30T12:00:00Z"))).toBeNull();
    expect(temporadaNatal(new Date("2026-07-15T12:00:00Z"))).toBeNull();
  });

  it("usa o horário de São Paulo, não o UTC", () => {
    // 01/12 às 01h UTC ainda é 30/11 às 22h em São Paulo.
    expect(temporadaNatal(new Date("2026-12-01T01:00:00Z"))).toBeNull();
    // 07/01 às 02h UTC ainda é 06/01 às 23h em São Paulo.
    expect(temporadaNatal(new Date("2027-01-07T02:00:00Z"))?.ano).toBe(2026);
  });
});

describe("scriptAberturaNatal", () => {
  it("usa a chave da temporada e é JavaScript válido", () => {
    const script = scriptAberturaNatal("pili-abertura-natal-2026");
    expect(script).toContain('"pili-abertura-natal-2026"');
    expect(() => new Function(script)).not.toThrow();
  });
});
