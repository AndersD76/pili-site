import type { CSSProperties } from "react";

/**
 * Árvore de Natal desenhada como uma treliça de aço: banzos, travamento em X,
 * placa de base e chumbadores. Cada barra se desenha de baixo para cima (o
 * atraso vai em `--d`), as luzes acendem em sequência e a estrela fecha a
 * estrutura no topo. A animação mora no globals.css (classes `natal-*`).
 */

const TOPO = { x: 120, y: 46 };
const BASE_Y = 272;
const MEIA_BASE = 92;
const NIVEIS = 5;

const nivelY = (i: number) => TOPO.y + ((BASE_Y - TOPO.y) * i) / NIVEIS;
const meiaLargura = (y: number) => ((y - TOPO.y) / (BASE_Y - TOPO.y)) * MEIA_BASE;
const esquerda = (y: number) => TOPO.x - meiaLargura(y);
const direita = (y: number) => TOPO.x + meiaLargura(y);
const r = (n: number) => Math.round(n * 10) / 10;

const atraso = (s: number) => ({ "--d": `${s}s` }) as CSSProperties;

/** Atraso de desenho do nível `i` (1 = logo abaixo do topo, 5 = base). */
const atrasoNivel = (i: number) => 0.45 + (NIVEIS - i) * 0.22;

interface Barra {
  d: string;
  atraso: number;
  tipo: "banzo" | "travamento";
}

function barras(): Barra[] {
  const lista: Barra[] = [
    // Banzos externos, desenhados da base até o topo.
    { d: `M${esquerda(BASE_Y)} ${BASE_Y}L${TOPO.x} ${TOPO.y}`, atraso: 0.4, tipo: "banzo" },
    { d: `M${direita(BASE_Y)} ${BASE_Y}L${TOPO.x} ${TOPO.y}`, atraso: 0.4, tipo: "banzo" },
    // Montante central do painel do topo.
    { d: `M${TOPO.x} ${r(nivelY(1))}L${TOPO.x} ${TOPO.y}`, atraso: 1.5, tipo: "travamento" },
  ];
  for (let i = NIVEIS; i >= 1; i--) {
    const y = r(nivelY(i));
    lista.push({
      d: `M${r(esquerda(y))} ${y}L${r(direita(y))} ${y}`,
      atraso: atrasoNivel(i),
      tipo: i === NIVEIS ? "banzo" : "travamento",
    });
    if (i < NIVEIS) {
      const yb = r(nivelY(i + 1));
      const a = atrasoNivel(i) - 0.08;
      lista.push(
        { d: `M${r(esquerda(yb))} ${yb}L${r(direita(y))} ${y}`, atraso: a, tipo: "travamento" },
        { d: `M${r(direita(yb))} ${yb}L${r(esquerda(y))} ${y}`, atraso: a, tipo: "travamento" },
      );
    }
  }
  return lista;
}

/** Nós dos banzos (onde ficariam as chapas de ligação). */
function nos() {
  const lista: { x: number; y: number; atraso: number }[] = [];
  for (let i = 1; i <= NIVEIS; i++) {
    const y = r(nivelY(i));
    lista.push(
      { x: r(esquerda(y)), y, atraso: atrasoNivel(i) + 0.2 },
      { x: r(direita(y)), y, atraso: atrasoNivel(i) + 0.2 },
    );
  }
  return lista;
}

const COR_LUZ = ["text-pili-equipment", "text-pili-safety-bright", "text-pili-equipment", "text-pili-white"];

const quantasLuzes = (y0: number) =>
  Math.max(3, Math.round((direita(y0 + 18) - esquerda(y0) - 4) / 17));

/** Festões: curvas que caem da esquerda para a direita, com lâmpadas ao longo. */
function festoes() {
  const inicios = [98, 142, 186, 228];
  // As luzes acendem de baixo para cima, subindo até a estrela.
  const total = inicios.reduce((s, y0) => s + quantasLuzes(y0), 0);
  let ordem = total;
  return inicios.map((y0) => {
    const y2 = y0 + 18;
    const p0 = { x: esquerda(y0) + 2, y: y0 };
    const p2 = { x: direita(y2) - 2, y: y2 };
    const p1 = { x: (p0.x + p2.x) / 2, y: (p0.y + p2.y) / 2 + 22 };
    const n = quantasLuzes(y0);
    ordem -= n;
    const base = ordem;
    const luzes = Array.from({ length: n }, (_, k) => {
      const t = (k + 0.5) / n;
      const u = 1 - t;
      return {
        x: r(u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x),
        y: r(u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y),
        cor: COR_LUZ[(base + k) % COR_LUZ.length]!,
        ordem: base + (n - 1 - k),
      };
    });
    return {
      d: `M${r(p0.x)} ${r(p0.y)}Q${r(p1.x)} ${r(p1.y)} ${r(p2.x)} ${r(p2.y)}`,
      luzes,
    };
  });
}

