import { NextRequest, NextResponse } from "next/server";
import {
  leadRequestSchema,
  type LeadSourceLiteral,
} from "@/lib/validators/lead";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { CAMPO_ARMADILHA, caiuNaArmadilha } from "@/lib/armadilha";
import { recusaDoCnpj } from "@/lib/brasil-api";
import { MENSAGEM_EMAIL, verificarEmail } from "@/lib/email-dominio";
import { tipoDocumento } from "@/lib/documento";
import { sendLeadEmails } from "@/lib/email/send-lead-emails";
import { logError } from "@/lib/prisma-errors";
import { db } from "@/lib/db";
import type { LeadSource } from "@prisma/client";

// Prisma e bcrypt não rodam no edge runtime.
export const runtime = "nodejs";

/**
 * Trava de compilação nas duas direções entre o enum do Prisma e os literais do
 * validador. Sem a segunda direção, um valor adicionado só ao Prisma passaria
 * despercebido e jamais poderia ser enviado pelo site — foi exatamente o que
 * aconteceu com `TRABALHE_CONOSCO`.
 */
type AssertSourcesMatch = [LeadSource] extends [LeadSourceLiteral]
  ? [LeadSourceLiteral] extends [LeadSource]
    ? true
    : never
  : never;
const _assertSourcesMatch: AssertSourcesMatch = true;
void _assertSourcesMatch;

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request) ?? "unknown";
    const rate = await checkRateLimit(ip);

    if (!rate.success) {
      return NextResponse.json(
        { error: "Rate limit exceeded" },
        { status: 429 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    // Honeypot preenchido: responde como sucesso e descarta, sem gravar nem
    // mandar e-mail. Um erro ensinaria o robô a deixar o campo vazio. Fica
    // antes da validação para o valor nunca chegar ao `db.lead.create`.
    if (
      typeof body === "object" &&
      body !== null &&
      caiuNaArmadilha((body as Record<string, unknown>)[CAMPO_ARMADILHA])
    ) {
      return NextResponse.json({ success: true }, { status: 201 });
    }

    const parsed = leadRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    // `formulario` só serve à validação; não é coluna do lead.
    const { consent, source, pageUrl, utm, formulario: _formulario, ...leadData } =
      parsed.data;
    void _formulario;

    // O lead do catálogo só nasce depois da confirmação pelo WhatsApp, em
    // `api/catalogo/liberacao/confirmar`. Por aqui ele chegaria sem conferir.
    if (source === "CATALOGO") {
      return NextResponse.json(
        { error: "Use o formulário do catálogo" },
        { status: 400 },
      );
    }

    // Domínio do e-mail inexistente ou que não recebe e-mail (ver
    // `email-dominio.ts`). Sem resposta do DNS, o lead segue.
    const email = await verificarEmail(leadData.email);
    if (email !== "ok" && email !== "indisponivel") {
      return NextResponse.json(
        {
          error: "Validation failed",
          issues: [{ code: "custom", path: ["email"], message: MENSAGEM_EMAIL[email] }],
        },
        { status: 400 },
      );
    }

    // CNPJ informado: confere na BrasilAPI se a empresa existe e segue ativa.
    // Fora do ar, o lead segue — melhor um CNPJ sem conferir do que um cliente
    // de verdade recusado porque a API caiu.
    if (leadData.cnpj && tipoDocumento(leadData.cnpj) === "cnpj") {
      const recusa = await recusaDoCnpj(leadData.cnpj);
      if (recusa) {
        return NextResponse.json(
          {
            error: "Validation failed",
            issues: [{ code: "custom", path: ["cnpj"], message: recusa }],
          },
          { status: 400 },
        );
      }
    }

    // Falha de compilação se `LeadSource` divergir dos literais do validador.
    const leadSource: LeadSource = source;

    const lead = await db.lead.create({
      data: {
        ...leadData,
        source: leadSource,
        pageUrl,
        utm,
        // `consent` é obrigatório no schema; registramos quando foi dado para
        // ter prova do aceite (LGPD).
        consentAt: consent ? new Date() : null,
      },
      select: { id: true },
    });

    // O lead já está persistido — email é best-effort e não altera a resposta.
    await sendLeadEmails({
      name: leadData.name,
      email: leadData.email,
      phone: leadData.phone,
      company: leadData.company,
      cnpj: leadData.cnpj,
      local: [leadData.city, leadData.state].filter(Boolean).join("/") || undefined,
      application: leadData.application,
      productInterest: leadData.productInterest,
      message: leadData.message,
      source: leadSource,
      pageUrl,
    });

    return NextResponse.json({ success: true, id: lead.id }, { status: 201 });
  } catch (error) {
    // Sem o corpo da requisição: contém dados pessoais do lead.
    logError("LEADS_POST", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
