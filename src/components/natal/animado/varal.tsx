/**
 * Varal de luzes no alto do cartao animado, de ponta a ponta, com as lampadas
 * piscando (so opacidade) e bolas de Natal penduradas nas pontas (as bolas so
 * na tela larga; no celular atrapalhariam o texto).
 * O desenho tem 1440 de largura e corta as pontas em telas mais estreitas,
 * sem deformar as lampadas.
 */
const VAOS = 7;
const LARG = 1440 / VAOS;
const CORES = ['#FFD45C', '#1F7A4D', '#FFFFFF', '#F5C400', '#7CE0A3', '#FFF4C2'];

const LAMPADAS = Array.from({ length: VAOS }, (_, v) => {
  const x0 = v * LARG;
  return Array.from({ length: 5 }, (_, k) => {
    const t = (k + 0.5) / 5;
    // ponto na curva Q (x0,6) (x0+LARG/2, 70) (x0+LARG, 6)
    const x = x0 + LARG * t;
    const y = (1 - t) ** 2 * 6 + 2 * (1 - t) * t * 70 + t ** 2 * 6;
    const ang = Math.atan2(2 * (1 - t) * 64 + 2 * t * -64, LARG) * (180 / Math.PI);
    return { x, y, ang, cor: CORES[(v * 5 + k) % CORES.length]! };
  });
}).flat();

export function Varal({ className, bolas }: { className?: string; bolas?: string }) {
  return (
    <>
      <svg viewBox="0 0 1440 96" preserveAspectRatio="xMidYMin slice" className={className} aria-hidden>
        <path d={Array.from({ length: VAOS }, (_, v) => `M${v * LARG} 6 Q${v * LARG + LARG / 2} 70 ${(v + 1) * LARG} 6`).join(' ')}
          stroke="#2B2F36" strokeWidth={2} fill="none" />
        {LAMPADAS.map((l, i) => (
          <g key={i} transform={`translate(${l.x.toFixed(1)} ${l.y.toFixed(1)}) rotate(${l.ang.toFixed(1)})`}>
            <rect x={-3.5} y={-1} width={7} height={6} rx={1} fill="#3A3D42" />
            <ellipse className="lampada" cx={0} cy={14} rx={6.5} ry={10} fill={l.cor}
              style={{ animationDelay: `${(i % 3) * 0.4}s` }} />
          </g>
        ))}
      </svg>
      <svg viewBox="0 0 160 220" className={bolas} aria-hidden>
        <defs>
          <radialGradient id="bola-a" cx="0.35" cy="0.3"><stop offset="0" stopColor="#FFF1B0" /><stop offset="1" stopColor="#C99A00" /></radialGradient>
          <radialGradient id="bola-b" cx="0.35" cy="0.3"><stop offset="0" stopColor="#58C08A" /><stop offset="1" stopColor="#0F5132" /></radialGradient>
          <radialGradient id="bola-c" cx="0.35" cy="0.3"><stop offset="0" stopColor="#FFFFFF" /><stop offset="1" stopColor="#C9D6E2" /></radialGradient>
        </defs>
        {[
          { x: 30, fio: 120, r: 22, g: 'bola-a' },
          { x: 82, fio: 70, r: 17, g: 'bola-b' },
          { x: 130, fio: 150, r: 20, g: 'bola-c' },
        ].map((b, i) => (
          <g key={i} className="balanca" style={{ transformOrigin: `${b.x}px 0px`, animationDelay: `${i * 0.6}s` }}>
            <line x1={b.x} y1={0} x2={b.x} y2={b.fio} stroke="#F5C400" strokeWidth={1.5} />
            <rect x={b.x - 6} y={b.fio - 2} width={12} height={8} rx={2} fill="#D4A800" />
            <circle cx={b.x} cy={b.fio + 6 + b.r} r={b.r} fill={`url(#${b.g})`} />
            <path d={`M${b.x - b.r * 0.55} ${b.fio + 6 + b.r * 0.6} Q${b.x} ${b.fio + 6 + b.r * 0.9} ${b.x + b.r * 0.55} ${b.fio + 6 + b.r * 0.6}`}
              stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={2} fill="none" />
          </g>
        ))}
      </svg>
    </>
  );
}
