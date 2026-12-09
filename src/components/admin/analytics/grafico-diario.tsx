"use client";

import { useEffect, useRef, useState } from "react";
import type { Dia } from "@/lib/ga4";

const ALTURA = 220;
const MARGEM = { topo: 12, direita: 16, base: 26, esquerda: 44 };

const inteiro = new Intl.NumberFormat("pt-BR");
const diaMes = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const diaCompleto = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});
const comoData = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** Topo do eixo num número redondo: 1, 2, 2,5 ou 5 vezes uma potência de 10. */
function topoRedondo(maximo: number): number {
  if (maximo <= 0) return 4;
  const potencia = 10 ** Math.floor(Math.log10(maximo));
  for (const passo of [1, 2, 2.5, 5, 10]) {
    if (passo * potencia >= maximo) return passo * potencia;
  }
  return 10 * potencia;
}

/**
 * Usuários por dia no período: uma série só, então sem legenda (o título do
 * cartão diz o que é). A linha vertical acompanha o ponteiro e mostra o dia
 * inteiro; o teclado faz o mesmo com as setas. A tabela embaixo tem todos os
 * valores para quem não usa o gráfico.
 */
export function GraficoDiario({ dias }: { dias: Dia[] }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  const [ativo, setAtivo] = useState<number | null>(null);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const observar = new ResizeObserver(([entrada]) => {
      if (entrada) setLargura(Math.floor(entrada.contentRect.width));
    });
    observar.observe(el);
    return () => observar.disconnect();
  }, []);

  const n = dias.length;
  const maximo = Math.max(0, ...dias.map((d) => d.usuarios));
  const topo = topoRedondo(maximo);
  const larguraUtil = Math.max(0, largura - MARGEM.esquerda - MARGEM.direita);
  const alturaUtil = ALTURA - MARGEM.topo - MARGEM.base;
  const x = (i: number) => MARGEM.esquerda + (n <= 1 ? larguraUtil / 2 : (i / (n - 1)) * larguraUtil);
  const y = (v: number) => MARGEM.topo + alturaUtil - (v / topo) * alturaUtil;

  const pontos = dias.map((d, i) => `${x(i).toFixed(1)},${y(d.usuarios).toFixed(1)}`);
  const linha = pontos.length ? `M${pontos.join("L")}` : "";
  const area = pontos.length
    ? `${linha}L${x(n - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`
    : "";

  const marcas = [0, topo / 2, topo];
  // Rótulos de data: todos os dias em 7 dias; senão início, meio e fim.
  const rotulosX = n <= 7 ? dias.map((_, i) => i) : [0, Math.floor((n - 1) / 2), n - 1];

  function aoMover(e: React.PointerEvent<SVGRectElement>) {
    const caixaSvg = e.currentTarget.getBoundingClientRect();
    const relativo = (e.clientX - caixaSvg.left) / Math.max(1, caixaSvg.width);
    setAtivo(Math.min(n - 1, Math.max(0, Math.round(relativo * (n - 1)))));
  }

  function aoTeclar(e: React.KeyboardEvent<SVGRectElement>) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const passo = e.key === "ArrowRight" ? 1 : -1;
      setAtivo((atual) => Math.min(n - 1, Math.max(0, (atual ?? n - 1) + passo)));
    }
    if (e.key === "Escape") setAtivo(null);
  }

  const diaAtivo = ativo !== null ? dias[ativo] : undefined;
  const ultimo = dias[n - 1];

  return (
    <div>
      <div ref={caixa} className="relative" style={{ height: ALTURA }}>
        {largura > 0 && (
          <svg
            width={largura}
            height={ALTURA}
            role="img"
            aria-label={`Usuários por dia, de ${dias[0] ? diaMes.format(comoData(dias[0].data)) : ""} a ${ultimo ? diaMes.format(comoData(ultimo.data)) : ""}. Máximo de ${inteiro.format(maximo)} usuários em um dia.`}
          >
            {marcas.map((m) => (
              <g key={m}>
                <line
                  x1={MARGEM.esquerda}
                  x2={largura - MARGEM.direita}
                  y1={y(m)}
                  y2={y(m)}
                  stroke="var(--pili-mist)"
                  strokeWidth={1}
                />
                <text
                  x={MARGEM.esquerda - 8}
                  y={y(m)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-pili-concrete text-[11px] tabular-nums"
                >
                  {inteiro.format(m)}
                </text>
              </g>
            ))}

            {rotulosX.map((i) => (
              <text
                key={i}
                x={x(i)}
                y={ALTURA - 6}
                textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
                className="fill-pili-concrete text-[11px] tabular-nums"
              >
                {dias[i] ? diaMes.format(comoData(dias[i].data)) : ""}
              </text>
            ))}

            <path d={area} fill="var(--pili-steel)" fillOpacity={0.1} />
            <path
              d={linha}
              fill="none"
              stroke="var(--pili-steel)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {ultimo && ativo === null && (
              <circle
                cx={x(n - 1)}
                cy={y(ultimo.usuarios)}
                r={4}
                fill="var(--pili-steel)"
                stroke="var(--pili-white)"
                strokeWidth={2}
              />
            )}

            {diaAtivo && ativo !== null && (
              <g>
                <line
                  x1={x(ativo)}
                  x2={x(ativo)}
                  y1={MARGEM.topo}
                  y2={y(0)}
                  stroke="var(--pili-cement)"
                  strokeWidth={1}
                />
                <circle
                  cx={x(ativo)}
                  cy={y(diaAtivo.usuarios)}
                  r={5}
                  fill="var(--pili-steel)"
                  stroke="var(--pili-white)"
                  strokeWidth={2}
                />
              </g>
            )}

            <rect
              x={MARGEM.esquerda}
              y={MARGEM.topo}
              width={larguraUtil}
              height={alturaUtil}
              fill="transparent"
              tabIndex={0}
              aria-label="Use as setas para percorrer os dias"
              className="cursor-crosshair outline-none focus-visible:stroke-pili-safety"
              onPointerMove={aoMover}
              onPointerLeave={() => setAtivo(null)}
              onKeyDown={aoTeclar}
              onBlur={() => setAtivo(null)}
            />
          </svg>
        )}

        {diaAtivo && ativo !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 min-w-40 rounded-md border border-pili-mist bg-pili-white px-3 py-2 shadow-md"
            style={{
              left: Math.min(Math.max(0, x(ativo) - 80), Math.max(0, largura - 168)),
            }}
            aria-live="polite"
          >
            <p className="text-lg font-semibold text-pili-black">
              {inteiro.format(diaAtivo.usuarios)}{" "}
              <span className="text-xs font-normal text-pili-concrete">usuários</span>
            </p>
            <p className="text-xs capitalize text-pili-concrete">
              {diaCompleto.format(comoData(diaAtivo.data))}
            </p>
            <p className="mt-1 text-xs text-pili-concrete">
              <span className="font-medium text-pili-black">{inteiro.format(diaAtivo.sessoes)}</span> sessões ·{" "}
              <span className="font-medium text-pili-black">{inteiro.format(diaAtivo.visualizacoes)}</span> visualizações
            </p>
          </div>
        )}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-pili-concrete hover:text-pili-black">
          Ver tabela
        </summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-md border border-pili-mist">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-pili-paper text-xs text-pili-concrete">
              <tr>
                <th className="px-3 py-2 font-medium">Dia</th>
                <th className="px-3 py-2 text-right font-medium">Usuários</th>
                <th className="px-3 py-2 text-right font-medium">Sessões</th>
                <th className="px-3 py-2 text-right font-medium">Visualizações</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {[...dias].reverse().map((d) => (
                <tr key={d.data} className="border-t border-pili-mist">
                  <td className="px-3 py-1.5 capitalize">{diaCompleto.format(comoData(d.data))}</td>
                  <td className="px-3 py-1.5 text-right">{inteiro.format(d.usuarios)}</td>
                  <td className="px-3 py-1.5 text-right">{inteiro.format(d.sessoes)}</td>
                  <td className="px-3 py-1.5 text-right">{inteiro.format(d.visualizacoes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
