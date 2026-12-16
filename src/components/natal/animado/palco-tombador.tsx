"use client";

import { useEffect, useRef } from 'react';

/**
 * O palco do cartao animado: um TOMBADOR PILI desenhado (plataforma amarela,
 * cilindros, moega) com um caminhao carregado de presentes. O tombador e o
 * personagem:
 * - chegada: o caminhao (de gorro de Papai Noel) entra na plataforma;
 * - tomba: a plataforma sobe, os presentes escorregam para a moega e viram
 *   estrelas que sobem;
 * - final: o caminhao saiu e a plataforma sobe ao lado de um pinheiro enfeitado,
 *   colocando a estrela no alto da arvore.
 * Atras de tudo, um horizonte de neve com pinheiros e casinhas acesas (Daniel,
 * 16/12/2026: "precisa ser mais natalino a tela"). O tombador fica sempre com
 * luzes. Nas cenas de fotos so a maquina some; a paisagem fica.
 *
 * Os cilindros ligam o chao a plataforma, entao o angulo e animado em JS (um
 * requestAnimationFrame so) e nao por transicao CSS.
 */
export type EstadoPalco = 'capa' | 'chegada' | 'tomba' | 'fotos' | 'coletor' | 'erechim' | 'final';

const HX = 170, HY = 422;          // articulacao da plataforma (lado da moega)
const L = 560;                     // comprimento da plataforma
const ANGULO: Record<EstadoPalco, number> = {
  capa: 0, chegada: 0, tomba: -31, fotos: 0, coletor: 0, erechim: 0, final: -51.6,
};
const CILINDROS = [
  { ax: 420, ay: 452, lx: 250 },
  { ax: 540, ay: 452, lx: 380 },
];
const CORES_PRESENTE = [
  { caixa: '#F5C400', lado: '#D4A800', fita: '#E30613' },
  { caixa: '#FFFFFF', lado: '#D9DEE3', fita: '#E30613' },
  { caixa: '#1F7A4D', lado: '#165C3A', fita: '#F5C400' },
  { caixa: '#5F0C00', lado: '#430800', fita: '#F5C400' },
];
const N_PRESENTES = 26;
const N_ESTRELAS = 34;

/** Presentes parados na carroceria (somem conforme escorregam). */
const CARGA = [
  { x: 14, w: 34, h: 30 }, { x: 52, w: 28, h: 24 }, { x: 84, w: 36, h: 34 }, { x: 124, w: 30, h: 26 },
  { x: 158, w: 34, h: 32 }, { x: 196, w: 28, h: 24 }, { x: 228, w: 36, h: 30 },
];

function mundo(lx: number, ly: number, a: number) {
  const c = Math.cos(a), s = Math.sin(a);
  return { x: HX + lx * c - ly * s, y: HY + lx * s + ly * c };
}

/** Arredonda: servidor e navegador podem diferir na ultima casa do seno (erro de hidratacao). */
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Numeros pseudoaleatorios fixos: a paisagem sai igual no servidor e no navegador. */
function sorteio(semente: number) {
  let x = semente;
  return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; };
}

// ---------------------------------------------------------------- paisagem
const rnd = sorteio(1979);
const PINHEIROS = Array.from({ length: 64 }, (_, i) => {
  const x = -1500 + i * 58 + rnd() * 30;
  const h = 34 + rnd() * 46;
  const base = 384 + rnd() * 18;
  return { x: r1(x), h: r1(h), base: r1(base), w: r1(h * 0.62), cor: rnd() > 0.5 ? '#1F7A4D' : '#14532D' };
}).filter(p => p.x < 40 || p.x > 560); // nada de pinheiro atras da moega e do caminhao
const CASAS = [-1260, -980, -640, -330, -60, 820, 1100, 1420, 1720].map((x, i) => ({
  x, w: 46 + (i % 3) * 10, h: 30 + (i % 2) * 8, cor: ['#B00410', '#F5C400', '#FFFFFF', '#1F7A4D'][i % 4]!,
}));

