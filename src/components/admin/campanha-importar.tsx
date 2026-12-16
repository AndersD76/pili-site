"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileUp, Loader2 } from "lucide-react";
import { importarDestinatarios } from "@/app/admin/(panel)/campanhas/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/**
 * Inclui pessoas na campanha: colar da planilha (Ctrl+C / Ctrl+V) ou escolher
 * um CSV. Colunas: nome, empresa, cidade, uf, telefone, email (com cabecalho,
 * em qualquer ordem; sem cabecalho, nessa ordem).
 */
export function CampanhaImportar({ campanhaId }: { campanhaId: string }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [pendente, iniciar] = useTransition();
  const arquivo = useRef<HTMLInputElement>(null);

  function importar(conteudo: string) {
    iniciar(async () => {
      const r = await importarDestinatarios(campanhaId, conteudo);
      if (!r.success) {
        toast.error(r.error ?? "Erro ao importar.");
        return;
      }
      toast.success(r.mensagem ?? "Lista importada.");
      setTexto("");
      router.refresh();
    });
  }

  async function lerArquivo(f: File | undefined) {
    if (!f) return;
    const bruto = new Uint8Array(await f.arrayBuffer());
    // CSV do Excel em portugues costuma vir em Windows-1252, nao em UTF-8.
    let conteudo = new TextDecoder("utf-8").decode(bruto);
    if (conteudo.includes("�")) conteudo = new TextDecoder("windows-1252").decode(bruto);
    importar(conteudo);
    if (arquivo.current) arquivo.current.value = "";
  }

  return (
    <div className="space-y-3 rounded-lg border border-pili-mist bg-pili-white p-5">
      <p className="text-sm text-pili-concrete">
        Copie da planilha as colunas <strong>nome, empresa, cidade, uf, telefone, email</strong> (com a
        linha de títulos) e cole aqui, ou escolha um arquivo CSV. Quem já está na lista, pelo mesmo
        e-mail ou telefone, não entra de novo, e o link dessa pessoa não muda.
      </p>
      <Textarea
        rows={6}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder={"nome\tempresa\tcidade\tuf\ttelefone\temail\nJoão da Silva\tCooperativa Exemplo\tCascavel\tPR\t(45) 99999-0000\tjoao@exemplo.com"}
        className="font-mono text-xs"
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={pendente || texto.trim() === ""} onClick={() => importar(texto)}>
          {pendente && <Loader2 className="mr-2 size-4 animate-spin" />}
          Incluir pessoas coladas
        </Button>
        <Button type="button" variant="outline" disabled={pendente} onClick={() => arquivo.current?.click()}>
          <FileUp className="mr-2 size-4" />
          Escolher CSV
        </Button>
        <input
          ref={arquivo}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          className="hidden"
          onChange={(e) => void lerArquivo(e.target.files?.[0])}
        />
      </div>
    </div>
  );
}
