/**
 * Ornamentos de Natal do cartao corporativo, em SVG: ramo de pinheiro com
 * luzinhas (cantos da tela), guirlanda em traco fino dourado (capa e fim) e a
 * estrela fina ao lado da marca. Geometria calculada uma vez, aqui no modulo.
 * As luzes piscam so por opacidade (sem filtro): leve no celular.
 */

type P = { x: number; y: number };
/** Arredonda: servidor e navegador podem diferir na ultima casa do seno (erro de hidratacao). */
const r1 = (n: number) => Math.round(n * 10) / 10;
const quad = (a: P, b: P, c: P, t: number): P => ({
  x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * b.x + t ** 2 * c.x,
  y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * b.y + t ** 2 * c.y,
});
const tangente = (a: P, b: P, c: P, t: number) =>
  Math.atan2(2 * (1 - t) * (b.y - a.y) + 2 * t * (c.y - b.y), 2 * (1 - t) * (b.x - a.x) + 2 * t * (c.x - b.x));

// ----------------------------------------------------------------- ramo
const GALHOS: [P, P, P][] = [
  [{ x: 440, y: -10 }, { x: 300, y: 44 }, { x: 140, y: 64 }],
  [{ x: 440, y: 30 }, { x: 345, y: 118 }, { x: 232, y: 176 }],
  [{ x: 440, y: -20 }, { x: 404, y: 96 }, { x: 384, y: 236 }],
  [{ x: 330, y: 40 }, { x: 260, y: 96 }, { x: 190, y: 118 }],
];
const VERDES = ['#1F4D3A', '#2E6B50', '#173D2E', '#3B7A5C'];
const AGULHAS = GALHOS.flatMap(([a, b, c], g) => {
  const linhas: string[] = [];
  for (let t = 0.04; t <= 1; t += 0.03) {
    const p = quad(a, b, c, t);
    const ang = tangente(a, b, c, t);
    const tam = 26 * (1 - 0.45 * t);
    for (const lado of [-1, 1]) {
      const an = ang + lado * 0.75;
      linhas.push(`M${p.x.toFixed(1)} ${p.y.toFixed(1)}l${(Math.cos(an) * tam).toFixed(1)} ${(Math.sin(an) * tam).toFixed(1)}`);
    }
  }
  return linhas.map((d, i) => ({ d, cor: VERDES[(i + g) % VERDES.length]! }));
});
const FIO: [P, P, P] = [{ x: 440, y: 12 }, { x: 290, y: 118 }, { x: 150, y: 76 }];
const LUZINHAS = Array.from({ length: 10 }, (_, i) => {
  const p = quad(...FIO, 0.06 + i * 0.1);
  return { x: r1(p.x), y: r1(p.y) };
});

export function Ramo({ className }: { className?: string }) {
  return (
    <svg viewBox="120 -30 330 290" className={className} aria-hidden>
      <defs>
        <radialGradient id="halo-luz">
          <stop offset="0" stopColor="#FFE3A3" stopOpacity="0.9" />
          <stop offset="1" stopColor="#FFE3A3" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bola-vermelha" cx="0.35" cy="0.3">
          <stop offset="0" stopColor="#FF4A55" /><stop offset="1" stopColor="#9E0410" />
        </radialGradient>
        <radialGradient id="bola-ouro" cx="0.35" cy="0.3">
          <stop offset="0" stopColor="#F6DFA2" /><stop offset="1" stopColor="#A8782A" />
        </radialGradient>
      </defs>
      {GALHOS.map(([a, b, c], i) => (
        <path key={i} d={`M${a.x} ${a.y}Q${b.x} ${b.y} ${c.x} ${c.y}`} stroke="#3A2A1C" strokeWidth={3} fill="none" />
      ))}
      <g strokeWidth={2.4} strokeLinecap="round">
        {AGULHAS.map((n, i) => <path key={i} d={n.d} stroke={n.cor} />)}
      </g>
      {/* bolas penduradas */}
      <line x1={262} y1={58} x2={262} y2={104} stroke="#C9A45C" strokeWidth={1} />
      <circle cx={262} cy={116} r={12} fill="url(#bola-vermelha)" />
      <line x1={330} y1={138} x2={330} y2={170} stroke="#C9A45C" strokeWidth={1} />
      <circle cx={330} cy={180} r={9} fill="url(#bola-ouro)" />
      {/* fio de luzinhas */}
      <path d={`M${FIO[0].x} ${FIO[0].y}Q${FIO[1].x} ${FIO[1].y} ${FIO[2].x} ${FIO[2].y}`} stroke="#2A2A2A" strokeWidth={1} fill="none" />
      {LUZINHAS.map((p, i) => (
        <g key={i} className="luzinha" style={{ animationDelay: `${(i % 4) * 0.45}s` }}>
          <circle cx={p.x} cy={p.y + 3} r={11} fill="url(#halo-luz)" />
          <circle cx={p.x} cy={p.y + 3} r={3} fill={i % 3 === 1 ? '#FF6B6B' : '#FFE9B8'} />
        </g>
      ))}
    </svg>
  );
}

// ----------------------------------------------------------------- guirlanda
const FOLHAS = Array.from({ length: 52 }, (_, k) => {
  const a = (k / 52) * Math.PI * 2;
  const r = 70 + (k % 2 ? 6 : -6);
  const x = Math.cos(a) * r, y = Math.sin(a) * r;
  const giro = (a * 180) / Math.PI + 90 + (k % 2 ? 28 : -28);
  return { x, y, giro };
});
const BAGAS = FOLHAS.filter((_, k) => k % 7 === 3).map(f => ({ x: r1(f.x * 0.93), y: r1(f.y * 0.93) }));

/** Guirlanda em traco fino dourado; o traco se desenha uma vez ao aparecer. */
export function Guirlanda({ className }: { className?: string }) {
  return (
    <svg viewBox="-104 -112 208 216" className={className} aria-hidden>
      <g fill="none" stroke="#D9B46A" strokeWidth={1.1} strokeLinecap="round" className="traco">
        <circle r={70} pathLength={1} strokeOpacity={0.5} />
        {FOLHAS.map((f, i) => (
          <path key={i} pathLength={1} transform={`translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) rotate(${f.giro.toFixed(0)})`}
            d="M0 -11 C5 -5 5 5 0 11 C-5 5 -5 -5 0 -11Z" />
        ))}
        {/* laco vermelho embaixo */}
        <g stroke="#E30613" strokeWidth={1.3}>
          <path pathLength={1} d="M0 72 C-22 58 -30 84 -10 82 Z" />
          <path pathLength={1} d="M0 72 C22 58 30 84 10 82 Z" />
          <path pathLength={1} d="M-3 75 L-14 100 M3 75 L14 100" />
        </g>
        {/* estrela no alto */}
        <path pathLength={1} strokeWidth={1.3}
          d="M0 -104 L3.6 -93 L15 -93 L5.8 -86 L9.4 -75 L0 -82 L-9.4 -75 L-5.8 -86 L-15 -93 L-3.6 -93Z" />
      </g>
      {BAGAS.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r={2.4} fill="#E30613" />)}
    </svg>
  );
}

/** Estrela fina de quatro pontas, ao lado da marca. */
export function EstrelaFina({ className }: { className?: string }) {
  return (
    <svg viewBox="-10 -10 20 20" className={className} aria-hidden>
      <path d="M0 -9 C1 -2 2 -1 9 0 C2 1 1 2 0 9 C-1 2 -2 1 -9 0 C-2 -1 -1 -2 0 -9Z" fill="#D9B46A" />
    </svg>
  );
}
