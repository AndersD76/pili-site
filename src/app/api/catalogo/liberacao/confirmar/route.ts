import { NextResponse, type NextRequest } from "next/server";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { conferirCodigo } from "@/lib/portal-whatsapp";
import {
  COOKIE_CATALOGO,
  DIAS_DO_COOKIE,
  MINUTOS_DO_CODIGO,
  lerPedido,
  valorDoCookie,
} from "@/lib/catalogo-liberacao";
import { mascaraTelefoneBR } from "@/lib/telefone";
import { sendLeadEmails } from "@/lib/email/send-lead-emails";
import { logError } from "@/lib/prisma-errors";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/** Número do WhatsApp (só dígitos, com DDI) no formato que o painel mostra. */
function telefoneDoWhatsapp(numero: string): string {
  if (numero.startsWith("55") && (numero.length === 12 || numero.length === 13)) {
    return mascaraTelefoneBR(numero);
  }
  return `+${numero}`;
}

/**
 * O mesmo número? Compara os 8 últimos dígitos: o WhatsApp de números antigos
 * vem sem o 9 da frente, e o formulário pode ter ou não o DDI.
 */
function mesmoNumero(a: string, b: string): boolean {
  const fim = (v: string) => v.replace(/\D/g, "").slice(-8);
  return fim(a).length === 8 && fim(a) === fim(b);
}

/**
 * Segundo passo da liberação (ver `lib/catalogo-liberacao.ts`): a página
 * pergunta se o código chegou. Quando chegou, grava o lead com o WhatsApp de
 * quem mandou e libera o PDF para este navegador.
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

    const conferencia = await conferirCodigo(pedido.codigo);
    if (conferencia.status !== "confirmado") {
      return NextResponse.json({ confirmado: false });
    }

    const { dados } = pedido;
    const confirmado = conferencia.numero ? telefoneDoWhatsapp(conferencia.numero) : null;
    const mesmo = confirmado !== null && mesmoNumero(confirmado, dados.phone);
    // Sendo o mesmo número, vale o digitado: a Meta informa muito celular
    // brasileiro sem o 9 da frente, e "(54) 9964-8368" não completa ligação.
    const phone = confirmado && !mesmo ? confirmado : dados.phone;
    const message = !confirmado
      ? "Código do catálogo confirmado pelo WhatsApp. O WhatsApp não informou o número: o telefone é o digitado no formulário."
      : mesmo
        ? "WhatsApp confirmado: o visitante mandou o código do catálogo deste número."
        : `WhatsApp confirmado: o visitante mandou o código do catálogo deste número. No formulário, digitou ${dados.phone}.`;

    // A página pode perguntar de novo depois de confirmado (outra aba, a volta
    // do WhatsApp): o mesmo pedido não vira dois leads.
    const inicioDoPedido = new Date(pedido.expira - MINUTOS_DO_CODIGO * 60_000);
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
