import { NextResponse } from "next/server";
import { requireRoleOrThrow, AuthorizationError } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/constants";
import { pessoasDaCampanha } from "@/lib/campanhas-db";
import { campoCsv, linkPessoa } from "@/lib/campanhas";

export const runtime = "nodejs";

const DATA = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** CSV da campanha (separador ;, com BOM para o Excel abrir os acentos). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRoleOrThrow("ADMIN", "COMERCIAL");
  } catch (err) {
    if (err instanceof AuthorizationError) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    throw err;
  }
  const { id } = await params;
  const campanha = await db.campanha.findUnique({ where: { id }, select: { slug: true } });
  if (!campanha) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const pessoas = await pessoasDaCampanha(id);
  const cab = ["nome", "empresa", "cidade", "uf", "telefone", "email", "link", "abriu", "primeira_abertura", "ultima_abertura", "aberturas", "assistiu_ate_o_fim", "clicou_conhecer", "aparelho"];
  const linhas = pessoas.map((p) =>
    [
      p.nome, p.empresa, p.cidade, p.uf, p.telefone, p.email, linkPessoa(SITE_URL, p.token),
      p.aberturas > 0 ? "sim" : "não",
      p.primeiraAbertura ? DATA.format(p.primeiraAbertura) : "",
      p.ultimaAbertura ? DATA.format(p.ultimaAbertura) : "",
      p.aberturas,
      p.assistiuFim ? "sim" : "não",
      p.clicou ? "sim" : "não",
      p.aparelho ?? "",
    ].map(campoCsv).join(";"),
  );
  const csv = "﻿" + [cab.join(";"), ...linhas].join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="campanha-${campanha.slug}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
