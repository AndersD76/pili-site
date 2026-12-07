import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { catalogoRequestSchema } from "@/lib/validators/lead";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { CAMPO_ARMADILHA, caiuNaArmadilha } from "@/lib/armadilha";
import { recusaDoCnpj } from "@/lib/brasil-api";
import { tipoDocumento } from "@/lib/documento";
import { MENSAGEM_EMAIL, verificarEmail } from "@/lib/email-dominio";
import { pedirConfirmacaoNoWhatsapp } from "@/lib/portal-whatsapp";
import { telefoneInternacional } from "@/lib/telefone";
import {
  COOKIE_CATALOGO,
  cookieValido,
  criarPedido,
} from "@/lib/catalogo-liberacao";
import { logError } from "@/lib/prisma-errors";

export const runtime = "nodejs";

function recusa(campo: string, mensagem: string) {
  return NextResponse.json(
    {
      error: "Validation failed",
      issues: [{ code: "custom", path: [campo], message: mensagem }],
    },
    { status: 400 },
  );
}

/** O navegador já liberou o catálogo antes (cookie dos últimos 30 dias)? */
export async function GET() {
  const jar = await cookies();
  return NextResponse.json({
    liberado: cookieValido(jar.get(COOKIE_CATALOGO)?.value),
  });
}

/**
 * Primeiro passo da liberação (ver `lib/catalogo-liberacao.ts`): confere os
 * dados e manda ao WhatsApp informado a mensagem com o botão Confirmar. Nada é
 * gravado aqui — o lead só nasce quando a pessoa confirma.
 */
export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request) ?? "unknown";
    const rate = await checkRateLimit(ip);
    if (!rate.success) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    // Robô: responde como sucesso, sem mandar mensagem e sem consultar nada.
    if (
      typeof body === "object" &&
      body !== null &&
      caiuNaArmadilha((body as Record<string, unknown>)[CAMPO_ARMADILHA])
    ) {
      return NextResponse.json({ success: true }, { status: 201 });
    }

    const parsed = catalogoRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const { consent: _consent, ...dados } = parsed.data;
    void _consent;

    const telefone = telefoneInternacional(dados.phone, dados.country);
    if (!telefone) return recusa("phone", "Telefone inválido");

    // As duas consultas são independentes: em paralelo, o visitante espera a
    // mais lenta, não a soma.
    const [email, cnpj] = await Promise.all([
      verificarEmail(dados.email),
      dados.cnpj && tipoDocumento(dados.cnpj) === "cnpj"
        ? recusaDoCnpj(dados.cnpj)
        : Promise.resolve(null),
    ]);

    if (email !== "ok" && email !== "indisponivel") {
      return recusa("email", MENSAGEM_EMAIL[email]);
    }
    if (cnpj) return recusa("cnpj", cnpj);

    // O robô manda ao WhatsApp informado a pergunta com o botão Confirmar.
    // Sem o robô não há como confirmar o número — e sem confirmar, o catálogo
    // não abre.
    const pedido = criarPedido(dados);
    const enviada = await pedirConfirmacaoNoWhatsapp({
      pedido: pedido.id,
      telefone,
      nome: dados.name,
      idioma: dados.pageUrl && /\/es(\/|$|\?)/.test(dados.pageUrl) ? "es" : "pt",
    });
    if (!enviada) {
      return NextResponse.json({ error: "whatsapp_indisponivel" }, { status: 503 });
    }

    return NextResponse.json(
      { token: pedido.token, telefone: dados.phone, expira: pedido.expira },
      { status: 201 },
    );
  } catch (error) {
    logError("CATALOGO_LIBERACAO", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