function pontasDaEstrela(cx: number, cy: number, externo: number, interno: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const raio = i % 2 === 0 ? externo : interno;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${r(cx + raio * Math.cos(ang))},${r(cy + raio * Math.sin(ang))}`;
  }).join(" ");
}

const ESTRELA = { x: TOPO.x, y: TOPO.y - 10 };
/** As luzes acendem depois que a estrutura termina de subir. */
const ACENDE = 1.85;

export function ArvoreTrelica({ className }: { className?: string }) {
  const lista = festoes();
  const chumbadores = [-34, -18, 18, 34];

  return (
    <svg
      viewBox="0 0 240 320"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* Chão: linha de piso com hachura, como num desenho técnico. */}
      <g className="natal-surge" style={atraso(0.15)}>
        <path d="M44 298H196" className="stroke-pili-cement" strokeWidth="0.9" />
        {Array.from({ length: 19 }, (_, i) => {
          const x = 50 + i * 8;
          return (
            <path
              key={x}
              d={`M${x} 298l-6 7`}
              className="stroke-pili-iron"
              strokeWidth="0.8"
            />
          );
        })}
      </g>

      {/* Tronco: pilar com placa de base e chumbadores. */}
      <path
        d={`M110 ${BASE_Y}V292M130 ${BASE_Y}V292M98 292H142V298H98Z`}
        pathLength={1}
        className="natal-traco fill-none stroke-pili-cement"
        strokeWidth="1.2"
        style={atraso(0.2)}
      />
      {chumbadores.map((dx) => (
        <circle
          key={dx}
          cx={TOPO.x + dx / 2.2}
          cy={295}
          r={1.1}
          className="natal-surge fill-pili-cement"
          style={atraso(0.5)}
        />
      ))}

      {/* Treliça. */}
      {barras().map((b) => (
        <path
          key={b.d}
          d={b.d}
          pathLength={1}
          className={
            b.tipo === "banzo"
              ? "natal-traco fill-none stroke-pili-white"
              : "natal-traco fill-none stroke-pili-cement"
          }
          strokeWidth={b.tipo === "banzo" ? 1.7 : 0.9}
          strokeLinecap="round"
          style={atraso(b.atraso)}
        />
      ))}
      {nos().map((n) => (
        <rect
          key={`${n.x}-${n.y}`}
          x={n.x - 2.2}
          y={n.y - 2.2}
          width={4.4}
          height={4.4}
          rx={0.6}
          className="natal-surge fill-pili-graphite stroke-pili-white"
          strokeWidth="0.8"
          style={atraso(n.atraso)}
        />
      ))}

      {/* Festões e lâmpadas. */}
      {lista.map((f, i) => (
        <path
          key={f.d}
          d={f.d}
          pathLength={1}
          className="natal-traco fill-none stroke-pili-mist/50"
          strokeWidth="0.8"
          style={atraso(ACENDE - 0.25 + i * 0.12)}
        />
      ))}
      {lista.flatMap((f) =>
        f.luzes.map((l) => (
          <g
            key={`${l.x}-${l.y}`}
            className={`natal-luz ${l.cor}`}
            style={
              {
                "--d": `${ACENDE + l.ordem * 0.045}s`,
                "--p": `${1.8 + (l.ordem % 5) * 0.35}s`,
              } as CSSProperties
            }
          >
            <circle cx={l.x} cy={l.y} r={6.5} fill="currentColor" opacity={0.2} />
            <circle cx={l.x} cy={l.y} r={2.7} fill="currentColor" />
          </g>
        )),
      )}

      {/* Estrela: anel de brilho e a estrela vermelha fechando o topo. */}
      <circle
        cx={ESTRELA.x}
        cy={ESTRELA.y}
        r={13}
        className="natal-anel fill-none stroke-pili-safety-bright"
        strokeWidth="1.2"
      />
      <polygon
        points={pontasDaEstrela(ESTRELA.x, ESTRELA.y, 15, 6.3)}
        className="natal-estrela fill-pili-safety stroke-pili-safety-bright"
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}
