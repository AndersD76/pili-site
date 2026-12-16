import s from './animado.module.css';

/**
 * O presente da capa, com a guirlanda atras: caixa em 3/4 (frente, lado e
 * tampa), papel com estrelinhas, fita em cruz, laco com volume e sombra macia.
 * A guirlanda e feita de folhas de pinheiro em tres tons (luz de cima a
 * esquerda), festao dourado, bagas piscando e um laco vermelho embaixo.
 * A `.tampa` (com o laco) e o que voa quando abre; nada aqui tem estado.
 */
const TINTA = '#4A0A06';
const r1 = (n: number) => Math.round(n * 10) / 10;

function sorteio(semente: number) {
  let x = semente;
  return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; };
}

const CX = 120, CY = 130, R = 128;
const FOLHAS = (() => {
  const r = sorteio(2512);
  return Array.from({ length: 96 }, (_, i) => {
    const a = (i / 96) * Math.PI * 2 + r() * 0.05;
    const raio = R + (r() * 2 - 1) * 20;
    const luz = -(Math.cos(a) * 0.6 + Math.sin(a) * 0.8);          // luz de cima a esquerda
    const tom = luz + (r() - 0.5) * 0.6;
    return {
      x: r1(CX + Math.cos(a) * raio), y: r1(CY + Math.sin(a) * raio),
      rot: r1((a * 180) / Math.PI + 90 + (r() * 2 - 1) * 40),
      cor: tom > 0.45 ? '#3FA672' : tom > -0.1 ? '#2E9160' : tom > -0.6 ? '#1F7A4D' : '#14532D',
      comp: r1(13 + r() * 6),
    };
  });
})();
const FESTAO = Array.from({ length: 121 }, (_, i) => {
  const a = (i / 120) * Math.PI * 2;
  const raio = R + Math.sin(a * 7) * 15;
  return `${i ? 'L' : 'M'}${r1(CX + Math.cos(a) * raio)} ${r1(CY + Math.sin(a) * raio)}`;
}).join(' ');
const BAGAS = Array.from({ length: 9 }, (_, i) => {
  const a = (i / 9) * Math.PI * 2 + 0.5;
  return { x: r1(CX + Math.cos(a) * (R + 4)), y: r1(CY + Math.sin(a) * (R + 4)), i };
}).filter(b => !(b.y > 220 && Math.abs(b.x - CX) < 60));   // embaixo fica o laco

/** Estrelinhas de 4 pontas (brilho). */
const brilho = (x: number, y: number, t: number) =>
  `M${x} ${y - t} Q${x + t * 0.18} ${y - t * 0.18} ${x + t} ${y} Q${x + t * 0.18} ${y + t * 0.18} ${x} ${y + t} Q${x - t * 0.18} ${y + t * 0.18} ${x - t} ${y} Q${x - t * 0.18} ${y - t * 0.18} ${x} ${y - t}Z`;

