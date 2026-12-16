"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  atualizarCampanha,
  criarCampanha,
  type CampanhaInput,
} from "@/app/admin/(panel)/campanhas/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/**
 * Cadastro da campanha: nome, pagina e os textos de WhatsApp e e-mail.
 * `id` ausente = criacao. Os textos aceitam {nome}, {empresa}, {cidade},
 * {uf} e {link}.
 */
export function CampanhaForm({ id, initial }: { id?: string; initial: CampanhaInput }) {
  const router = useRouter();
  const [dados, setDados] = useState(initial);
  const [pendente, iniciar] = useTransition();

  const campo = <K extends keyof CampanhaInput>(k: K) => (v: CampanhaInput[K]) => setDados((d) => ({ ...d, [k]: v }));

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const r = id ? await atualizarCampanha(id, dados) : await criarCampanha(dados);
      if (!r.success) {
        toast.error(r.error ?? "Erro ao salvar.");
        return;
      }
      toast.success("Campanha salva.");
      if (!id && r.id) router.push(`/admin/campanhas/${r.id}`);
      else router.refresh();
    });
  }

  return (
    <form onSubmit={salvar} className="space-y-5 rounded-lg border border-pili-mist bg-pili-white p-5">
      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="nome">Nome</Label>
          <Input id="nome" value={dados.nome} onChange={(e) => campo("nome")(e.target.value)} placeholder="Natal 2026" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="slug">Identificador</Label>
          <Input id="slug" value={dados.slug} onChange={(e) => campo("slug")(e.target.value)} placeholder="natal-2026" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pagina">Página de destino</Label>
          <Input id="pagina" value={dados.paginaDestino} onChange={(e) => campo("paginaDestino")(e.target.value)} placeholder="/natal/animado" />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm text-pili-black">
        <input type="checkbox" checked={dados.ativa} onChange={(e) => campo("ativa")(e.target.checked)} />
        Campanha ligada (desligada, os links levam à página inicial e nada é registrado)
      </label>

      <p className="text-xs text-pili-concrete">
        Nos textos, use {"{nome}"}, {"{empresa}"}, {"{cidade}"}, {"{uf}"} e {"{link}"}. O que faltar no
        cadastro da pessoa sai em branco.
      </p>

      <div className="space-y-1.5">
        <Label htmlFor="whats">Texto do WhatsApp</Label>
        <Textarea id="whats" rows={6} value={dados.textoWhatsapp} onChange={(e) => campo("textoWhatsapp")(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="assunto">Assunto do e-mail</Label>
        <Input id="assunto" value={dados.emailAssunto} onChange={(e) => campo("emailAssunto")(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="corpo">Corpo do e-mail</Label>
        <Textarea id="corpo" rows={12} value={dados.emailCorpo} onChange={(e) => campo("emailCorpo")(e.target.value)} />
      </div>

      <Button type="submit" disabled={pendente}>
        {pendente && <Loader2 className="mr-2 size-4 animate-spin" />}
        {id ? "Salvar" : "Criar campanha"}
      </Button>
    </form>
  );
}
