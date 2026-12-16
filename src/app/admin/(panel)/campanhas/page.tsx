import Link from "next/link";
import { Plus } from "lucide-react";
import { requireRole } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { garantirCampanhaNatal, totaisPorCampanha } from "@/lib/campanhas-db";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Campanhas" };
export const dynamic = "force-dynamic";

function pct(parte: number, todo: number) {
  return todo > 0 ? ` (${Math.round((100 * parte) / todo)}%)` : "";
}

export default async function CampanhasPage() {
  await requireRole("ADMIN", "COMERCIAL");
  await garantirCampanhaNatal();

  const [campanhas, totais] = await Promise.all([
    db.campanha.findMany({ orderBy: { createdAt: "desc" } }),
    totaisPorCampanha(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-pili-black">Campanhas</h1>
          <p className="mt-1 text-sm text-pili-concrete">
            Cada pessoa da lista recebe um link próprio. O site registra quem abriu, quando e
            se assistiu até o fim. O link geral, sem nome, só é contado.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/campanhas/nova">
            <Plus className="mr-2 size-4" />
            Nova campanha
          </Link>
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-pili-mist bg-pili-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-pili-fog text-left">
            <tr>
              <th className="px-4 py-3 font-semibold text-pili-black">Campanha</th>
              <th className="px-4 py-3 font-semibold text-pili-black">Página</th>
              <th className="px-4 py-3 text-right font-semibold text-pili-black">Pessoas</th>
              <th className="px-4 py-3 text-right font-semibold text-pili-black">Abriram</th>
              <th className="px-4 py-3 text-right font-semibold text-pili-black">Até o fim</th>
              <th className="px-4 py-3 text-right font-semibold text-pili-black">Link geral</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {campanhas.map((c) => {
              const t = totais.get(c.id);
              const n = t?.destinatarios ?? 0;
              return (
                <tr key={c.id} className="border-t border-pili-mist">
                  <td className="px-4 py-3">
                    <span className="font-medium text-pili-black">{c.nome}</span>
                    {!c.ativa && <Badge variant="secondary" className="ml-2">Desligada</Badge>}
                  </td>
                  <td className="px-4 py-3 text-pili-concrete">{c.paginaDestino}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{n}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {t?.abriram ?? 0}
                    <span className="text-pili-concrete">{pct(t?.abriram ?? 0, n)}</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {t?.assistiramFim ?? 0}
                    <span className="text-pili-concrete">{pct(t?.assistiramFim ?? 0, n)}</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-pili-concrete">
                    {t?.anonimasAbriu ?? 0} aberturas
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/campanhas/${c.id}`}
                      className="text-pili-steel underline underline-offset-2 hover:text-pili-black"
                    >
                      Abrir
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