export function PresenteCapa() {
  const ct = { stroke: TINTA, strokeWidth: 2.2, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="-50 -40 340 300" aria-hidden>
      <defs>
        <radialGradient id="cp-sombra"><stop offset="0" stopColor="#3E0408" stopOpacity="0.6" /><stop offset="1" stopColor="#3E0408" stopOpacity="0" /></radialGradient>
        <linearGradient id="cp-frente" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFD21F" /><stop offset="1" stopColor="#E8B400" /></linearGradient>
        <linearGradient id="cp-lado" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#C99A00" /><stop offset="1" stopColor="#9C7400" /></linearGradient>
        <linearGradient id="cp-topo" x1="0" y1="1" x2="0.4" y2="0"><stop offset="0" stopColor="#FFE36A" /><stop offset="1" stopColor="#FFF1B0" /></linearGradient>
        <linearGradient id="cp-fita" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#FF3A46" /><stop offset="0.55" stopColor="#E30613" /><stop offset="1" stopColor="#A3040E" /></linearGradient>
        <linearGradient id="cp-laco" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FF4954" /><stop offset="1" stopColor="#C2050F" /></linearGradient>
        <radialGradient id="cp-baga" cx="0.35" cy="0.3"><stop offset="0" stopColor="#FF8A8A" /><stop offset="0.5" stopColor="#E30613" /><stop offset="1" stopColor="#7A0309" /></radialGradient>
        <pattern id="cp-estrelas" width="18" height="18" patternUnits="userSpaceOnUse">
          <path d={brilho(5, 5, 2.6)} fill="#FFFFFF" opacity="0.5" />
          <circle cx="14" cy="13" r="1.1" fill="#FFFFFF" opacity="0.45" />
        </pattern>
      </defs>

      {/* guirlanda atras do presente */}
      <g className={s.guirlanda}>
        <circle cx={CX + 5} cy={CY + 9} r={R} fill="none" stroke="#3E0408" strokeOpacity={0.3} strokeWidth={50} />
        <circle cx={CX} cy={CY} r={R} fill="none" stroke="#0F4A2B" strokeWidth={44} />
        {FOLHAS.map((f, i) => (
          <ellipse key={i} cx={f.x} cy={f.y} rx={f.comp} ry={4.6} fill={f.cor} transform={`rotate(${f.rot} ${f.x} ${f.y})`} />
        ))}
        <path d={FESTAO} fill="none" stroke="#8A6500" strokeWidth={5} />
        <path d={FESTAO} fill="none" stroke="#F5C400" strokeWidth={3.2} />
        <path d={FESTAO} fill="none" stroke="#FFF1B0" strokeWidth={1.4} strokeDasharray="2 6" strokeLinecap="round" />
        {BAGAS.map(b => (
          <g key={b.i}>
            {[[-5, 0], [4, -3], [2, 6]].map(([dx, dy], k) => (
              <g key={k}>
                <circle cx={b.x + dx!} cy={b.y + dy!} r={5.6} fill="url(#cp-baga)" stroke={TINTA} strokeWidth={1}
                  className={s.baga} style={{ animationDelay: `${((b.i + k) % 4) * 0.3}s` }} />
                <circle cx={b.x + dx! - 1.8} cy={b.y + dy! - 1.8} r={1.4} fill="#FFFFFF" opacity={0.85} />
              </g>
            ))}
          </g>
        ))}
        {/* laco da guirlanda */}
        <path d="M120 250 C100 222 66 230 76 254 C82 266 104 260 120 250Z" fill="url(#cp-laco)" {...ct} />
        <path d="M120 250 C140 222 174 230 164 254 C158 266 136 260 120 250Z" fill="url(#cp-laco)" {...ct} />
        <path d="M116 250 C104 236 88 238 88 250 C94 254 106 254 116 250Z M124 250 C136 236 152 238 152 250 C146 254 134 254 124 250Z" fill="#8E0410" />
        <path d="M114 254 L102 274 L110 272 L113 280 L122 256Z M126 254 L138 274 L130 272 L127 280 L118 256Z" fill="url(#cp-laco)" {...ct} />
        <rect x={110} y={242} width={20} height={17} rx={6} fill="url(#cp-laco)" {...ct} />
        <path d="M82 238 C90 230 100 232 108 240" fill="none" stroke="#FF8A8A" strokeWidth={2.4} strokeLinecap="round" opacity={0.8} />
      </g>

      {/* sombra macia no chao */}
      <ellipse cx={128} cy={228} rx={112} ry={14} fill="url(#cp-sombra)" />

      {/* caixa: frente, lado, fita em cruz */}
      <rect x={40} y={112} width={128} height={114} fill="url(#cp-frente)" />
      <rect x={40} y={112} width={128} height={114} fill="url(#cp-estrelas)" />
      <path d="M168 112 L204 96 V210 L168 226Z" fill="url(#cp-lado)" />
      <path d="M168 112 L204 96 V210 L168 226Z" fill="url(#cp-estrelas)" opacity={0.6} />
      <rect x={92} y={112} width={24} height={114} fill="url(#cp-fita)" />
      <rect x={40} y={158} width={128} height={22} fill="url(#cp-fita)" />
      <path d="M168 158 L204 142 V164 L168 180Z" fill="#A3040E" />
      <rect x={40} y={112} width={128} height={9} fill="#000" opacity={0.14} />
      <path d="M40 112 H168 L204 96 V210 L168 226 H40Z M168 112 V226" fill="none" {...ct} />

      {/* tampa (voa quando abre), com o laco */}
      <g className={s.tampa}>
        <path d="M32 90 L68 74 H212 L176 90Z" fill="url(#cp-topo)" />
        <path d="M32 90 H176 V118 H32Z" fill="url(#cp-frente)" />
        <path d="M32 90 H176 V118 H32Z" fill="url(#cp-estrelas)" />
        <path d="M176 90 L212 74 V102 L176 118Z" fill="url(#cp-lado)" />
        <path d="M92 90 H116 L152 74 H128Z" fill="#FF3A46" />
        <path d="M46.4 83.6 H190.4 L197.6 80.4 H53.6Z" fill="#E30613" />
        <rect x={92} y={90} width={24} height={28} fill="url(#cp-fita)" />
        <path d="M191.1 83.3 L196.9 80.7 V108.7 L191.1 111.3Z" fill="#A3040E" />
        <rect x={34} y={92} width={140} height={2.4} fill="#FFFFFF" opacity={0.55} />
        <path d="M32 90 L68 74 H212 V102 L176 118 H32Z M32 90 H176 L212 74 M176 90 V118" fill="none" {...ct} />
        {/* laco: duas alcas com dobra escura, pontas caindo e no */}
        <path d="M118 84 C110 96 100 108 94 122 L104 119 L108 130 C114 114 120 100 124 86Z" fill="url(#cp-laco)" {...ct} />
        <path d="M126 84 C134 96 144 106 152 118 L142 117 L140 128 C132 112 126 100 120 86Z" fill="url(#cp-laco)" {...ct} />
        <path d="M122 80 C96 40 50 36 56 64 C60 82 100 86 122 80Z" fill="url(#cp-laco)" {...ct} />
        <path d="M122 80 C148 40 194 36 188 64 C184 82 144 86 122 80Z" fill="url(#cp-laco)" {...ct} />
        <path d="M118 78 C100 56 74 52 72 64 C76 74 100 79 118 78Z M126 78 C144 56 170 52 172 64 C168 74 144 79 126 78Z" fill="#8E0410" />
        <path d="M66 50 C80 42 98 48 108 60 M178 50 C164 42 146 48 136 60" fill="none" stroke="#FF8A8A" strokeWidth={3} strokeLinecap="round" opacity={0.85} />
        <rect x={110} y={68} width={24} height={20} rx={7} fill="url(#cp-laco)" {...ct} />
        <path d="M115 73 Q122 70 129 73" fill="none" stroke="#FF8A8A" strokeWidth={2} strokeLinecap="round" />
      </g>

      {/* brilhos */}
      <path d={brilho(214, 60, 9)} fill="#FFF4C2" />
      <path d={brilho(24, 150, 6)} fill="#FFF4C2" opacity={0.85} />
      <path d={brilho(196, 196, 5)} fill="#FFFFFF" opacity={0.8} />
    </svg>
  );
}
