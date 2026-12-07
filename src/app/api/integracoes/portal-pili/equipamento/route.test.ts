import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Códigos de resposta do aviso do Portal. O Portal decide se reenvia por eles:
 * 4xx não repete, 502 repete com espera.
 */

const sincronizar = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  consumeRateLimit: vi.fn(async () => ({ success: true, remaining: 1, resetAt: new Date() })),
  getClientIp: () => "203.0.113.7",
}));
vi.mock("@/lib/prisma-errors", () => ({ logError: vi.fn() }));
vi.mock("@/lib/integracao-portal/sincronizar", () => ({
  sincronizarEquipamento: (...args: unknown[]) => sincronizar(...args),
}));

const { POST } = await import("./route");

function aviso(corpo: unknown, segredo: string | null = "segredo-teste") {
  return new NextRequest("http://localhost/api/integracoes/portal-pili/equipamento", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(segredo !== null && { "x-integracao-segredo": segredo }),
    },
    body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  });
}

const VALIDO = { evento: "ENTREGA_TECNICA", codigo: "EQ-000123" };

describe("POST /api/integracoes/portal-pili/equipamento", () => {
  beforeEach(() => {
    process.env.PORTAL_PILI_INTEGRACAO_SEGREDO = "segredo-teste";
    sincronizar.mockReset();
  });

  it("503 sem segredo configurado", async () => {
    delete process.env.PORTAL_PILI_INTEGRACAO_SEGREDO;
    expect((await POST(aviso(VALIDO))).status).toBe(503);
  });

  it("401 com segredo errado ou ausente", async () => {
    expect((await POST(aviso(VALIDO, "outro"))).status).toBe(401);
    expect((await POST(aviso(VALIDO, null))).status).toBe(401);
    expect(sincronizar).not.toHaveBeenCalled();
  });

  it("400 com corpo inválido", async () => {
    expect((await POST(aviso("{nao json"))).status).toBe(400);
    expect((await POST(aviso({ evento: "ENTREGA_TECNICA", codigo: "123" }))).status).toBe(400);
  });

  it("200 quando grava", async () => {
    sincronizar.mockResolvedValue({ status: "SINCRONIZADA", motivo: null, contaCriada: true });
    const r = await POST(aviso(VALIDO));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true });
    expect(sincronizar).toHaveBeenCalledWith("EQ-000123", "ENTREGA_TECNICA");
  });

  it("200 quando o Portal não entrega mais (cópia oculta)", async () => {
    sincronizar.mockResolvedValue({ status: "REMOVIDA", motivo: "x", contaCriada: false });
    expect((await POST(aviso(VALIDO))).status).toBe(200);
  });

  it("422 quando falta dado no Portal", async () => {
    sincronizar.mockResolvedValue({ status: "PENDENTE", motivo: "sem e-mail", contaCriada: false });
    const r = await POST(aviso(VALIDO));
    expect(r.status).toBe(422);
    expect(await r.json()).toMatchObject({ ok: false, error: "sem e-mail" });
  });

  it("502 quando a busca ou a gravação falha", async () => {
    sincronizar.mockRejectedValue(new Error("Portal fora"));
    expect((await POST(aviso(VALIDO))).status).toBe(502);
  });
});
