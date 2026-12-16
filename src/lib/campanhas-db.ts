import "server-only";
import { db } from "./db";
import { CAMPANHA_NATAL_2026 } from "./campanhas";

/**
 * Consultas das campanhas (ver src/lib/campanhas.ts para as regras puras).
 */

/** A campanha do Natal 2026 ja nasce cadastrada; idempotente. */
export async function garantirCampanhaNatal(): Promise<void> {
  await db.campanha.upsert({
    where: { slug: CAMPANHA_NATAL_2026.slug },
    create: CAMPANHA_NATAL_2026,
    update: {},
  });
}

export interface TotaisCampanha {
  destinatarios: number;
  /** Pessoas (com link proprio) que abriram ao menos uma vez. */
  abriram: number;
  assistiramFim: number;
  clicaram: number;
  /** Aberturas pelo link geral, sem pessoa. */
  anonimasAbriu: number;
  anonimasFim: number;
}

export async function totaisPorCampanha(): Promise<Map<string, TotaisCampanha>> {
  const [dest, pessoas, anonimos] = await Promise.all([
    db.destinatario.groupBy({ by: ["campanhaId"], _count: { _all: true } }),
    db.$queryRaw<{ campanhaId: string; tipo: string; n: bigint }[]>`
      SELECT "campanhaId", "tipo"::text AS tipo, COUNT(DISTINCT "destinatarioId") AS n
      FROM "EventoCampanha" WHERE "destinatarioId" IS NOT NULL
      GROUP BY 1, 2`,
    db.eventoCampanha.groupBy({
      by: ["campanhaId", "tipo"],
      where: { destinatarioId: null },
      _count: { _all: true },
    }),
  ]);

  const mapa = new Map<string, TotaisCampanha>();
  const pegar = (id: string) => {
    let t = mapa.get(id);
    if (!t) {
      t = { destinatarios: 0, abriram: 0, assistiramFim: 0, clicaram: 0, anonimasAbriu: 0, anonimasFim: 0 };
      mapa.set(id, t);
    }
    return t;
  };
  for (const d of dest) pegar(d.campanhaId).destinatarios = d._count._all;
  for (const p of pessoas) {
    const t = pegar(p.campanhaId);
    const n = Number(p.n);
    if (p.tipo === "ABRIU") t.abriram = n;
    if (p.tipo === "ASSISTIU_FIM") t.assistiramFim = n;
    if (p.tipo === "CLICOU_CONHECER") t.clicaram = n;
  }
  for (const a of anonimos) {
    const t = pegar(a.campanhaId);
    if (a.tipo === "ABRIU") t.anonimasAbriu = a._count._all;
    if (a.tipo === "ASSISTIU_FIM") t.anonimasFim = a._count._all;
  }
  return mapa;
}

export interface LinhaPessoa {
  id: string;
  nome: string;
  empresa: string | null;
  cidade: string | null;
  uf: string | null;
  telefone: string | null;
  email: string | null;
  token: string;
  aberturas: number;
  primeiraAbertura: Date | null;
  ultimaAbertura: Date | null;
  assistiuFim: boolean;
  clicou: boolean;
  aparelho: string | null;
}

/** Uma linha por destinatario, com o resumo dos eventos dele. */
export async function pessoasDaCampanha(campanhaId: string): Promise<LinhaPessoa[]> {
  const [pessoas, resumo] = await Promise.all([
    db.destinatario.findMany({ where: { campanhaId }, orderBy: [{ nome: "asc" }] }),
    db.$queryRaw<{
      destinatarioId: string;
      aberturas: bigint;
      primeira: Date | null;
      ultima: Date | null;
      fim: boolean;
      clicou: boolean;
      aparelho: string | null;
    }[]>`
      SELECT "destinatarioId",
        COUNT(*) FILTER (WHERE "tipo" = 'ABRIU') AS aberturas,
        MIN("createdAt") FILTER (WHERE "tipo" = 'ABRIU') AS primeira,
        MAX("createdAt") FILTER (WHERE "tipo" = 'ABRIU') AS ultima,
        BOOL_OR("tipo" = 'ASSISTIU_FIM') AS fim,
        BOOL_OR("tipo" = 'CLICOU_CONHECER') AS clicou,
        (ARRAY_AGG("aparelho" ORDER BY "createdAt" DESC) FILTER (WHERE "aparelho" IS NOT NULL))[1] AS aparelho
      FROM "EventoCampanha"
      WHERE "campanhaId" = ${campanhaId} AND "destinatarioId" IS NOT NULL
      GROUP BY 1`,
  ]);
  const porPessoa = new Map(resumo.map(r => [r.destinatarioId, r]));
  return pessoas.map(p => {
    const r = porPessoa.get(p.id);
    return {
      id: p.id,
      nome: p.nome,
      empresa: p.empresa,
      cidade: p.cidade,
      uf: p.uf,
      telefone: p.telefone,
      email: p.email,
      token: p.token,
      aberturas: r ? Number(r.aberturas) : 0,
      primeiraAbertura: r?.primeira ?? null,
      ultimaAbertura: r?.ultima ?? null,
      assistiuFim: r?.fim ?? false,
      clicou: r?.clicou ?? false,
      aparelho: r?.aparelho ?? null,
    };
  });
}