function Horizonte() {
  return (
    <g>
      <path d="M-2000 404 V352 Q-1600 318 -1200 348 T-400 340 T400 336 T1200 346 T2000 334 T3000 350 V404Z" fill="#DCE6EE" />
      <path d="M-2000 404 V372 Q-1500 350 -1000 370 T0 366 T1000 372 T2000 362 T3000 370 V404Z" fill="#F1F5F9" />
      {CASAS.map((c, i) => (
        <g key={i} transform={`translate(${c.x} ${394 - c.h})`}>
          <rect width={c.w} height={c.h} fill={c.cor} />
          <rect x={c.w * 0.22} y={c.h * 0.32} width={9} height={9} fill="#FFD45C" />
          <rect x={c.w * 0.6} y={c.h * 0.32} width={9} height={9} fill="#FFD45C" />
          <path d={`M-6 1 L${c.w / 2} ${-c.h * 0.55} L${c.w + 6} 1Z`} fill="#FFFFFF" />
          <rect x={c.w * 0.68} y={-c.h * 0.42} width={7} height={14} fill="#5F0C00" />
        </g>
      ))}
      {PINHEIROS.map((p, i) => (
        <g key={i}>
          <path d={`M${p.x} ${p.base - p.h} L${p.x + p.w / 2} ${p.base} H${p.x - p.w / 2}Z`} fill={p.cor} />
          <path d={`M${p.x} ${p.base - p.h} L${p.x + p.w * 0.16} ${p.base - p.h * 0.7} Q${p.x} ${p.base - p.h * 0.62} ${p.x - p.w * 0.16} ${p.base - p.h * 0.7}Z`} fill="#FFFFFF" />
        </g>
      ))}
    </g>
  );
}

// ---------------------------------------------------------------- arvore do final
/** A estrela da ponta da plataforma, no angulo final, cai em (455, -57): o topo da arvore. */
const AX = 455;
const CAMADAS = [
  { topo: -40, base: 120, meia: 112 },
  { topo: 52, base: 262, meia: 160 },
  { topo: 160, base: 404, meia: 206 },
];
const ENFEITES = (() => {
  const r = sorteio(2027);
  const lista: { x: number; y: number; cor: string; raio: number }[] = [];
  CAMADAS.forEach(c => {
    for (let k = 0; k < 9; k++) {
      const y = c.topo + (c.base - c.topo) * (0.35 + r() * 0.55);
      const meia = ((y - c.topo) / (c.base - c.topo)) * c.meia * 0.8;
      lista.push({ x: r1(AX + (r() * 2 - 1) * meia), y: r1(y), cor: ['#E30613', '#F5C400', '#FFFFFF', '#E30613'][k % 4]!, raio: r1(6 + r() * 4) });
    }
  });
  return lista;
})();
const LUZES_ARVORE = (() => {
  const lista: { x: number; y: number; cor: string }[] = [];
  CAMADAS.forEach((c, ci) => {
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const y = c.topo + (c.base - c.topo) * (0.45 + 0.4 * t) + Math.sin(t * Math.PI) * 14;
      const meia = ((y - c.topo) / (c.base - c.topo)) * c.meia * 0.92;
      lista.push({ x: r1(AX - meia + 2 * meia * t), y: r1(y), cor: ['#FFF4C2', '#FFD45C', '#7CE0A3', '#FF8A8A'][(k + ci) % 4]! });
    }
  });
  return lista;
})();

