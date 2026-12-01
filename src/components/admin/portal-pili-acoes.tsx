"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Copy, Download, KeyRound, Loader2, RefreshCw } from "lucide-react";
import {
  gerarSenhaProvisoria,
  importarOpdsFinalizadas,
  sincronizarOpdManual,
} from "@/app/admin/(panel)/portal-pili/actions";
import {
  opdManualSchema,
  type OpdManualInput,
} from "@/lib/validators/integracao-portal";
import { SITE_URL } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Resultado de uma sincronização, como aviso na tela. */
function avisarResultado(r: { status: string; motivo: string | null }) {
  if (r.status === "SINCRONIZADA") {
    toast.success("OPD sincronizada no portal do cliente.");
  } else {
    toast.warning(r.motivo ?? "OPD pendente.");
  }
}

/* ---------- sincronizar uma OPD pelo número ---------- */

export function SincronizarOpdForm({ habilitado }: { habilitado: boolean }) {
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<OpdManualInput>({
    resolver: zodResolver(opdManualSchema),
    defaultValues: { numero: "" },
  });

  function enviar(dados: OpdManualInput) {
    startTransition(async () => {
      const r = await sincronizarOpdManual(dados);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      avisarResultado(r);
      reset();
    });
  }

  return (
    <form
      onSubmit={handleSubmit(enviar)}
      className="flex flex-wrap items-start gap-2"
      noValidate
    >
      <div>
        <Input
          {...register("numero")}
          placeholder="Nº da OPD, ex.: 230/2026"
          aria-label="Número da OPD"
          aria-invalid={!!errors.numero}
          className="w-56"
          disabled={!habilitado || isPending}
        />
        {errors.numero && (
          <p className="mt-1 text-xs text-red-600">{errors.numero.message}</p>
        )}
      </div>
      <Button type="submit" disabled={!habilitado || isPending}>
        {isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <RefreshCw className="size-4" />
        )}
        Sincronizar OPD
      </Button>
    </form>
  );
}

/* ---------- importar as já finalizadas ---------- */

export function ImportarFinalizadasBotao({
  habilitado,
}: {
  habilitado: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function importar() {
    startTransition(async () => {
      const r = await importarOpdsFinalizadas();
      if (!r.success) {
        toast.error(r.error);
        return;
      }

      const resumo = `${r.sincronizadas} sincronizada(s), ${r.pendentes} pendente(s), ${r.erros} com erro.`;
      if (r.restantes > 0) {
        toast.info(`${resumo} Faltam ${r.restantes}: clique de novo para continuar.`);
      } else if (r.sincronizadas + r.pendentes + r.erros === 0) {
        toast.info("Nenhuma OPD finalizada nova no Portal.");
      } else {
        toast.success(resumo);
      }
    });
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={importar}
      disabled={!habilitado || isPending}
      title="Traz as OPDs que finalizaram antes da integração existir"
    >
      {isPending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Download className="size-4" />
      )}
      {isPending ? "Importando…" : "Importar OPDs finalizadas"}
    </Button>
  );
}

/* ---------- refazer uma linha ---------- */

export function ResincronizarBotao({
  numero,
  habilitado,
}: {
  numero: string;
  habilitado: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function refazer() {
    startTransition(async () => {
      const r = await sincronizarOpdManual({ numero });
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      avisarResultado(r);
    });
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={refazer}
      disabled={!habilitado || isPending}
    >
      {isPending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <RefreshCw className="size-4" />
      )}
      Sincronizar de novo
    </Button>
  );
}

/* ---------- senha provisória ---------- */

export function GerarSenhaBotao({
  userId,
  nome,
  email,
  jaTemSenha,
}: {
  userId: string;
  nome: string;
  email: string;
  jaTemSenha: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [senha, setSenha] = useState<string | null>(null);

  function gerar() {
    startTransition(async () => {
      const r = await gerarSenhaProvisoria(userId);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      setSenha(r.senha);
    });
  }

  async function copiar() {
    if (!senha) return;
    const texto = `Acesso ao portal do cliente PILI\n${SITE_URL}/portal/login\nE-mail: ${email}\nSenha provisória: ${senha}\nNo primeiro acesso o portal pede uma senha nova.`;
    try {
      await navigator.clipboard.writeText(texto);
      toast.success("Mensagem copiada.");
    } catch {
      toast.error("Não foi possível copiar. Selecione a senha e copie à mão.");
    }
  }

  return (
    <>
      <Button
        type="button"
        variant={jaTemSenha ? "ghost" : "outline"}
        size="sm"
        onClick={gerar}
        disabled={isPending}
      >
        {isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <KeyRound className="size-4" />
        )}
        {jaTemSenha ? "Gerar outra senha" : "Gerar senha provisória"}
      </Button>

      <Dialog open={senha !== null} onOpenChange={(aberto) => !aberto && setSenha(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Senha provisória de {nome}</DialogTitle>
            <DialogDescription>
              Repasse ao cliente agora: ela não aparece de novo. No primeiro
              acesso o portal exige uma senha nova.
            </DialogDescription>
          </DialogHeader>

          <dl className="space-y-3 rounded-lg border border-pili-mist bg-pili-fog p-4 text-sm">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-pili-concrete">
                E-mail de acesso
              </dt>
              <dd className="mt-0.5 text-pili-black">{email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-pili-concrete">
                Senha provisória
              </dt>
              <dd className="mt-0.5 select-all font-mono text-lg tracking-wider text-pili-black">
                {senha}
              </dd>
            </div>
          </dl>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={copiar}>
              <Copy className="size-4" />
              Copiar mensagem para o cliente
            </Button>
            <Button type="button" onClick={() => setSenha(null)}>
              Já repassei
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
