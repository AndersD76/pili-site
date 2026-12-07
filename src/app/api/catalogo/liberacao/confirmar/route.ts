import { NextResponse, type NextRequest } from "next/server";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { situacaoNoWhatsapp } from "@/lib/portal-whatsapp";
import {
  COOKIE_CATALOGO,
  DIAS_DO_COOKIE,
  MINUTOS_PARA_CONFIRMAR,
  lerPedido,
  valorDoCookie,
} from "@/lib/catalogo-liberacao";
import { sendLeadEmails } from "@/lib/email/send-lead-emails";
import { logError } from "@/lib/prisma-errors";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Segundo passo da liberação (ver `lib/catalogo-liberacao.ts`): a página
 * pergunta se a pessoa já tocou em Confirmar no WhatsApp. Confirmado, grava o
 * lead — o telefone é o digitado, e quem confirmou é o dono dele — e libera o
 * PDF para este navegador.
 */
export async function POST(request: NextRequest) {
  try {
    // A página pergunta a cada poucos segundos por até 30 minutos.
    const ip = getClientIp(request) ?? "unknown";
    const cota = await consumeRateLimit({
      key: `catalogo-confirmar:${ip}`,
      limit: 900,
      windowSeconds: 1_800,
    });
    if (!cota.success) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    const corpo = (await request.json().catch(() => null)) as { token?: unknown } | null;
    const pedido = lerPedido(corpo?.token);
    if (!pedido) {
      return NextResponse.json({ error: "Pedido inválido" }, { status: 400 });
    }
    if (Date.now() > pedido.expira) {
      return NextResponse.json({ error: "expirado" }, { status: 410 });
    }

    const situacao = await situacaoNoWhatsapp(pedido.id);
    if (situacao === "recusado" || situacao === "nao_entregue") {
      return NextResponse.json({ confirmado: false, situacao });
    }
    if (situacao !== "confirmado") {
      return NextResponse.json({ confirmado: false });
    }

    const { dados } = pedido;
    const phone = dados.phone;
    const message =
      "WhatsApp confirmado: a PILI mandou a mensagem do catálogo a este número e a pessoa tocou em Confirmar.";

    // A página pode perguntar de novo depois de confirmado (outra aba, a
    // volta do WhatsApp): o mesmo pedido não vira dois leads.
    const inicioDoPedido = new Date(pedido.expira - MINUTOS_PARA_CONFIRMAR * 60_000);
    const existente = await db.lead.findFirst({
      where: {
        source: "CATALOGO",
        email: dados.email,
        createdAt: { gte: inicioDoPedido },
      },
      select: { id: true },
    });

    if (!existente) {
      await db.lead.create({
        data: {
          name: dados.name,
          email: dados.email,
          phone,
          company: dados.company,
          cnpj: dados.cnpj,
          country: dados.country,
          source: "CATALOGO",
          pageUrl: dados.pageUrl,
          message,
          // O aceite da política foi exigido no primeiro passo (LGPD).
          consentAt: new Date(),
        },
        select: { id: true },
      });

      await sendLeadEmails({
        name: dados.name,
        email: dados.email,
        phone,
        company: dados.company,
        cnpj: dados.cnpj,
        message,
        source: "CATALOGO",
        pageUrl: dados.pageUrl,
        locale: dados.pageUrl && /\/es(\/|$|\?)/.test(dados.pageUrl) ? "es" : "pt-BR",
      });
    }

    const resposta = NextResponse.json({ confirmado: true });
    resposta.cookies.set(COOKIE_CATALOGO, valorDoCookie(), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: DIAS_DO_COOKIE * 86_400,
    });
    return resposta;
  } catch (error) {
    logError("CATALOGO_CONFIRMAR", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
