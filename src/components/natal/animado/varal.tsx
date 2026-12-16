/**
 * Varal de luzes no alto do cartao animado, de ponta a ponta, com as lampadas
 * piscando (so opacidade, halo junto) e bolas de Natal penduradas nas pontas
 * (as bolas so na tela larga; no celular atrapalhariam o texto).
 * O desenho tem 1440 de largura e corta as pontas em telas mais estreitas,
 * sem deformar as lampadas.
 * Mesmo idioma do palco: flat, contorno escuro unico, brilho especular.
 */
const VAOS = 7;
const LARG = 1440 / VAOS;
const CORES = ['#FFD45C', '#2E9160', '#FFFFFF', '#F5C400', '#7CE0A3', '#FF6B6B'];
const TINTA = '#2A1A10';

const LAMPADAS = Array.from({ length: VAOS }, (_, v) => {
  const x0 = v * LARG;
  return Array.from({ length: 5 }, (_, k) => {
    const t = (k + 0.5) / 5;
    // ponto na curva Q (x0,6) (x0+LARG/2, 70) (x0+LARG, 6)
    const x = x0 + LARG * t;
    const y = (1 - t) ** 2 * 6 + 2 * (1 - t) * t * 70 + t ** 2 * 6;
    const ang = Math.atan2(2 * (1 - t) * 64 + 2 * t * -64, LARG) * (180 / Math.PI);
    return { x, y, ang, cor: (v * 5 + k) % CORES.length };
  });
}).flat();

const FIO = Array.from({ length: VAOS }, (_, v) => `M${v * LARG} 6 Q${v * LARG + LARG / 2} 70 ${(v + 1) * LARG} 6`).join(' ');

export function Varal({ className, bolas }: { className?: string; bolas?: string }) {
  return (
    <>
      <svg viewBox="0 0 1440 96" preserveAspectRatio="xMidYMin slice" className={className} aria-hidden>
        <defs>
          {CORES.map((c, i) => (
            <radialGradient key={i} id={`vr-halo-${i}`}>
              <stop offset="0" stopColor={c} stopOpacity="0.7" /><stop offset="1" stopColor={c} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>
        <path d={FIO} stroke="#0F2A1C" strokeWidth={2.4} fill="none" />
        <path d={FIO} stroke="#2E5A40" strokeWidth={1} strokeDasharray="3 4" fill="none" />
        {LAMPADAS.map((l, i) => (
          <g key={i} transform={`translate(${l.x.toFixed(1)} ${l.y.toFixed(1)}) rotate(${l.ang.toFixed(1)})`}>
            <g className="lampada" style={{ animationDelay: `${(i % 3) * 0.4}s` }}>
              <circle cx={0} cy={16} r={17} fill={`url(#vr-halo-${l.cor})`} />
              <path d="M0 5 C6 5 7.5 13 6.6 18 C5.6 23 2.6 26.5 0 26.5 C-2.6 26.5 -5.6 23 -6.6 18 C-7.5 13 -6 5 0 5Z"
                fill={CORES[l.cor]} stroke={TINTA} strokeWidth={0.9} />
              <ellipse cx={-2.4} cy={13} rx={1.5} ry={3.8} fill="#FFFFFF" opacity={0.75} />
            </g>
            <rect x={-3.6} y={-1.5} width={7.2} height={7.5} rx={1.2} fill="#1F5135" stroke={TINTA} strokeWidth={0.8} />
            <rect x={-2.6} y={0} width={1.2} height={5} fill="#4F8A66" />
          </g>
        ))}
      </svg>
      <svg viewBox="0 0 160 220" className={bolas} aria-hidden>
        <defs>
          <radialGradient id="bola-a" cx="0.36" cy="0.3" r="0.75"><stop offset="0" stopColor="#FFF4C2" /><stop offset="0.45" stopColor="#F5C400" /><stop offset="1" stopColor="#8A6500" /></radialGradient>
          <radialGradient id="bola-b" cx="0.36" cy="0.3" r="0.75"><stop offset="0" stopColor="#7CE0A3" /><stop offset="0.45" stopColor="#1F7A4D" /><stop offset="1" stopColor="#0A3D22" /></radialGradient>
          <radialGradient id="bola-c" cx="0.36" cy="0.3" r="0.75"><stop offset="0" stopColor="#FFFFFF" /><stop offset="0.5" stopColor="#E4EBF1" /><stop offset="1" stopColor="#8FA1B3" /></radialGradient>
          <linearGradient id="bola-tampa" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8A6500" /><stop offset="0.4" stopColor="#FFE36A" /><stop offset="1" stopColor="#B88A00" /></linearGradient>
        </defs>
        {[
          { x: 30, fio: 120, r: 22, g: 'bola-a', faixa: '#E30613' },
          { x: 82, fio: 70, r: 17, g: 'bola-b', faixa: '#F5C400' },
          { x: 130, fio: 150, r: 20, g: 'bola-c', faixa: '#E30613' },
        ].map((b, i) => {
          const cy = b.fio + 6 + b.r;
          return (
            <g key={i} className="balanca" style={{ transformOrigin: `${b.x}px 0px`, animationDelay: `${i * 0.6}s` }}>
              <line x1={b.x} y1={0} x2={b.x} y2={b.fio - 4} stroke="#E30613" strokeWidth={1.6} />
              <circle cx={b.x} cy={b.fio - 4} r={2.4} fill="none" stroke="#C99A00" strokeWidth={1.2} />
              <circle cx={b.x + 2} cy={cy + 3} r={b.r} fill="#3E0408" opacity={0.25} />
              <circle cx={b.x} cy={cy} r={b.r} fill={`url(#${b.g})`} stroke={TINTA} strokeWidth={1} />
              {/* faixa decorada em volta da bola */}
              <path d={`M${b.x - b.r * 0.97} ${cy + 2} Q${b.x} ${cy + b.r * 0.38} ${b.x + b.r * 0.97} ${cy + 2}`} fill="none" stroke={b.faixa} strokeWidth={b.r * 0.22} opacity={0.9} />
              {Array.from({ length: 5 }, (_, k) => {
                const t = (k + 1) / 6, x = b.x - b.r * 0.85 + t * b.r * 1.7;
                const y = (1 - t) ** 2 * (cy + 2) + 2 * (1 - t) * t * (cy + b.r * 0.38) + t ** 2 * (cy + 2);
                return <circle key={k} cx={x.toFixed(1)} cy={y.toFixed(1)} r={1.1} fill="#FFFFFF" opacity={0.85} />;
              })}
              <ellipse cx={b.x - b.r * 0.38} cy={cy - b.r * 0.4} rx={b.r * 0.24} ry={b.r * 0.14} fill="#FFFFFF" opacity={0.9}
                transform={`rotate(-35 ${b.x - b.r * 0.38} ${cy - b.r * 0.4})`} />
              <path d={`M${b.x + b.r * 0.35} ${cy + b.r * 0.75} Q${b.x + b.r * 0.7} ${cy + b.r * 0.45} ${b.x + b.r * 0.78} ${cy + b.r * 0.1}`}
                fill="none" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={1.4} strokeLinecap="round" />
              <rect x={b.x - 6} y={b.fio - 2} width={12} height={8} rx={1.5} fill="url(#bola-tampa)" stroke={TINTA} strokeWidth={0.8} />
              {[-3, 0, 3].map(d => <rect key={d} x={b.x + d - 0.4} y={b.fio - 1} width={0.8} height={6} fill="#8A6500" opacity={0.6} />)}
            </g>
          );
        })}
      </svg>
    </>
  );
}
