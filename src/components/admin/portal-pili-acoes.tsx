"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Copy, Loader2, Mail, RefreshCw } from "lucide-react";
import {
  enviarAcesso,
  sincronizarTudo,
  sincronizarUm,
} from "@/app/admin/(panel)/portal-pili/actions";
import { SITE_URL } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/* ---------- sincronizar tudo ---------- */

export function SincronizarTudoBotao({ habilitado }: { habilitado: boolean }) {
  const [isPending, startTransition] = useTransition();
  // Mantém o início da rodada entre cliques: quem já foi feito é pulado.
  const inicio = useRef<string | null>(null);

  function sincronizar() {
    startTransition(async () => {
      const r = await sincronizarTudo(inicio.current);
      if (!r.success) {
        toast.error(r.error);
        return;
      }

      const resumo = `${r.sincronizados} sincronizado(s), ${r.removidos} oculto(s), ${r.pendentes} pendente(s), ${r.erros} com erro.`;
      if (r.restantes > 0) {
        inicio.current = r.inicio;
        toast.info(`${resumo} Faltam ${r.restantes}: clique de novo para continuar.`);
      } else {
        inicio.current = null;
        toast.success(
          r.sincronizados + r.removidos + r.pendentes + r.erros === 0
            ? "Nenhum equipamento entregue no Portal."
            : resumo,
        );
      }
    });
  }

  return (
    <Button
      type="button"
      onClick={sincronizar}
      disabled={!habilitado || isPending}
      className="w-full sm:w-auto"
    >
      {isPending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <RefreshCw className="size-4" />
      )}
      {isPending ? "Sincronizando…" : "Sincronizar tudo"}
    </Button>
  );
}

/* ---------- sincronizar um ---------- */

export function SincronizarBotao({
  codigo,
  habilitado,
}: {
  codigo: string;
  habilitado: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function sincronizar() {
    startTransition(async () => {
      const r = await sincronizarUm(codigo);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      if (r.status === "SINCRONIZADA") {
        toast.success(`${codigo} sincronizado.`);
      } else {
        toast.warning(r.motivo ?? `${codigo}: ${r.status.toLowerCase()}.`);
      }
    });
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={sincronizar}
      disabled={!habilitado || isPending}
    >
      {isPending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <RefreshCw className="size-4" />
      )}
      Sincronizar
    </Button>
  );
}

/* ---------- enviar acesso ---------- */

export function EnviarAcessoBotao({
  userId,
  nome,
  jaEnviado,
}: {
  userId: string;
  nome: string;
  jaEnviado: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [manual, setManual] = useState<{ email: string; senha: string } | null>(
    null,
  );

  function enviar() {
    startTransition(async () => {
      const r = await enviarAcesso(userId);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      if (r.emailEnviado) {
        toast.success(`Acesso enviado para ${r.email}.`);
      } else if (r.senha) {
        setManual({ email: r.email, senha: r.senha });
      }
    });
  }

  async function copiar() {
    if (!manual) return;
    const texto = `Acesso ao portal do cliente PILI\n${SITE_URL}/portal/login\nE-mail: ${manual.email}\nSenha provisória: ${manual.senha}\nNo primeiro acesso o portal pede uma senha nova.`;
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
        variant={jaEnviado ? "ghost" : "outline"}
        size="sm"
        onClick={enviar}
        disabled={isPending}
      >
        {isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Mail className="size-4" />
        )}
        {jaEnviado ? "Reenviar acesso" : "Enviar acesso"}
      </Button>

      <Dialog open={manual !== null} onOpenChange={(aberto) => !aberto && setManual(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Acesso de {nome}</DialogTitle>
            <DialogDescription>
              O e-mail não foi enviado (envio de e-mail não configurado no
              site ou recusado). Repasse agora ao cliente: a senha não aparece
              de novo. No primeiro acesso o portal exige uma senha nova.
            </DialogDescription>
          </DialogHeader>

          <dl className="space-y-3 rounded-lg border border-pili-mist bg-pili-paper p-4 text-sm">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-pili-concrete">
                E-mail de acesso
              </dt>
              <dd className="mt-0.5 break-all text-pili-black">{manual?.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-pili-concrete">
                Senha provisória
              </dt>
              <dd className="mt-0.5 select-all font-mono text-lg tracking-wider text-pili-black">
                {manual?.senha}
              </dd>
            </div>
          </dl>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={copiar}>
              <Copy className="size-4" />
              Copiar mensagem para o cliente
            </Button>
            <Button type="button" onClick={() => setManual(null)}>
              Já repassei
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
