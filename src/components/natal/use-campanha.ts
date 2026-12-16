"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Registra os eventos de campanha da pagina (ver src/lib/campanhas.ts):
 * - abriu: a capa carregou;
 * - iniciou: a pessoa tocou para abrir;
 * - assistiu_fim: chegou a tela final;
 * - clicou_conhecer: devolvido por `clicouConhecer`, para o link "Conhecer a PILI".
 *
 * Cada evento vai uma vez por visita. O token vem do ?c= do link /c/<token> e
 * fica guardado na sessao, para "ver de novo" e recarregar continuarem na
 * mesma pessoa. Falha de rede e ignorada: o cartao nunca para por causa disso.
 */
type Etapa = "capa" | "cena" | "fim";
type Tipo = "abriu" | "iniciou" | "assistiu_fim" | "clicou_conhecer";

const CHAVE = "pili:campanha:c";

function tokenDaVisita(): string | null {
  try {
    const c = new URLSearchParams(window.location.search).get("c");
    if (c && /^[0-9A-Za-z]{8,32}$/.test(c)) {
      sessionStorage.setItem(CHAVE, c);
      return c;
    }
    return sessionStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}

function enviar(tipo: Tipo, c: string | null) {
  const corpo = JSON.stringify({ tipo, pagina: window.location.pathname, ...(c ? { c } : {}) });
  try {
    // sendBeacon sobrevive a troca de pagina (o clique em "Conhecer a PILI").
    if (navigator.sendBeacon?.("/api/campanha/evento", new Blob([corpo], { type: "application/json" }))) return;
  } catch { /* cai no fetch */ }
  void fetch("/api/campanha/evento", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: corpo,
    keepalive: true,
  }).catch(() => {});
}

export function useCampanha(etapa: Etapa) {
  const enviados = useRef(new Set<Tipo>());
  const token = useRef<string | null>(null);

  const registrar = useCallback((tipo: Tipo) => {
    if (enviados.current.has(tipo)) return;
    enviados.current.add(tipo);
    enviar(tipo, token.current);
  }, []);

  useEffect(() => {
    token.current = tokenDaVisita();
    registrar("abriu");
  }, [registrar]);

  useEffect(() => {
    if (etapa === "cena") registrar("iniciou");
    if (etapa === "fim") registrar("assistiu_fim");
  }, [etapa, registrar]);

  const clicouConhecer = useCallback(() => registrar("clicou_conhecer"), [registrar]);
  return { clicouConhecer };
}
