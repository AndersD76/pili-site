"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Check, CheckCheck, Loader2 } from "lucide-react";
import {
  marcarAvisoLido,
  marcarTodosLidos,
} from "@/app/portal/(dashboard)/avisos/actions";
import { Button } from "@/components/ui/button";

export function MarcarLidoBotao({ id }: { id: string }) {
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const r = await marcarAvisoLido(id);
          if (!r.success) toast.error(r.error ?? "Erro ao marcar o aviso.");
        })
      }
    >
      {isPending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Check className="size-4" />
      )}
      Marcar como lido
    </Button>
  );
}

export function MarcarTodosLidosBotao() {
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="outline"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const r = await marcarTodosLidos();
          if (!r.success) toast.error(r.error ?? "Erro ao marcar os avisos.");
        })
      }
    >
      {isPending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <CheckCheck className="size-4" />
      )}
      Marcar todos como lidos
    </Button>
  );
}