function Arvore() {
  return (
    <g className="arvore">
      <rect x={AX - 16} y={392} width={32} height={22} fill="#5F3A1C" />
      {CAMADAS.map((c, i) => (
        <g key={i}>
          <path d={`M${AX} ${c.topo} L${AX + c.meia} ${c.base} H${AX - c.meia}Z`} fill="#14532D" />
          <path d={`M${AX} ${c.topo} L${AX + c.meia} ${c.base} H${AX + c.meia * 0.1}Z`} fill="#0F3F22" />
          <path d={`M${AX - c.meia} ${c.base} ${Array.from({ length: 8 }, (_, k) => {
            const x1 = AX - c.meia + ((k + 1) * 2 * c.meia) / 8;
            return `Q${(x1 - c.meia / 8).toFixed(1)} ${c.base + 10} ${x1.toFixed(1)} ${c.base}`;
          }).join(' ')} L${AX + c.meia * 0.8} ${c.base - 8} L${AX - c.meia * 0.8} ${c.base - 8}Z`} fill="#FFFFFF" />
        </g>
      ))}
      <g fill="none" stroke="#F5C400" strokeWidth={3}>
        <path d={`M${AX - 70} 80 Q${AX} 112 ${AX + 82} 96`} />
        <path d={`M${AX - 120} 210 Q${AX} 250 ${AX + 128} 226`} />
        <path d={`M${AX - 160} 340 Q${AX} 382 ${AX + 168} 352`} />
      </g>
      {ENFEITES.map((e, i) => (
        <g key={i}>
          <circle cx={e.x} cy={e.y} r={e.raio} fill={e.cor} />
          <circle cx={r1(e.x - e.raio * 0.35)} cy={r1(e.y - e.raio * 0.35)} r={r1(e.raio * 0.3)} fill="#FFFFFF" opacity={0.6} />
        </g>
      ))}
      <g className="luzesArvore">
        {LUZES_ARVORE.map((l, i) => (
          <circle key={i} cx={l.x} cy={l.y} r={4} fill={l.cor} style={{ animationDelay: `${(i % 6) * 0.18}s` }} />
        ))}
      </g>
    </g>
  );
}

function Presente({ i }: { i: number }) {
  const c = CORES_PRESENTE[i % CORES_PRESENTE.length]!;
  return (
    <>
      <rect x={-12} y={-12} width={24} height={24} rx={2} fill={c.caixa} />
      <rect x={4} y={-12} width={8} height={24} fill={c.lado} opacity={0.55} />
      <rect x={-2.5} y={-12} width={5} height={24} fill={c.fita} />
      <rect x={-12} y={-2.5} width={24} height={5} fill={c.fita} />
      <path d="M0 -12 q-9 -9 -11 -2 q4 4 11 2 q9 -9 11 -2 q-4 4 -11 2z" fill={c.fita} />
    </>
  );
}

