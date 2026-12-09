import type { Metadata } from "next";
import type { LeadSource } from "@prisma/client";
import { requireRole } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { logError } from "@/lib/prisma-errors";
import { APP_TIME_ZONE } from "@/lib/datetime";
import { SOURCE_LABELS } from "@/lib/lead-display";
import {
  getAnalytics,
  getTempoReal,
  periodoDe,
  type Comparacao,
  type Periodo,
} from "@/lib/ga4";
import {
  PainelAnalytics,
  type LeadsDoPeriodo,
} from "@/components/admin/analytics/painel-analytics";

export const metadata: Metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

/** Meia-noite (horário de Brasília) de `diasAtras` dias antes de hoje. */
function inicioDoDia(diasAtras: number, agora = new Date()): Date {
  const hoje = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
  // -03:00 é o offset de America/Sao_Paulo (sem horário de verão desde 2019).
  return new Date(new Date(`${hoje}T00:00:00.000-03:00`).getTime() - diasAtras * 86_400_000);
}

/**
 * Leads do banco nos mesmos dias do GA (até ontem). O banco conta todos os
 * contatos, inclusive de quem recusou os cookies.
 */
async function leadsDoPeriodo(periodo: Periodo): Promise<LeadsDoPeriodo | null> {
  const fim = inicioDoDia(0);
  const inicio = inicioDoDia(periodo);
  const inicioAnterior = inicioDoDia(periodo * 2);
  const ativos = { deletedAt: null };
  try {
    const [porOrigem, anterior] = await Promise.all([
      db.lead.groupBy({
        by: ["source"],
        where: { ...ativos, createdAt: { gte: inicio, lt: fim } },
        _count: { id: true },
      }),
      db.lead.count({ where: { ...ativos, createdAt: { gte: inicioAnterior, lt: inicio } } }),
    ]);
    const linhas = porOrigem
      .map((l) => ({ nome: SOURCE_LABELS[l.source as LeadSource], valor: l._count.id }))
      .sort((a, b) => b.valor - a.valor);
    const total: Comparacao = {
      atual: linhas.reduce((s, l) => s + l.valor, 0),
      anterior,
    };
    return { linhas, total };
  } catch (err) {
    logError("ADMIN_ANALYTICS_LEADS", err);
    return null;
  }
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  await requireRole("ADMIN", "COMERCIAL");
  const { periodo: bruto } = await searchParams;
  const periodo = periodoDe(bruto);

  const [resultado, tempoReal, leads] = await Promise.all([
    getAnalytics(periodo),
    getTempoReal(),
    leadsDoPeriodo(periodo),
  ]);

  return (
    <PainelAnalytics
      periodo={periodo}
      resultado={resultado}
      tempoReal={tempoReal}
      leads={leads}
    />
  );
}
