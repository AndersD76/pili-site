import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell, CheckCircle2, ExternalLink } from "lucide-react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/datetime";
import { ordenarAvisos } from "@/lib/integracao-portal/diff";
import { avisoVisivel, NIVEL_AVISO, TIPO_AVISO } from "@/lib/portal-cliente";
import {
  MarcarLidoBotao,
  MarcarTodosLidosBotao,
} from "@/components/portal/aviso-acoes";

export const metadata: Metadata = {
  title: "Avisos",
};

/** Resolvidos mais antigos que isto ficam fora da lista. */
const MAX_RESOLVIDOS = 100;

export default async function AvisosPage() {
  const session = await auth();
  if (!session?.user) redirect("/portal/login");

  const select = {
    id: true,
    tipo: true,
    nivel: true,
    titulo: true,
    mensagem: true,
    data: true,
    link: true,
    lidoEm: true,
    resolvidoEm: true,
    equipment: { select: { id: true, productName: true } },
  } as const;

  const [abertosBrutos, resolvidos] = await Promise.all([
    db.customerNotice.findMany({
      where: { ...avisoVisivel(session.user.id), resolvidoEm: null },
      select,
      take: 300,
    }),
    db.customerNotice.findMany({
      where: { ...avisoVisivel(session.user.id), resolvidoEm: { not: null } },
      select,
      orderBy: { resolvidoEm: "desc" },
      take: MAX_RESOLVIDOS,
    }),
  ]);

  const abertos = ordenarAvisos(abertosBrutos);
  const naoLidos = abertos.filter((a) => !a.lidoEm).length;

  return (
    <div className="mx-auto max-w-4xl py-6 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-pili-graphite">
            Avisos
          </h1>
          <p className="mt-1 text-base text-pili-concrete">
            Preventivas, garantia, NR-12 e atendimentos dos seus equipamentos
          </p>
        </div>
        {naoLidos > 0 && <MarcarTodosLidosBotao />}
      </div>

      {/* ---- Em aberto ---- */}
      <section className="mb-10">
        <h2 className="mb-3 font-display text-lg font-bold text-pili-graphite">
          Em aberto
          {abertos.length > 0 && (
            <span className="ml-2 text-sm font-normal text-pili-concrete">
              {abertos.length}
            </span>
          )}
        </h2>

        {abertos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-pili-mist bg-pili-white py-12 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-600" />
            <p className="mt-3 text-sm font-medium text-pili-concrete">
              Nenhum aviso em aberto.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {abertos.map((a) => {
              const nivel = NIVEL_AVISO[a.nivel] ?? NIVEL_AVISO.INFO!;
              return (
                <li
                  key={a.id}
                  className={`rounded-lg border bg-pili-white p-4 sm:p-5 ${
                    a.lidoEm ? "border-pili-mist" : "border-pili-safety/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {!a.lidoEm && (
                      <span
                        className="h-2 w-2 rounded-full bg-pili-safety"
                        aria-label="Não lido"
                      />
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${nivel.cor}`}
                    >
                      {nivel.rotulo}
                    </span>
                    <span className="text-xs uppercase tracking-wide text-pili-concrete">
                      {TIPO_AVISO[a.tipo] ?? a.tipo}
                    </span>
                    <span className="text-xs text-pili-concrete">
                      {formatDate(a.data)}
                    </span>
                  </div>

                  <p className="mt-2 font-medium text-pili-graphite">{a.titulo}</p>
                  {a.mensagem && (
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-pili-concrete">
                      {a.mensagem}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    {a.equipment && (
                      <Link
                        href={`/portal/equipamentos/${a.equipment.id}`}
                        className="text-sm font-medium text-pili-safety hover:text-pili-safety-deep"
                      >
                        {a.equipment.productName}
                      </Link>
                    )}
                    {a.link && (
                      <a
                        href={a.link}
                        target={a.link.startsWith("/") ? undefined : "_blank"}
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-medium text-pili-safety hover:text-pili-safety-deep"
                      >
                        Abrir
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {!a.lidoEm && (
                      <div className="ml-auto">
                        <MarcarLidoBotao id={a.id} />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ---- Resolvidos ---- */}
      <section>
        <h2 className="mb-3 font-display text-lg font-bold text-pili-graphite">
          Resolvidos
        </h2>
        {resolvidos.length === 0 ? (
          <p className="text-sm text-pili-concrete">
            Nenhum aviso resolvido ainda.
          </p>
        ) : (
          <ul className="divide-y divide-pili-mist rounded-lg border border-pili-mist bg-pili-white">
            {resolvidos.map((a) => (
              <li key={a.id} className="flex items-start gap-3 p-4">
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-pili-concrete" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-pili-graphite">
                    {a.titulo}
                  </p>
                  <p className="mt-0.5 text-xs text-pili-concrete">
                    {TIPO_AVISO[a.tipo] ?? a.tipo}
                    {a.equipment && ` · ${a.equipment.productName}`}
                    {a.resolvidoEm && ` · resolvido em ${formatDate(a.resolvidoEm)}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