export function PalcoTombador({ estado }: { estado: EstadoPalco }) {
  const estadoRef = useRef(estado);
  const plataforma = useRef<SVGGElement>(null);
  const caminhao = useRef<SVGGElement>(null);
  const rodas = useRef<(SVGGElement | null)[]>([]);
  const hastes = useRef<(SVGLineElement | null)[]>([]);
  const camisas = useRef<(SVGLineElement | null)[]>([]);
  const presentes = useRef<(SVGGElement | null)[]>([]);
  const estrelas = useRef<(SVGGElement | null)[]>([]);
  const carga = useRef<(SVGGElement | null)[]>([]);
  // Estado da animacao (fora do React: muda a cada quadro).
  const sim = useRef({
    ang: 0, vAng: 0, cx: -1100, vCx: 0, giro: 0,
    emitidos: 0, ultimaEmissao: 0, ultimaEstrela: 0,
    pres: Array.from({ length: N_PRESENTES }, () => ({ vivo: false, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0 })),
    est: Array.from({ length: N_ESTRELAS }, () => ({ vivo: false, x: 0, y: 0, vy: 0, t: 0, s: 1 })),
  });

  // Mudou de cena: prepara o que precisa recomecar.
  useEffect(() => {
    const anterior = estadoRef.current;
    estadoRef.current = estado;
    const s = sim.current;
    if (estado === 'chegada' || estado === 'capa') {
      if (anterior !== 'chegada') { s.cx = -1100; s.vCx = 0; s.ang = 0; s.vAng = 0; }
      s.emitidos = 0;
      s.pres.forEach(p => { p.vivo = false; });
    }
  }, [estado]);

  useEffect(() => {
    const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let antes = performance.now();
    const s = sim.current;

    const quadro = (agora: number) => {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      const e = estadoRef.current;

      // Angulo: mola amortecida ate o alvo (sobe devagar, como hidraulica).
      const alvo = (ANGULO[e] * Math.PI) / 180;
      if (reduzir) { s.ang = alvo; s.vAng = 0; } else {
        const k = 5.5, amort = 4.6;
        s.vAng += ((alvo - s.ang) * k - s.vAng * amort) * dt;
        s.ang += s.vAng * dt;
      }

      // Caminhao: entra na chegada; fora dela fica parado onde chegou.
      const alvoCx = e === 'capa' ? -1100 : 0;
      if (reduzir) s.cx = alvoCx; else {
        s.vCx += ((alvoCx - s.cx) * 3.2 - s.vCx * 3.4) * dt;
        s.cx += s.vCx * dt;
      }
      s.giro += (s.vCx * dt) / 15;

      const graus = (s.ang * 180) / Math.PI;
      plataforma.current?.setAttribute('transform', `translate(${HX} ${HY}) rotate(${graus.toFixed(3)})`);
      caminhao.current?.setAttribute('transform', `translate(${(30 + s.cx).toFixed(2)} -18)`);
      rodas.current.forEach(r => r?.setAttribute('transform', `rotate(${((s.giro * 180) / Math.PI).toFixed(1)})`));

      CILINDROS.forEach((c, i) => {
        const p = mundo(c.lx, 0, s.ang);
        const dx = p.x - c.ax, dy = p.y - c.ay;
        const d = Math.hypot(dx, dy) || 1;
        const camisa = Math.min(d, 44);
        hastes.current[i]?.setAttribute('x2', p.x.toFixed(2));
        hastes.current[i]?.setAttribute('y2', p.y.toFixed(2));
        camisas.current[i]?.setAttribute('x2', (c.ax + (dx / d) * camisa).toFixed(2));
        camisas.current[i]?.setAttribute('y2', (c.ay + (dy / d) * camisa).toFixed(2));
      });

      // Presentes escorregam da traseira quando a plataforma passa de ~18 graus.
      if (e === 'tomba' && graus < -18 && s.emitidos < N_PRESENTES && agora - s.ultimaEmissao > 170) {
        const p = s.pres.find(q => !q.vivo);
        if (p) {
          const o = mundo(30 + s.cx + 8, -18 - 96 + Math.random() * 40, s.ang);
          Object.assign(p, { vivo: true, x: o.x, y: o.y, vx: -40 + Math.random() * 46, vy: -30, r: 0, vr: -180 + Math.random() * 360 });
          s.emitidos++;
          s.ultimaEmissao = agora;
        }
      }
      // A carga parada vai sumindo do fundo para a frente.
      const fracao = s.emitidos / N_PRESENTES;
      carga.current.forEach((g, i) => g?.setAttribute('opacity', fracao * CARGA.length > i + 0.5 ? '0' : '1'));

      const soltarEstrela = (x: number) => {
        const st = s.est.find(q => !q.vivo);
        if (st) Object.assign(st, { vivo: true, x, y: 400, vy: -(90 + Math.random() * 90), t: 0, s: 0.6 + Math.random() * 0.9 });
      };
      s.pres.forEach((p, i) => {
        const g = presentes.current[i];
        if (!p.vivo) { g?.setAttribute('opacity', '0'); return; }
        p.vy += 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        if (p.y > 408) {
          // Caiu na moega: vira estrela.
          p.vivo = false;
          soltarEstrela(Math.max(84, Math.min(156, p.x)));
        }
        g?.setAttribute('opacity', '1');
        g?.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.r.toFixed(0)})`);
      });
      // No final, a moega continua soltando estrelas de leve.
      if (e === 'final' && agora - s.ultimaEstrela > 420) { soltarEstrela(90 + Math.random() * 60); s.ultimaEstrela = agora; }

      s.est.forEach((st, i) => {
        const g = estrelas.current[i];
        if (!st.vivo) { g?.setAttribute('opacity', '0'); return; }
        st.t += dt; st.y += st.vy * dt; st.x += Math.sin(st.t * 3 + i) * 0.4;
        const vida = 2.6;
        if (st.t > vida) { st.vivo = false; return; }
        const a = st.t < 0.25 ? st.t / 0.25 : 1 - (st.t - 0.25) / (vida - 0.25);
        g?.setAttribute('opacity', a.toFixed(2));
        g?.setAttribute('transform', `translate(${st.x.toFixed(1)} ${st.y.toFixed(1)}) scale(${st.s.toFixed(2)}) rotate(${(st.t * 90).toFixed(0)})`);
      });

      raf = requestAnimationFrame(quadro);
    };
    raf = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <svg viewBox="20 150 780 340" className="palco-tombador" data-estado={estado} role="img"
      aria-label="Tombador PILI levantando um caminhão carregado de presentes" overflow="visible">
      <defs>
        <linearGradient id="vidro" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#CFE6F2" /><stop offset="1" stopColor="#7FA9C4" />
        </linearGradient>
        <linearGradient id="chao" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F4F7FA" /><stop offset="0.25" stopColor="#E3EBF2" /><stop offset="1" stopColor="#C9D6E2" />
        </linearGradient>
        <radialGradient id="halo-estrela">
          <stop offset="0" stopColor="#FFF4C2" stopOpacity="0.95" /><stop offset="1" stopColor="#FFF4C2" stopOpacity="0" />
        </radialGradient>
        <path id="estrela" d="M0 -10 L2.6 -3.2 L9.5 -3.1 L4 1.2 L5.9 8.1 L0 4 L-5.9 8.1 L-4 1.2 L-9.5 -3.1 L-2.6 -3.2Z" />
      </defs>

      {/* paisagem de neve, chao de neve e a arvore do final (atras da maquina) */}
      <Horizonte />
      <rect x={-2000} y={404} width={5000} height={600} fill="url(#chao)" />
      <rect x={-2000} y={404} width={5000} height={3} fill="#FFFFFF" />
      <Arvore />

      <g className="maquina">
      <rect x={HX} y={404} width={L + 14} height={48} fill="#2B2F36" />
      <path d="M66 404 H170 L152 470 H84 Z" fill="#1E2126" />
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={70 + i * 11.5} y={404} width={4} height={6} fill="#9AA3AD" />
      ))}

      {/* cilindros (camisa escura, haste cromada) */}
      {CILINDROS.map((c, i) => (
        <g key={i}>
          <line ref={el => { hastes.current[i] = el; }} x1={c.ax} y1={c.ay} x2={c.ax} y2={c.ay - 30} stroke="#D4D4D4" strokeWidth={6} strokeLinecap="round" />
          <line ref={el => { camisas.current[i] = el; }} x1={c.ax} y1={c.ay} x2={c.ax} y2={c.ay - 30} stroke="#3A3D42" strokeWidth={13} strokeLinecap="round" />
        </g>
      ))}

      {/* plataforma (gira na articulacao) */}
      <g ref={plataforma} transform={`translate(${HX} ${HY})`}>
        {/* guarda-corpo do lado de la */}
        <g stroke="#E0B000" strokeWidth={3}>
          <line x1={0} y1={-46} x2={L - 20} y2={-46} />
          {Array.from({ length: 9 }, (_, i) => <line key={i} x1={i * 66} y1={-18} x2={i * 66} y2={-46} />)}
        </g>
        {/* luzes do final, no guarda-corpo */}
        <g className="luzes">
          {Array.from({ length: 15 }, (_, i) => (
            <circle key={i} cx={10 + i * 37} cy={-46} r={5.5}
              fill={['#FFFFFF', '#F5C400', '#FFFFFF', '#7CE0A3'][i % 4]} style={{ animationDelay: `${(i % 5) * 0.22}s` }} />
          ))}
        </g>

        {/* caminhao */}
        <g ref={caminhao} className="caminhao" transform="translate(-1070 -18)">
          <ellipse cx={200} cy={1} rx={200} ry={4} fill="#000" opacity={0.18} />
          {/* carga de presentes */}
          {CARGA.map((p, i) => {
            const c = CORES_PRESENTE[i % CORES_PRESENTE.length]!;
            return (
              <g key={i} ref={el => { carga.current[i] = el; }}>
                <rect x={p.x} y={-112 - p.h} width={p.w} height={p.h} rx={2} fill={c.caixa} />
                <rect x={p.x + p.w * 0.66} y={-112 - p.h} width={p.w * 0.34} height={p.h} fill={c.lado} opacity={0.55} />
                <rect x={p.x + p.w / 2 - 3} y={-112 - p.h} width={6} height={p.h} fill={c.fita} />
                <rect x={p.x} y={-112 - p.h / 2 - 3} width={p.w} height={6} fill={c.fita} />
              </g>
            );
          })}
          {/* carroceria graneleira */}
          <rect x={0} y={-114} width={282} height={80} rx={3} fill="#E9ECEF" />
          {Array.from({ length: 9 }, (_, i) => <rect key={i} x={14 + i * 30} y={-108} width={3} height={70} fill="#C5CBD1" />)}
          <rect x={0} y={-114} width={282} height={7} fill="#B8C0C8" />
          <rect x={0} y={-42} width={282} height={8} fill="#B8C0C8" />
          {/* chassi */}
          <rect x={6} y={-34} width={380} height={9} fill="#2A2A2A" />
          {/* cabine */}
          <path d="M292 -34 V-118 Q292 -127 301 -127 H350 Q362 -127 368 -117 L386 -80 V-34 Z" fill="#F7F7F7" />
          <path d="M292 -34 V-118 Q292 -127 301 -127 H312 V-34 Z" fill="#D9DEE3" />
          <path d="M350 -119 H361 L378 -84 H350 Z" fill="url(#vidro)" />
          <rect x={292} y={-62} width={94} height={7} fill="#E30613" />
          <rect x={318} y={-112} width={2} height={74} fill="#C5CBD1" />
          <rect x={378} y={-50} width={8} height={7} rx={1.5} fill="#F5C400" />
          {/* gorro de Papai Noel na cabine */}
          <path d="M304 -127 Q318 -168 356 -150 Q343 -143 348 -127 Z" fill="#B00410" />
          <rect x={298} y={-134} width={56} height={10} rx={5} fill="#FFFFFF" />
          <circle cx={357} cy={-150} r={7} fill="#FFFFFF" />
          {/* rodas */}
          {[50, 88, 340].map((x, i) => (
            <g key={x} transform={`translate(${x} -16)`}>
              <circle r={16} fill="#1A1A1A" />
              <g ref={el => { rodas.current[i] = el; }}>
                <circle r={7} fill="#9AA3AD" />
                <rect x={-1.5} y={-11} width={3} height={22} fill="#6B6B6B" />
              </g>
            </g>
          ))}
        </g>

        {/* a plataforma */}
        <rect x={0} y={-18} width={L} height={18} fill="#F5C400" />
        <rect x={0} y={-18} width={L} height={3} fill="#FFE36A" />
        <rect x={0} y={-5} width={L} height={5} fill="#C99A00" />
        <rect x={L - 16} y={-44} width={16} height={26} fill="#E0B000" />
        <text x={L - 70} y={-4.5} fontFamily="var(--font-natal), Arial" fontWeight={900} fontSize={13} fill="#E30613">PILI</text>
        {/* estrela na ponta, so no final */}
        <g className="ponta" transform={`translate(${L - 8} -74)`}>
          <circle r={46} fill="url(#halo-estrela)" className="halo" />
          <use href="#estrela" fill="#F5C400" transform="scale(2.6)" />
        </g>
      </g>
      </g>

      {/* presentes caindo e estrelas subindo */}
      {Array.from({ length: N_PRESENTES }, (_, i) => (
        <g key={`p${i}`} ref={el => { presentes.current[i] = el; }} opacity={0}><Presente i={i} /></g>
      ))}
      {Array.from({ length: N_ESTRELAS }, (_, i) => (
        <g key={`e${i}`} ref={el => { estrelas.current[i] = el; }} opacity={0}>
          <use href="#estrela" fill={i % 3 ? '#F5C400' : '#FFFFFF'} />
        </g>
      ))}
    </svg>
  );
}
