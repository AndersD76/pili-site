"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Mail, MessageCircle, Trash2 } from "lucide-react";
import { removerDestinatario } from "@/app/admin/(panel)/campanhas/actions";
import { linkPessoa, linkWhatsapp, preencherTexto } from "@/lib/campanhas";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

interface Pessoa {
  id: string;
  nome: string;
  empresa: string | null;
  cidade: string | null;
  uf: string | null;
  telefone: string | null;
  email: string | null;
  token: string;
  aberturas: number;
  primeiraAbertura: string | null;
  ultimaAbertura: string | null;
  assistiuFim: boolean;
  clicou: boolean;
  aparelho: string | null;
}

const DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

async function copiar(texto: string, aviso: string) {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success(aviso);
  } catch {
    toast.error("Não consegui copiar. Selecione e copie manualmente.");
  }
}

/**
 * Tabela por pessoa: abriu, quando, quantas vezes, se assistiu ate o fim e o
 * aparelho. Os botoes so copiam o texto ou abrem o rascunho do WhatsApp: o
 * envio e sempre feito por quem usa o painel.
 */
export function CampanhaPessoas(props: {
  campanhaId: string;
  siteUrl: string;
  textoWhatsapp: string;
  emailAssunto: string;
  emailCorpo: string;
  pessoas: Pessoa[];
}) {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todas" | "abriram" | "nao">("todas");
  const [pendente, iniciar] = useTransition();

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return props.pessoas.filter((p) => {
      if (filtro === "abriram" && p.aberturas === 0) return false;
      if (filtro === "nao" && p.aberturas > 0) return false;
      if (!q) return true;
      return [p.nome, p.empresa, p.cidade, p.email, p.telefone].some((v) => v?.toLowerCase().includes(q));
    });
  }, [props.pessoas, busca, filtro]);

  if (props.pessoas.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-pili-mist p-10 text-center text-sm text-pili-concrete">
        Ninguém na lista ainda. Cole as pessoas em &quot;Incluir pessoas&quot;, abaixo.
      </div>
    );
  }

  function remover(p: Pessoa) {
    if (!window.confirm(`Tirar ${p.nome} da campanha? O link dela para de registrar.`)) return;
    iniciar(async () => {
      const r = await removerDestinatario(props.campanhaId, p.id);
      if (r.success) router.refresh();
      else toast.error(r.error ?? "Erro ao remover.");
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar nome, empresa, cidade, e-mail..."
          className="max-w-sm"
        />
        {(["todas", "abriram", "nao"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFiltro(f)}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              filtro === f ? "border-pili-iron bg-pili-iron text-pili-white" : "border-pili-mist text-pili-steel hover:text-pili-black"
            }`}
          >
            {f === "todas" ? "Todas" : f === "abriram" ? "Abriram" : "Não abriram"}
          </button>
        ))}
        <span className="text-xs text-pili-concrete">{lista.length} pessoa(s)</span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-pili-mist bg-pili-white">
        <table className="w-full min-w-[980px] text-sm">
          <thead className="bg-pili-fog text-left">
            <tr>
              <th className="px-3 py-3 font-semibold text-pili-black">Pessoa</th>
              <th className="px-3 py-3 font-semibold text-pili-black">Abriu?</th>
              <th className="px-3 py-3 font-semibold text-pili-black">Quando</th>
              <th className="px-3 py-3 text-right font-semibold text-pili-black">Vezes</th>
              <th className="px-3 py-3 font-semibold text-pili-black">Até o fim</th>
              <th className="px-3 py-3 font-semibold text-pili-black">Aparelho</th>
              <th className="px-3 py-3 font-semibold text-pili-black">Enviar</th>
              <th className="px-3 py-3" />
            </tr>
          </thead>
          <tbody>
            {lista.map((p) => {
              const link = linkPessoa(props.siteUrl, p.token);
              const whats = linkWhatsapp(p.telefone, preencherTexto(props.textoWhatsapp, p, link));
              const email = `Assunto: ${preencherTexto(props.emailAssunto, p, link)}\n\n${preencherTexto(props.emailCorpo, p, link)}`;
              const local = [p.cidade, p.uf].filter(Boolean).join("/");
              return (
                <tr key={p.id} className="border-t border-pili-mist align-top">
                  <td className="px-3 py-3">
                    <p className="font-medium text-pili-black">{p.nome}</p>
                    <p className="text-xs text-pili-concrete">
                      {[p.empresa, local].filter(Boolean).join(" · ")}
                    </p>
                    <p className="text-xs text-pili-concrete">{[p.telefone, p.email].filter(Boolean).join(" · ")}</p>
                  </td>
                  <td className="px-3 py-3">
                    {p.aberturas > 0 ? <Badge>Abriu</Badge> : <Badge variant="secondary">Não</Badge>}
                  </td>
                  <td className="px-3 py-3 text-xs text-pili-concrete">
                    {p.primeiraAbertura ? (
                      <>
                        {DATA.format(new Date(p.primeiraAbertura))}
                        {p.ultimaAbertura && p.ultimaAbertura !== p.primeiraAbertura && (
                          <span className="block">última: {DATA.format(new Date(p.ultimaAbertura))}</span>
                        )}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{p.aberturas}</td>
                  <td className="px-3 py-3">
                    {p.assistiuFim ? "Sim" : p.aberturas > 0 ? "Não" : "—"}
                    {p.clicou && <span className="block text-xs text-pili-concrete">clicou em Conhecer</span>}
                  </td>
                  <td className="px-3 py-3 capitalize text-pili-concrete">{p.aparelho ?? "—"}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void copiar(link, "Link copiado.")}
                        className="inline-flex items-center gap-1 rounded-md border border-pili-mist px-2 py-1 text-xs hover:bg-pili-fog"
                      >
                        <Copy className="size-3.5" /> Copiar link
                      </button>
                      {whats ? (
                        <a
                          href={whats}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-pili-mist px-2 py-1 text-xs hover:bg-pili-fog"
                        >
                          <MessageCircle className="size-3.5" /> WhatsApp
                        </a>
                      ) : (
                        <span className="px-2 py-1 text-xs text-pili-cement" title="Sem telefone válido">
                          sem WhatsApp
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void copiar(email, "E-mail copiado (assunto e texto).")}
                        className="inline-flex items-center gap-1 rounded-md border border-pili-mist px-2 py-1 text-xs hover:bg-pili-fog"
                      >
                        <Mail className="size-3.5" /> Copiar e-mail
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      disabled={pendente}
                      onClick={() => remover(p)}
                      aria-label={`Tirar ${p.nome} da campanha`}
                      className="text-pili-cement hover:text-pili-safety"
                    >
                      <Trash2 className="size-4" />
                    </button>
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
