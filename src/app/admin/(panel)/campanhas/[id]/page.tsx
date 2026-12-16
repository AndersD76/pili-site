import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { requireRole } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/constants";
import { pessoasDaCampanha, totaisPorCampanha } from "@/lib/campanhas-db";
import { CampanhaForm } from "@/components/admin/campanha-form";
import { CampanhaImportar } from "@/components/admin/campanha-importar";
import { CampanhaPessoas } from "@/components/admin/campanha-pessoas";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Campanha" };
export const dynamic = "force-dynamic";

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: number; detalhe?: string }) {
  return (
    <div className="rounded-lg border border-pili-mist bg-pili-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-pili-concrete">{rotulo}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums text-pili-black">{valor}</p>
      {detalhe && <p className="text-xs text-pili-concrete">{detalhe}</p>}
    </div>
  );
}

export default async function CampanhaPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("ADMIN", "COMERCIAL");
  const { id } = await params;

  const campanha = await db.campanha.findUnique({ where: { id } });
  if (!campanha) notFound();

  const [pessoas, totais] = await Promise.all([pessoasDaCampanha(id), totaisPorCampanha()]);
  const t = totais.get(id);
  const n = pessoas.length;
  const pct = (x: number) => (n > 0 ? `${Math.round((100 * x) / n)}% da lista` : undefined);
  const linkGeral = `${SITE_URL.replace(/\/+$/, "")}${campanha.paginaDestino}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin/campanhas" className="inline-flex items-center gap-1 text-sm text-pili-steel hover:text-pili-black">
            <ArrowLeft className="size-4" /> Campanhas
          </Link>
          <h1 className="mt-1 font-display text-2xl font-bold text-pili-black">{campanha.nome}</h1>
          <p className="mt-1 text-sm text-pili-concrete">
            Link geral, sem nome (só contado): <span className="font-mono text-pili-black">{linkGeral}</span>
          </p>
        </div>
        <Button asChild variant="outline">
          <a href={`/api/admin/campanhas/${id}/csv`}>
            <Download className="mr-2 size-4" />
            Exportar CSV
          </a>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Numero rotulo="Pessoas na lista" valor={n} />
        <Numero rotulo="Abriram" valor={t?.abriram ?? 0} detalhe={pct(t?.abriram ?? 0)} />
        <Numero rotulo="Assistiram até o fim" valor={t?.assistiramFim ?? 0} detalhe={pct(t?.assistiramFim ?? 0)} />
        <Numero rotulo="Clicaram em Conhecer a PILI" valor={t?.clicaram ?? 0} />
        <Numero
          rotulo="Link geral"
          valor={t?.anonimasAbriu ?? 0}
          detalhe={`aberturas; ${t?.anonimasFim ?? 0} até o fim`}
        />
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-pili-black">Pessoas</h2>
        <CampanhaPessoas
          campanhaId={id}
          siteUrl={SITE_URL}
          textoWhatsapp={campanha.textoWhatsapp}
          emailAssunto={campanha.emailAssunto}
          emailCorpo={campanha.emailCorpo}
          pessoas={pessoas.map((p) => ({
            ...p,
            primeiraAbertura: p.primeiraAbertura?.toISOString() ?? null,
            ultimaAbertura: p.ultimaAbertura?.toISOString() ?? null,
          }))}
        />
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-pili-black">Incluir pessoas</h2>
        <CampanhaImportar campanhaId={id} />
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-pili-black">Campanha e textos</h2>
        <CampanhaForm
          id={id}
          initial={{
            nome: campanha.nome,
            slug: campanha.slug,
            paginaDestino: campanha.paginaDestino,
            ativa: campanha.ativa,
            textoWhatsapp: campanha.textoWhatsapp,
            emailAssunto: campanha.emailAssunto,
            emailCorpo: campanha.emailCorpo,
          }}
        />
      </section>
    </div>
  );
}
