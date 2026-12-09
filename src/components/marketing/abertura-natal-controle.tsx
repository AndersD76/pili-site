"use client";

import { useEffect, useRef } from "react";
import { DURACAO_ABERTURA_NATAL_MS } from "@/lib/natal";

/** Tempo do esmaecer ao fechar (igual ao `transition` do globals.css). */
const SAIDA_MS = 600;

/**
 * Comportamento da abertura de Natal. A cena vem pronta do servidor e quem a
 * mostra é o `data-natal` que o script do <body> marca no <html>; aqui só
 * ficam o foco, as teclas e o fechamento (botões com `data-natal-fechar`).
 */
export function AberturaNatalControle({
  rotuloId,
  children,
}: {
  rotuloId: string;
  children: React.ReactNode;
}) {
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    const dialogo = caixa.current;
    if (html.dataset.natal !== "mostrar" || !dialogo) return;

    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focaveis = () => Array.from(dialogo.querySelectorAll<HTMLElement>("button, a[href]"));
    focaveis()[0]?.focus({ preventScroll: true });

    const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let saida: number | undefined;

    function fechar() {
      if (html.dataset.natal !== "mostrar") return;
      html.dataset.natal = "saindo";
      saida = window.setTimeout(
        () => {
          delete html.dataset.natal;
          anterior?.focus({ preventScroll: true });
        },
        semMovimento ? 0 : SAIDA_MS,
      );
    }

    // A cena começa na primeira pintura, antes do JavaScript. O relógio da
    // animação de saída (globals.css) diz quanto tempo ela já está na tela.
    const relogio = dialogo.getAnimations?.()[0]?.currentTime;
    const decorrido = typeof relogio === "number" ? relogio : 0;
    const automatico = window.setTimeout(
      fechar,
      Math.max(0, DURACAO_ABERTURA_NATAL_MS - decorrido),
    );

    function tecla(e: KeyboardEvent) {
      if (html.dataset.natal !== "mostrar") return;
      if (e.key === "Escape") {
        e.preventDefault();
        fechar();
        return;
      }
      if (e.key !== "Tab") return;
      const lista = focaveis();
      const primeiro = lista[0];
      const ultimo = lista[lista.length - 1];
      if (!primeiro || !ultimo) return;
      if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
      } else if (!dialogo?.contains(document.activeElement)) {
        e.preventDefault();
        primeiro.focus();
      }
    }

    function clique(e: MouseEvent) {
      if (e.target instanceof Element && e.target.closest("[data-natal-fechar]")) fechar();
    }

    document.addEventListener("keydown", tecla);
    dialogo.addEventListener("click", clique);
    return () => {
      window.clearTimeout(automatico);
      window.clearTimeout(saida);
      document.removeEventListener("keydown", tecla);
      dialogo.removeEventListener("click", clique);
    };
  }, []);

  return (
    <div
      ref={caixa}
      role="dialog"
      aria-modal="true"
      aria-labelledby={rotuloId}
      className="abertura-natal fixed inset-0 z-[100] flex-col overflow-hidden bg-pili-graphite text-pili-white"
    >
      {children}
    </div>
  );
}
