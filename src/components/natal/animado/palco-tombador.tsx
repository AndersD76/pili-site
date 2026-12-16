"use client";

import { useEffect, useRef } from 'react';

/**
 * O palco do cartao animado: um TOMBADOR PILI desenhado (plataforma amarela,
 * cilindros, moega) com um caminhao carregado de presentes. O tombador e o
 * personagem:
 * - chegada: o caminhao (de gorro de Papai Noel) entra na plataforma;
 * - tomba: a plataforma sobe, os presentes escorregam para a moega e viram
 *   estrelas que sobem;
 * - final: o caminhao saiu, a plataforma fica deitada e o pinheiro cresce atras
 *   enfeitado, colocando a estrela no alto da arvore.
 * Atras de tudo, um horizonte de neve com pinheiros e casinhas acesas (Daniel,
 * 16/12/2026: "precisa ser mais natalino a tela"). O tombador fica sempre com
 * luzes. Nas cenas de fotos so a maquina some; a paisagem fica.
 *
 * Desenho (Daniel, 16/12: "algo muito profissional agora"): ilustracao vetorial
 * flat com sombras suaves. Os objetos da frente (tombador, caminhao, presentes,
 * enfeites) tem um contorno so (TINTA); a paisagem vai sem contorno e mais
 * clara quanto mais longe, para dar profundidade. Pinheiros e casinhas repetidos
 * usam <use>, para o SVG ficar leve.
 *
 * Os cilindros ligam o chao a plataforma, entao o angulo e animado em JS (um
 * requestAnimationFrame so) e nao por transicao CSS.
 */
export type EstadoPalco = 'capa' | 'chegada' | 'tomba' | 'fotos' | 'coletor' | 'erechim' | 'final';

const HX = 170, HY = 422;          // articulacao da plataforma (lado da moega)
const L = 560;                     // comprimento da plataforma
const ANGULO: Record<EstadoPalco, number> = {
  capa: 0, chegada: 0, tomba: -31, fotos: 0, coletor: 0, erechim: 0, final: 0,
};
const CILINDROS = [
  { ax: 420, ay: 452, lx: 250 },
  { ax: 540, ay: 452, lx: 380 },
];
/** Cilindro recolhido: a camisa tem a altura do fosso (452 - 422). */
const CAMISA = 30;
/** O contorno unico dos objetos da frente. */
const TINTA = '#2A1A10';
const CORES_PRESENTE = [
  { caixa: '#F5C400', lado: '#B88A00', fita: '#E30613', fitaSombra: '#9E0410', estampa: 'pp-pontos' },
  { caixa: '#F4F6F8', lado: '#AEB9C4', fita: '#E30613', fitaSombra: '#9E0410', estampa: 'pp-listras' },
  { caixa: '#1F7A4D', lado: '#0F4A2B', fita: '#F5C400', fitaSombra: '#B88A00', estampa: 'pp-pontos' },
  { caixa: '#7A1206', lado: '#4A0A04', fita: '#F5C400', fitaSombra: '#B88A00', estampa: 'pp-listras' },
];
const N_PRESENTES = 26;
/** Moega: os presentes que caem ficam empilhados em 3 colunas (ate 5 de altura, o de cima sobra para fora). */
const COLUNAS_MOEGA = [95, 117, 139];
const ALTURA_PILHA = 5;
/** Nestas cenas a maquina some; a pilha da moega some junto. */
const SEM_MAQUINA: EstadoPalco[] = ['fotos', 'coletor', 'erechim'];
const N_ESTRELAS = 34;

/** Presentes parados na carreta (somem conforme escorregam). A base fica dentro da graneleira. */
const BASE_CARGA = -80;
const CARGA = [
  { x: 18, w: 34, h: 30 }, { x: 56, w: 28, h: 24 }, { x: 88, w: 36, h: 34 }, { x: 128, w: 30, h: 26 },
  { x: 162, w: 34, h: 32 }, { x: 200, w: 28, h: 24 }, { x: 234, w: 36, h: 30 },
];
/** Eixos do conjunto: 3 da carreta, 2 de tracao e o dianteiro do cavalo. */
const RODAS = [50, 76, 102, 280, 304, 364];

function mundo(lx: number, ly: number, a: number) {
  const c = Math.cos(a), s = Math.sin(a);
  return { x: HX + lx * c - ly * s, y: HY + lx * s + ly * c };
}

/** Cilindro telescopico do ponto fixo no fosso ate a orelha da plataforma. */
function cilindro(c: (typeof CILINDROS)[number], ang: number) {
  const p = mundo(c.lx, 0, ang);
  const dx = p.x - c.ax, dy = p.y - c.ay;
  const d = Math.hypot(dx, dy) || 1;
  return {
    t: `translate(${c.ax} ${c.ay}) rotate(${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(2)})`,
    d: d.toFixed(2),
    m: (CAMISA + (d - CAMISA) * 0.52).toFixed(2),
  };
}

/** Arredonda: servidor e navegador podem diferir na ultima casa do seno (erro de hidratacao). */
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Numeros pseudoaleatorios fixos: a paisagem sai igual no servidor e no navegador. */
function sorteio(semente: number) {
  let x = semente;
  return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; };
}

// ---------------------------------------------------------------- pinheiro em camadas
type Camada = { topo: number; base: number; meia: number; pontas: number };

/**
 * Uma camada de pinheiro: lados retos e a base com galhos caidos (pontas).
 * Com `corte`, so a faixa de baixo, com o alto ondulado (galhos da frente).
 * Com `sombra`, so a metade direita (o lado sem luz).
 */
function camada(cx: number, c: Camada, op: { corte?: number; sombra?: boolean } = {}) {
  const passo = (2 * c.meia) / c.pontas;
  const meiaEm = (y: number) => (c.meia * (y - c.topo)) / (c.base - c.topo);
  let d: string;
  if (op.corte !== undefined) {
    const y = op.corte, m = meiaEm(y);
    const ondas = c.pontas;
    const larg = (2 * m) / ondas;
    const ini = op.sombra ? ondas / 2 : 0;
    d = `M${r1(cx - m + ini * larg)} ${r1(y)}`;
    for (let k = ini; k < ondas; k++) {
      const x0 = cx - m + k * larg;
      d += ` Q${r1(x0 + larg / 2)} ${r1(y - larg * 0.42)} ${r1(x0 + larg)} ${r1(y)}`;
    }
  } else {
    d = `M${r1(cx)} ${r1(c.topo)}`;
  }
  d += ` L${r1(cx + c.meia)} ${r1(c.base)}`;
  const fim = op.sombra ? c.pontas / 2 : c.pontas;
  for (let i = 0; i < fim; i++) {
    const x0 = cx + c.meia - i * passo, x1 = x0 - passo, xm = x0 - passo / 2;
    d += ` Q${r1(x0 - passo * 0.2)} ${r1(c.base - 2)} ${r1(xm)} ${r1(c.base - passo * 0.34)}`;
    d += ` Q${r1(x1 + passo * 0.2)} ${r1(c.base - 2)} ${r1(x1)} ${r1(c.base)}`;
  }
  if (op.sombra) d += op.corte !== undefined ? ` L${r1(cx)} ${r1(op.corte)}` : ` L${r1(cx)} ${r1(c.topo)}`;
  return d + 'Z';
}

/** Neve em cima das pontas dos galhos (e, com `corte`, em cima das ondas). */
function neve(cx: number, c: Camada, corte?: number) {
  const passo = (2 * c.meia) / c.pontas;
  let d = '';
  for (let i = 0; i <= c.pontas; i++) {
    const x = cx + c.meia - i * passo, w = passo * 0.34, y = c.base - 1.5;
    d += `M${r1(x - w)} ${r1(y)} Q${r1(x)} ${r1(y - w * 0.9)} ${r1(x + w)} ${r1(y)} Q${r1(x)} ${r1(y - w * 0.3)} ${r1(x - w)} ${r1(y)}Z`;
  }
  if (corte !== undefined) {
    const m = (c.meia * (corte - c.topo)) / (c.base - c.topo), larg = (2 * m) / c.pontas;
    for (let k = 0; k < c.pontas; k++) {
      const xm = cx - m + k * larg + larg / 2, w = larg * 0.3, y = corte - larg * 0.2;
      d += `M${r1(xm - w)} ${r1(y)} Q${r1(xm)} ${r1(y - w * 0.8)} ${r1(xm + w)} ${r1(y)} Q${r1(xm)} ${r1(y - w * 0.25)} ${r1(xm - w)} ${r1(y)}Z`;
    }
  }
  return d;
}

// ---------------------------------------------------------------- paisagem
const PINHO: Camada[] = [
  { topo: -64, base: -5, meia: 32, pontas: 6 },
  { topo: -86, base: -36, meia: 25, pontas: 4 },
  { topo: -106, base: -62, meia: 17, pontas: 4 },
];
const rnd = sorteio(1979);
const PINHEIROS = Array.from({ length: 42 }, (_, i) => {
  const x = -1500 + i * 56 + rnd() * 30;
  const h = 40 + rnd() * 46;
  const base = 386 + rnd() * 18;
  return { x: r1(x), h: r1(h), base: r1(base), cor: rnd() > 0.5 ? '#1F7A4D' : '#17663F' };
}).filter(p => p.x < 40 || p.x > 560) // nada de pinheiro atras da moega e do caminhao
  .sort((a, b) => a.base - b.base);    // os mais baixos (mais perto) na frente
const rl = sorteio(1500);
const LONGE = Array.from({ length: 66 }, (_, i) => ({
  x: r1(-1600 + i * 37 + rl() * 22), h: r1(14 + rl() * 18), base: r1(352 + rl() * 9),
}));
const CASAS = [-1260, -980, -640, -330, -60, 690].map((x, i) => ({
  x, w: 46 + (i % 3) * 10, h: 30 + (i % 2) * 8, cor: ['#B00410', '#E0A800', '#7A1206', '#1F7A4D'][i % 4]!,
}));

function Casa({ x, w, h, cor, i }: { x: number; w: number; h: number; cor: string; i: number }) {
  const jan = [w * 0.16, w * 0.62];
  const cx = w * 0.7;
  return (
    <g transform={`translate(${x} ${394 - h})`}>
      {jan.map((jx, k) => <circle key={k} cx={jx + 4.5} cy={h * 0.32 + 5} r={15} fill="url(#janela-luz)" />)}
      <rect width={w} height={h} fill={cor} />
      <rect y={h - 5} width={w} height={5} fill="#000" opacity={0.16} />
      <rect width={w} height={5} fill="#000" opacity={0.22} />
      {jan.map((jx, k) => (
        <g key={k}>
          <rect x={jx} y={h * 0.32} width={9} height={10} fill="#FFE08A" />
          <path d={`M${jx + 4.5} ${h * 0.32} V${h * 0.32 + 10} M${jx} ${h * 0.32 + 5} H${jx + 9}`} stroke={cor} strokeWidth={1.2} />
          <rect x={jx - 1} y={h * 0.32 + 10} width={11} height={2} fill="#FFFFFF" />
        </g>
      ))}
      <rect x={w * 0.4} y={h * 0.5} width={9} height={h * 0.5} fill="#3A1208" />
      <circle cx={w * 0.4 + 4.5} cy={h * 0.5 + 5} r={3} fill="none" stroke="#2E9160" strokeWidth={1.6} />
      {/* chamine e fumaca */}
      <rect x={cx} y={-h * 0.5} width={7} height={h * 0.5} fill="#5F0C00" />
      <rect x={cx - 1} y={-h * 0.5 - 2} width={9} height={3} fill="#FFFFFF" />
      {[0, 1, 2].map(k => (
        <circle key={k} className="fumaca" cx={cx + 3.5} cy={-h * 0.5 - 6} r={3.4} fill="#F4E9EA"
          style={{ animationDelay: `${(i * 0.7 + k * 1.6).toFixed(1)}s` }} />
      ))}
      {/* telhado com neve */}
      <path d={`M-7 2 L${w / 2} ${-h * 0.58} L${w + 7} 2Z`} fill="#FFFFFF" />
      <path d={`M-7 2 L${w + 7} 2 L${w + 6} 5 H-6Z`} fill="#C9D6E2" />
      <path d={`M${w / 2} ${-h * 0.58} L${w + 7} 2 H${w * 0.62}Z`} fill="#DCE6EE" />
    </g>
  );
}

function Horizonte() {
  return (
    <g>
      {/* morro longe, tingido pelo ceu vermelho, com pinheiros em silhueta */}
      <path d="M-2000 404 V348 Q-1700 328 -1400 344 T-800 336 T-200 342 T400 332 T1000 344 T1600 336 T3000 344 V404Z" fill="#F0C3C8" />
      {LONGE.map((p, i) => (
        <use key={i} href="#pinho-longe" transform={`translate(${p.x} ${p.base}) scale(${r1(p.h / 100)})`} color="#B3313B" />
      ))}
      <path d="M-2000 404 V356 Q-1600 336 -1200 352 T-400 346 T400 344 T1200 352 T2000 340 T3000 354 V404Z" fill="#DCE6EE" />
      {CASAS.map((c, i) => <Casa key={i} {...c} i={i} />)}
      <path d="M-2000 404 V374 Q-1500 354 -1000 372 T0 368 T1000 374 T2000 364 T3000 372 V404Z" fill="#EEF3F7" />
      {PINHEIROS.map((p, i) => (
        <use key={i} href="#pinho" transform={`translate(${p.x} ${p.base}) scale(${r1(p.h / 106 * 100) / 100})`} color={p.cor} />
      ))}
    </g>
  );
}

// ---------------------------------------------------------------- arvore do final
/** A estrela da ponta da plataforma, no angulo final, cai em (455, -57): o topo da arvore. */
const AX = 455;
/** De baixo para cima (ordem do desenho). */
const CAMADAS: Camada[] = [
  { topo: 180, base: 400, meia: 206, pontas: 10 },
  { topo: 95, base: 255, meia: 158, pontas: 8 },
  { topo: 20, base: 160, meia: 118, pontas: 6 },
  { topo: -40, base: 70, meia: 78, pontas: 4 },
];
/** Faixa de baixo das camadas que a plataforma atravessa: vai na frente dela (a plataforma entra na arvore). */
const SAIAS = [2, 3];
const SAIA = 24;
const meiaNa = (c: Camada, y: number) => (c.meia * (y - c.topo)) / (c.base - c.topo);


/** Curva (quadratica) de um lado a outro da camada, para festao e luzes. */
function fio(c: Camada, f0: number, f1: number, desce: number) {
  const y0 = c.topo + (c.base - c.topo) * f0, y1 = c.topo + (c.base - c.topo) * f1;
  const p0 = { x: AX - meiaNa(c, y0) * 0.97, y: y0 }, p2 = { x: AX + meiaNa(c, y1) * 0.97, y: y1 };
  const p1 = { x: AX, y: (y0 + y1) / 2 + desce * 2 };
  const em = (t: number) => ({
    x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * p1.x + t ** 2 * p2.x,
    y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * p1.y + t ** 2 * p2.y,
  });
  return { d: `M${r1(p0.x)} ${r1(p0.y)} Q${r1(p1.x)} ${r1(p1.y)} ${r1(p2.x)} ${r1(p2.y)}`, em };
}

const FESTOES = CAMADAS.map(c => fio(c, 0.8, 0.6, 12).d);
const CORES_LUZ = ['#FFF4C2', '#FFD45C', '#7CE0A3', '#FF8A8A'];
const LUZES_ARVORE = CAMADAS.flatMap((c, ci) => {
  const f = fio(c, 0.55, 0.42, 10);
  const n = c.pontas + 3;
  return Array.from({ length: n }, (_, k) => {
    const p = f.em((k + 0.5) / n);
    return { x: r1(p.x), y: r1(p.y), cor: (k + ci) % 4 };
  });
});
const ENFEITES = (() => {
  const r = sorteio(2027);
  const lista: { x: number; y: number; g: string; raio: number }[] = [];
  CAMADAS.forEach(c => {
    for (let k = 0; k < 7; k++) {
      const y = c.topo + (c.base - c.topo) * (0.38 + r() * 0.5);
      const x = AX + (r() * 2 - 1) * meiaNa(c, y) * 0.8;
      const raio = 5.5 + r() * 3.5;
      lista.push({ x: r1(x), y: r1(y), g: ['bola-vermelha', 'bola-dourada', 'bola-branca', 'bola-vermelha'][k % 4]!, raio: r1(raio) });
    }
  });
  return lista;
})();
const PRESENTES_ARVORE = [
  { x: 296, w: 30, h: 26, i: 0 }, { x: 330, w: 22, h: 19, i: 2 }, { x: 596, w: 34, h: 28, i: 1 }, { x: 632, w: 24, h: 21, i: 3 },
];
/** As duas partes da arvore tem a mesma caixa: crescem juntas na transicao do CSS. */
const CAIXA_ARVORE = <rect x={240} y={-60} width={430} height={474} fill="none" />;

function Bola({ x, y, raio, g }: { x: number; y: number; raio: number; g: string }) {
  return (
    <g>
      <rect x={r1(x - raio * 0.28)} y={r1(y - raio - 3)} width={r1(raio * 0.56)} height={4} rx={1} fill="#C99A00" stroke={TINTA} strokeWidth={0.6} />
      <circle cx={x} cy={y} r={raio} fill={`url(#${g})`} stroke={TINTA} strokeWidth={0.8} />
      <ellipse cx={r1(x - raio * 0.36)} cy={r1(y - raio * 0.38)} rx={r1(raio * 0.26)} ry={r1(raio * 0.17)} fill="#FFFFFF" opacity={0.9}
        transform={`rotate(-35 ${r1(x - raio * 0.36)} ${r1(y - raio * 0.38)})`} />
    </g>
  );
}

function Arvore() {
  return (
    <g className="arvore">
      {CAIXA_ARVORE}
      <ellipse cx={AX} cy={402} rx={226} ry={9} fill="#5F7488" opacity={0.28} />
      <rect x={AX - 16} y={388} width={32} height={18} fill="#5F3A1C" stroke={TINTA} strokeWidth={1} />
      {CAMADAS.map((c, i) => (
        <g key={i}>
          <path d={camada(AX, c)} fill="#1F7A4D" stroke={TINTA} strokeWidth={1} strokeLinejoin="round" />
          <path d={camada(AX, c, { sombra: true })} fill="#03200F" opacity={0.32} />
          {/* galhos: tracos mais claros que descem do miolo */}
          <path d={Array.from({ length: c.pontas - 1 }, (_, k) => {
            const xb = AX - c.meia + ((k + 1) * 2 * c.meia) / c.pontas;
            const yb = c.base - (2 * c.meia) / c.pontas * 0.5;
            return `M${r1(AX + (xb - AX) * 0.2)} ${r1(c.topo + (c.base - c.topo) * 0.32)} Q${r1(AX + (xb - AX) * 0.62)} ${r1(c.topo + (c.base - c.topo) * 0.62)} ${r1(xb)} ${r1(yb)}`;
          }).join(' ')} fill="none" stroke="#2E9160" strokeWidth={1.6} strokeLinecap="round" opacity={0.55} />
          <path d={neve(AX, c)} fill="#FFFFFF" />
          {/* sombra que a camada de cima joga nesta */}
          {i < CAMADAS.length - 1 && (
            <g clipPath={`url(#arv-c${i})`}>
              <path d={camada(AX, CAMADAS[i + 1]!)} transform="translate(0 8)" fill="#03200F" opacity={0.34} />
            </g>
          )}
        </g>
      ))}
      <g fill="none" strokeLinecap="round">
        {FESTOES.map((d, i) => (
          <g key={i}>
            <path d={d} stroke="#8A6500" strokeWidth={5.5} />
            <path d={d} stroke="#F5C400" strokeWidth={3.6} />
            <path d={d} stroke="#FFF1B0" strokeWidth={1.6} strokeDasharray="1.5 5" />
          </g>
        ))}
      </g>
      {PRESENTES_ARVORE.map((p, i) => (
        <g key={i}>
          <ellipse cx={p.x} cy={404} rx={p.w * 0.62} ry={3} fill="#3B4A5A" opacity={0.3} />
          <g transform={`translate(${p.x} ${r1(404 - (p.h * 12) / 25)}) scale(${r1(p.w / 26 * 100) / 100} ${r1(p.h / 25 * 100) / 100})`}>
            <use href={`#presente-${p.i % CORES_PRESENTE.length}`} />
          </g>
        </g>
      ))}
    </g>
  );
}

/** Na frente da plataforma: galhos de baixo das camadas que ela atravessa, bolas e luzes. */
function ArvoreFrente() {
  return (
    <g className="arvore">
      {CAIXA_ARVORE}
      {SAIAS.map(i => {
        const c = CAMADAS[i]!, corte = c.base - SAIA;
        return (
          <g key={i}>
            <path d={camada(AX, c, { corte })} fill="#1F7A4D" stroke={TINTA} strokeWidth={1} strokeLinejoin="round" />
            <path d={camada(AX, c, { corte, sombra: true })} fill="#03200F" opacity={0.32} />
            <path d={neve(AX, c, corte)} fill="#FFFFFF" />
          </g>
        );
      })}
      {ENFEITES.map((e, i) => <Bola key={i} {...e} />)}
      <g className="luzesArvore">
        {LUZES_ARVORE.map((l, i) => (
          <g key={i}>
            <circle cx={l.x} cy={l.y} r={9} fill={`url(#luz-${l.cor})`} style={{ animationDelay: `${(i % 6) * 0.18}s` }} />
            <circle cx={l.x} cy={l.y} r={3.2} fill={CORES_LUZ[l.cor]} stroke={TINTA} strokeWidth={0.6} style={{ animationDelay: `${(i % 6) * 0.18}s` }} />
          </g>
        ))}
      </g>
    </g>
  );
}

// ---------------------------------------------------------------- presente
function Presente({ i }: { i: number }) {
  const c = CORES_PRESENTE[i % CORES_PRESENTE.length]!;
  const ct = { stroke: TINTA, strokeWidth: 1, vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const };
  return (
    <>
      <rect x={-12} y={-8} width={24} height={20} rx={1.5} fill={c.caixa} {...ct} />
      <rect x={-12} y={-8} width={24} height={20} rx={1.5} fill={`url(#${c.estampa})`} />
      <rect x={5} y={-7.5} width={6.5} height={19} fill={c.lado} opacity={0.5} />
      <rect x={-2.5} y={-8} width={5} height={20} fill={c.fita} />
      <rect x={-12} y={-7} width={24} height={2} fill="#000" opacity={0.2} />
      <rect x={-13.5} y={-13} width={27} height={6} rx={1.2} fill={c.caixa} {...ct} />
      <rect x={6.5} y={-12.5} width={6.5} height={5} fill={c.lado} opacity={0.5} />
      <rect x={-2.5} y={-13} width={5} height={6} fill={c.fita} />
      <path d="M0 -13 C-3 -21 -12 -22 -11.5 -16 C-11 -12.5 -4 -12.5 0 -13Z" fill={c.fita} {...ct} />
      <path d="M0 -13 C3 -21 12 -22 11.5 -16 C11 -12.5 4 -12.5 0 -13Z" fill={c.fita} {...ct} />
      <path d="M-1.5 -13.6 C-4 -18 -8.6 -18.6 -8.8 -16 C-8 -14.4 -4.5 -13.8 -1.5 -13.6Z" fill={c.fitaSombra} />
      <path d="M1.5 -13.6 C4 -18 8.6 -18.6 8.8 -16 C8 -14.4 4.5 -13.8 1.5 -13.6Z" fill={c.fitaSombra} />
      <ellipse cx={0} cy={-13.3} rx={2.6} ry={2.1} fill={c.fita} {...ct} />
    </>
  );
}

// ---------------------------------------------------------------- estrela da ponta
/** Estrela facetada: 10 triangulos, metade clara e metade escura. */
const FACETAS = Array.from({ length: 5 }, (_, k) => {
  const pt = (ang: number, r: number) => `${r1(Math.cos(ang) * r)} ${r1(Math.sin(ang) * r)}`;
  const a = ((-90 + k * 72) * Math.PI) / 180, b = a + (36 * Math.PI) / 180, z = a - (36 * Math.PI) / 180;
  return [`M0 0 L${pt(a, 10)} L${pt(b, 4.1)}Z`, `M0 0 L${pt(z, 4.1)} L${pt(a, 10)}Z`];
});
const RAIOS = Array.from({ length: 8 }, (_, k) => ({ r: k * 45 + 22.5, comp: k % 2 ? 40 : 58 }));

export function PalcoTombador({ estado }: { estado: EstadoPalco }) {
  const estadoRef = useRef(estado);
  const plataforma = useRef<SVGGElement>(null);
  const caminhao = useRef<SVGGElement>(null);
  const rodas = useRef<(SVGGElement | null)[]>([]);
  const cilG = useRef<(SVGGElement | null)[]>([]);
  const cilHaste = useRef<(SVGRectElement | null)[]>([]);
  const cilMeio = useRef<(SVGRectElement | null)[]>([]);
  const cilOlhal = useRef<(SVGCircleElement | null)[]>([]);
  const presentes = useRef<(SVGGElement | null)[]>([]);
  const estrelas = useRef<(SVGGElement | null)[]>([]);
  const carga = useRef<(SVGGElement | null)[]>([]);
  // Estado da animacao (fora do React: muda a cada quadro).
  const sim = useRef({
    ang: 0, vAng: 0, cx: -1100, vCx: 0, giro: 0,
    emitidos: 0, ultimaEmissao: 0, ultimaEstrela: 0,
    pres: Array.from({ length: N_PRESENTES }, () => ({ vivo: false, parado: false, col: 0, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0 })),
    pilha: COLUNAS_MOEGA.map(() => 0),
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
      s.pres.forEach(p => { p.vivo = false; p.parado = false; });
      s.pilha.fill(0);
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
      s.giro += (s.vCx * dt) / 12;

      const graus = (s.ang * 180) / Math.PI;
      plataforma.current?.setAttribute('transform', `translate(${HX} ${HY}) rotate(${graus.toFixed(3)})`);
      caminhao.current?.setAttribute('transform', `translate(${(30 + s.cx).toFixed(2)} -18)`);
      rodas.current.forEach(r => r?.setAttribute('transform', `rotate(${((s.giro * 180) / Math.PI).toFixed(1)})`));

      CILINDROS.forEach((c, i) => {
        const k = cilindro(c, s.ang);
        cilG.current[i]?.setAttribute('transform', k.t);
        cilHaste.current[i]?.setAttribute('width', k.d);
        cilMeio.current[i]?.setAttribute('width', k.m);
        cilOlhal.current[i]?.setAttribute('cx', k.d);
      });

      // Presentes escorregam da traseira quando a plataforma passa de ~18 graus.
      if (e === 'tomba' && graus < -18 && s.emitidos < N_PRESENTES && agora - s.ultimaEmissao > 170) {
        const p = s.pres.find(q => !q.vivo);
        if (p) {
          const o = mundo(30 + s.cx + 8, -18 - 92 + Math.random() * 26, s.ang);
          const menor = Math.min(...s.pilha);
          const livres = s.pilha.map((h, k) => (h === menor ? k : -1)).filter(k => k >= 0);
          const col = livres[Math.floor(Math.random() * livres.length)] ?? 0;
          Object.assign(p, { vivo: true, parado: false, col, x: o.x, y: o.y, vx: -40 + Math.random() * 46, vy: -30, r: 0, vr: -180 + Math.random() * 360 });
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
        if (p.parado) {
          g?.setAttribute('opacity', SEM_MAQUINA.includes(e) ? '0' : '1');
          return;
        }
        p.vy += 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        // Na descida o presente vai para a coluna dele na moega.
        const cx = COLUNAS_MOEGA[p.col]!;
        if (p.y > 330) { p.x += (cx - p.x) * Math.min(1, dt * 6); p.vr *= 1 - Math.min(1, dt * 4); }
        const h = s.pilha[p.col]!;
        const pouso = 460 - h * 21;
        if (h < ALTURA_PILHA && p.y >= pouso) {
          // Caiu na moega: fica la, enchendo, e solta uma estrela.
          s.pilha[p.col] = h + 1;
          Object.assign(p, { parado: true, x: cx + (Math.random() - 0.5) * 4, y: pouso, r: (Math.random() - 0.5) * 16 });
          soltarEstrela(cx);
        } else if (h >= ALTURA_PILHA && p.y > 380) {
          // Moega cheia: vira estrela.
          p.vivo = false;
          soltarEstrela(cx);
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

  const luzX = Array.from({ length: 15 }, (_, i) => 10 + i * 37);

  return (
    <svg viewBox="20 150 780 340" className="palco-tombador" data-estado={estado} role="img"
      aria-label="Tombador PILI levantando um caminhão carregado de presentes" overflow="visible">
      <defs>
        <linearGradient id="vidro" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#D8EEF8" /><stop offset="0.55" stopColor="#8DB6CF" /><stop offset="1" stopColor="#4F7C99" />
        </linearGradient>
        <linearGradient id="chao" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F7F9FB" /><stop offset="0.2" stopColor="#E6EDF3" /><stop offset="1" stopColor="#C3D1DE" />
        </linearGradient>
        <linearGradient id="fosso" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3A3F46" /><stop offset="1" stopColor="#15171A" />
        </linearGradient>
        <linearGradient id="moega" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2B2F36" /><stop offset="1" stopColor="#101215" />
        </linearGradient>
        <linearGradient id="camisa" x1="0" y1="-7" x2="0" y2="7" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#6B727B" /><stop offset="0.35" stopColor="#4A4F57" /><stop offset="1" stopColor="#24272C" />
        </linearGradient>
        <linearGradient id="cromo-haste" x1="0" y1="-2.6" x2="0" y2="2.6" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8E979F" /><stop offset="0.3" stopColor="#FFFFFF" /><stop offset="0.6" stopColor="#C9D0D6" /><stop offset="1" stopColor="#6E767E" />
        </linearGradient>
        <linearGradient id="cromo-meio" x1="0" y1="-4.4" x2="0" y2="4.4" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7D858D" /><stop offset="0.3" stopColor="#F4F7FA" /><stop offset="0.65" stopColor="#B9C1C8" /><stop offset="1" stopColor="#5C646C" />
        </linearGradient>
        <linearGradient id="cromo-v" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8E979F" /><stop offset="0.35" stopColor="#FFFFFF" /><stop offset="1" stopColor="#6E767E" />
        </linearGradient>
        <radialGradient id="aro" cx="0.4" cy="0.35">
          <stop offset="0" stopColor="#F4F7FA" /><stop offset="1" stopColor="#9AA4AE" />
        </radialGradient>
        <radialGradient id="halo-estrela">
          <stop offset="0" stopColor="#FFF4C2" stopOpacity="0.95" /><stop offset="1" stopColor="#FFF4C2" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="janela-luz">
          <stop offset="0" stopColor="#FFD45C" stopOpacity="0.75" /><stop offset="1" stopColor="#FFD45C" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="facho" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FFF4C2" stopOpacity="0.55" /><stop offset="1" stopColor="#FFF4C2" stopOpacity="0" />
        </linearGradient>
        {CORES_LUZ.map((c, i) => (
          <radialGradient key={i} id={`luz-${i}`}>
            <stop offset="0" stopColor={c} stopOpacity="0.85" /><stop offset="1" stopColor={c} stopOpacity="0" />
          </radialGradient>
        ))}
        {[['bola-vermelha', '#FF8A8A', '#E30613', '#7A0309'], ['bola-dourada', '#FFF1B0', '#F5C400', '#8A6500'], ['bola-branca', '#FFFFFF', '#DCE5EE', '#8FA1B3']].map(([id, a, b, c]) => (
          <radialGradient key={id} id={id} cx="0.38" cy="0.32" r="0.75">
            <stop offset="0" stopColor={a} /><stop offset="0.5" stopColor={b} /><stop offset="1" stopColor={c} />
          </radialGradient>
        ))}
        <pattern id="pp-pontos" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="0.9" fill="#FFFFFF" opacity="0.4" />
        </pattern>
        <pattern id="pp-listras" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="2" height="6" fill="#FFFFFF" opacity="0.22" />
        </pattern>
        <pattern id="refletivo" width="12" height="4" patternUnits="userSpaceOnUse">
          <rect width="6" height="4" fill="#E30613" /><rect x="6" width="6" height="4" fill="#FFFFFF" />
        </pattern>
        <pattern id="zebra" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="8" fill="#F5C400" /><rect x="4" width="4" height="8" fill="#2A1A10" />
        </pattern>
        {CAMADAS.map((c, i) => <clipPath key={i} id={`arv-c${i}`}><path d={camada(AX, c)} /></clipPath>)}
        <g id="pinho">
          <rect x={-3} y={-7} width={6} height={7} fill="#4A2A14" />
          {PINHO.map((c, i) => (
            <g key={i}>
              <path d={camada(0, c)} fill="currentColor" />
              <path d={camada(0, c, { sombra: true })} fill="#03200F" opacity={0.36} />
              <path d={neve(0, c)} fill="#FFFFFF" />
            </g>
          ))}
          <path d="M0 -106 L5.5 -95 Q0 -92.5 -5.5 -95Z" fill="#FFFFFF" />
        </g>
        <path id="pinho-longe" d="M0 -100 L12 -68 H6 L20 -36 H10 L27 0 H-27 L-10 -36 H-20 L-6 -68 H-12Z" fill="currentColor" />
        {/* os 4 presentes, desenhados uma vez (carga, queda e pe da arvore usam <use>) */}
        {CORES_PRESENTE.map((_, k) => <g key={k} id={`presente-${k}`}><Presente i={k} /></g>)}
        <path id="estrela" d="M0 -10 L2.6 -3.2 L9.5 -3.1 L4 1.2 L5.9 8.1 L0 4 L-5.9 8.1 L-4 1.2 L-9.5 -3.1 L-2.6 -3.2Z" />
      </defs>

      {/* paisagem de neve, chao de neve e a arvore do final (atras da maquina) */}
      <Horizonte />
      <rect x={-2000} y={404} width={5000} height={600} fill="url(#chao)" />
      <path d="M-2000 404 H3000 V411 Q2400 417 1800 410 T600 412 T-600 409 T-2000 411Z" fill="#FFFFFF" />
      <path d="M-2000 452 Q-1400 436 -800 448 T400 444 T1600 450 T3000 442 V1004 H-2000Z" fill="#B7C7D6" opacity={0.3} />
      <path d="M-2000 476 Q-1200 462 -400 472 T1200 468 T3000 474 V1004 H-2000Z" fill="#A9BBCC" opacity={0.3} />
      <Arvore />
      <ArvoreFrente />
      {/* estrela no topo da arvore, so no final */}
      <g className="ponta" transform={`translate(${AX} -57)`}>
        <g className="halo">
          <circle r={70} fill="url(#halo-estrela)" />
          {RAIOS.map((r, i) => (
            <path key={i} d={`M0 ${-r.comp} L2.4 -12 L0 -8 L-2.4 -12Z`} fill="#FFF4C2" opacity={0.75} transform={`rotate(${r.r})`} />
          ))}
        </g>
        <circle r={30} fill="url(#halo-estrela)" />
        <g transform="scale(2.7)" stroke={TINTA} strokeWidth={0.25} strokeLinejoin="round">
          {FACETAS.map(([a, b], i) => (
            <g key={i}><path d={a} fill="#FFE36A" /><path d={b} fill="#E0A800" /></g>
          ))}
        </g>
        <circle cx={-6} cy={-9} r={2.2} fill="#FFFFFF" opacity={0.9} />
      </g>

      <g className="maquina">
        {/* fosso da plataforma (corte do concreto) e moega com grelha */}
        <path d="M52 404 H762 V466 H156 L160 482 H66Z" fill="#8F969E" />
        <rect x={176} y={404} width={570} height={48} fill="url(#fosso)" />
        <path d="M64 407 H170 L152 472 H82Z" fill="url(#moega)" />
        <ellipse cx={117} cy={462} rx={36} ry={11} fill="url(#halo-estrela)" opacity={0.6} />
        <rect x={746} y={404} width={16} height={2} fill="#B9C0C7" />
        <path d="M40 404 Q48 397 58 400 Q63 399 66 404Z M744 404 Q752 397 762 400 Q771 398 778 404Z" fill="#FFFFFF" />
        <rect x={62} y={401.5} width={110} height={6} fill="#3A3D42" stroke={TINTA} strokeWidth={0.9} />
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x={65.5 + i * 8.7} y={402.3} width={3} height={4.4} fill="#A8B0B9" />
        ))}
        <rect x={62} y={401.5} width={110} height={1} fill="#C9D0D6" />
        {/* articulacao traseira: mancal no pilar de concreto */}
        <path d="M156 452 V432 L166 416 H174 L184 432 V452Z" fill="#4A4F57" stroke={TINTA} strokeWidth={1} />
        {CILINDROS.map((c, i) => (
          <path key={i} d={`M${c.ax - 13} 452 L${c.ax - 6} 443 H${c.ax + 6} L${c.ax + 13} 452Z`} fill="#4A4F57" stroke={TINTA} strokeWidth={0.9} />
        ))}

        {/* cilindros telescopicos: camisa escura, dois estagios cromados e olhal */}
        {CILINDROS.map((c, i) => {
          const k = cilindro(c, 0);
          return (
            <g key={i} ref={el => { cilG.current[i] = el; }} transform={k.t}>
              <rect ref={el => { cilHaste.current[i] = el; }} x={0} y={-2.6} width={k.d} height={5.2} fill="url(#cromo-haste)" stroke={TINTA} strokeWidth={0.6} />
              <rect ref={el => { cilMeio.current[i] = el; }} x={0} y={-4.4} width={k.m} height={8.8} fill="url(#cromo-meio)" stroke={TINTA} strokeWidth={0.6} />
              <rect x={0} y={-7} width={CAMISA} height={14} rx={2} fill="url(#camisa)" stroke={TINTA} strokeWidth={0.9} />
              <rect x={CAMISA - 4} y={-7.8} width={4} height={15.6} rx={1} fill="#5C646C" stroke={TINTA} strokeWidth={0.7} />
              <circle ref={el => { cilOlhal.current[i] = el; }} cx={k.d} cy={0} r={3.2} fill="#8E979F" stroke={TINTA} strokeWidth={0.7} />
            </g>
          );
        })}
        {CILINDROS.map((c, i) => <circle key={i} cx={c.ax} cy={c.ay - 1} r={3.4} fill="#5C646C" stroke={TINTA} strokeWidth={0.8} />)}

        {/* plataforma (gira na articulacao) */}
        <g ref={plataforma} transform={`translate(${HX} ${HY})`}>
          {/* guarda-corpo do lado de la, com a placa PILI */}
          <g stroke={TINTA} strokeWidth={0.6}>
            {Array.from({ length: 9 }, (_, i) => <rect key={i} x={4 + i * 66} y={-51} width={3} height={33} fill="#D4A800" />)}
            <rect x={0} y={-35.5} width={L - 18} height={2.2} fill="#E0B000" />
            <rect x={0} y={-52.5} width={L - 18} height={3.4} fill="#F5C400" />
          </g>
          <g transform={`translate(${L - 124} -50)`}>
            <rect width={76} height={27} rx={2} fill="#E30613" stroke={TINTA} strokeWidth={1.2} />
            <rect x={3} y={3} width={70} height={21} rx={1} fill="none" stroke="#FFFFFF" strokeWidth={0.8} opacity={0.6} />
            <text x={38} y={20.5} textAnchor="middle" fontFamily="var(--font-natal), Arial" fontWeight={900} fontSize={19}
              letterSpacing={1.5} fill="#FFFFFF" style={{ fontVariationSettings: '"wdth" 80' }}>PILI</text>
          </g>
          {/* luzes no guarda-corpo (sempre acesas; no final piscam mais) */}
          <path d={`M0 -50 ${luzX.map(x => `Q${x - 18.5} -44 ${x} -49`).join(' ')}`} fill="none" stroke="#1E3A2A" strokeWidth={1} />
          <g className="luzes">
            {luzX.map((x, i) => {
              const k = [0, 1, 0, 2][i % 4]!;
              const st = { animationDelay: `${(i % 5) * 0.22}s` };
              return (
                <g key={i}>
                  <circle cx={x} cy={-45.5} r={9} fill={`url(#luz-${k})`} style={st} />
                  <circle cx={x} cy={-45.5} r={3.4} fill={CORES_LUZ[k]} stroke={TINTA} strokeWidth={0.6} style={st} />
                </g>
              );
            })}
          </g>

          {/* caminhao graneleiro: carreta com tampas laterais + cavalo trucado */}
          <g ref={caminhao} className="caminhao" transform="translate(-1070 -18)">
            <ellipse cx={200} cy={0.5} rx={206} ry={3.6} fill="#000" opacity={0.25} />
            {/* facho do farol */}
            <path d="M396 -41 L486 -62 L486 -10 L396 -37Z" fill="url(#facho)" />
            {/* carga de presentes */}
            {CARGA.map((p, i) => (
              <g key={i} ref={el => { carga.current[i] = el; }}>
                <g transform={`translate(${p.x + p.w / 2} ${r1(BASE_CARGA - p.h / 2)}) scale(${r1(p.w / 26 * 100) / 100} ${r1(p.h / 25 * 100) / 100})`}>
                  <use href={`#presente-${i % CORES_PRESENTE.length}`} />
                </g>
              </g>
            ))}
            {/* carreta graneleira */}
            <rect x={4} y={-88} width={300} height={52} fill="#E9EDF1" stroke={TINTA} strokeWidth={1.2} />
            {[4, 64, 124, 184, 244].map(x => (
              <g key={x}>
                {[-77, -65, -53].map(y => <rect key={y} x={x + 3} y={y} width={54} height={2.4} fill="#C3CCD5" />)}
                {[-75, -63, -51].map(y => <rect key={y} x={x + 3} y={y - 0.2} width={54} height={0.8} fill="#FFFFFF" />)}
                <rect x={x + 26} y={-44} width={8} height={4} rx={1} fill="#4A4F57" />
              </g>
            ))}
            <rect x={4} y={-88} width={300} height={10} fill="#000" opacity={0.08} />
            {[4, 64, 124, 184, 244, 304].map(x => (
              <rect key={x} x={x - 2.5} y={-91} width={5} height={57} fill="#AEB7C0" stroke={TINTA} strokeWidth={0.7} />
            ))}
            <rect x={1} y={-92} width={306} height={5} rx={1} fill="#C9D0D6" stroke={TINTA} strokeWidth={1} />
            <rect x={2} y={-38} width={304} height={6} fill="#9AA4AE" stroke={TINTA} strokeWidth={0.9} />
            <rect x={6} y={-36.6} width={298} height={3.2} fill="url(#refletivo)" />
            <rect x={0} y={-44} width={4} height={7} rx={1} fill="#E30613" stroke={TINTA} strokeWidth={0.6} />
            {/* chassi, para-choque traseiro, protecao lateral */}
            <rect x={12} y={-32} width={296} height={6} fill="#2B2F36" />
            <rect x={-2} y={-24} width={14} height={4} fill="url(#refletivo)" stroke={TINTA} strokeWidth={0.7} />
            <rect x={8} y={-26} width={3} height={4} fill="#2B2F36" />
            <rect x={120} y={-25} width={140} height={2.4} fill="#9AA4AE" stroke={TINTA} strokeWidth={0.5} />
            <rect x={120} y={-18} width={140} height={2.4} fill="#9AA4AE" stroke={TINTA} strokeWidth={0.5} />
            <rect x={32} y={-31} width={88} height={4} rx={1.5} fill="#1C1D21" />
            {/* cavalo mecanico */}
            <rect x={262} y={-30} width={132} height={6} fill="#2B2F36" />
            <rect x={286} y={-35} width={26} height={4} fill="#4A4F57" stroke={TINTA} strokeWidth={0.6} />
            <rect x={264} y={-31} width={56} height={4} rx={1.5} fill="#1C1D21" />
            <rect x={322} y={-28} width={28} height={14} rx={6} fill="#C9D0D6" stroke={TINTA} strokeWidth={0.8} />
            <rect x={326} y={-25} width={20} height={2} rx={1} fill="#FFFFFF" opacity={0.7} />
            <rect x={309} y={-106} width={5} height={76} fill="url(#cromo-v)" stroke={TINTA} strokeWidth={0.7} />
            <rect x={308} y={-108} width={7} height={4} rx={1} fill="#4A4F57" />
            <path d="M316 -30 V-84 Q316 -92 324 -92 H384 Q391 -92 392 -85 L395 -56 V-30Z" fill="#F4F6F8" stroke={TINTA} strokeWidth={1.2} strokeLinejoin="round" />
            <path d="M316 -30 V-84 Q316 -92 324 -92 H327 V-30Z" fill="#D5DCE3" />
            <path d="M323 -89.5 H384" stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" />
            <rect x={316} y={-52} width={79} height={5} fill="#E30613" />
            <rect x={316} y={-46.6} width={79} height={1.3} fill="#5F0C00" />
            <path d="M332 -32 V-80 Q332 -84 336 -84 H370 V-32" fill="none" stroke="#AEB7C0" strokeWidth={1} />
            <path d="M336 -81 H367 L370 -61 H336Z" fill="url(#vidro)" stroke={TINTA} strokeWidth={0.8} />
            <path d="M343 -81 L339 -61 H344 L348 -81Z M353 -81 L350 -61 H352 L355 -81Z" fill="#FFFFFF" opacity={0.5} />
            <rect x={359} y={-58} width={7} height={2} rx={1} fill="#4A4F57" />
            <path d="M385 -88 H389.5 Q391.6 -88 391.9 -85.4 L394.2 -60 H387Z" fill="url(#vidro)" stroke={TINTA} strokeWidth={0.8} />
            <rect x={390.6} y={-56} width={4.6} height={17} fill="#3A3D42" />
            {[-52, -48, -44].map(y => <rect key={y} x={391} y={y} width={4} height={1} fill="#7D858D" />)}
            <circle cx={395} cy={-39.5} r={10} fill="url(#halo-estrela)" />
            <rect x={389} y={-42} width={7} height={5} rx={1} fill="#FFF6C8" stroke={TINTA} strokeWidth={0.8} />
            <path d="M384 -34 H398 Q400 -34 400 -32 V-26 Q400 -24 398 -24 H384Z" fill="#3A3D42" stroke={TINTA} strokeWidth={1} />
            <rect x={385} y={-33} width={14} height={1.2} fill="#8E979F" />
            <path d="M392 -80 L400 -82" stroke="#3A3D42" strokeWidth={1.6} />
            <rect x={399} y={-89} width={5} height={18} rx={1.5} fill="#2B2F36" stroke={TINTA} strokeWidth={0.8} />
            <rect x={400.2} y={-87} width={1.2} height={12} rx={0.6} fill="#8DB6CF" />
            <rect x={338} y={-31} width={22} height={3} fill="#9AA4AE" stroke={TINTA} strokeWidth={0.5} />
            <path d="M350 -24 A15 15 0 0 1 378 -24" fill="none" stroke="#1C1D21" strokeWidth={3.5} />
            {/* gorro de Papai Noel na cabine, a ponta voando para tras */}
            <path d="M329 -99 C331 -117 341 -129 357 -129 C369 -129 378 -115 382 -99Z" fill="#D0061A" stroke={TINTA} strokeWidth={1} />
            <path d="M366 -126 C373 -120 378 -110 380 -100 H372 C372 -110 370 -119 366 -126Z" fill="#9E0410" />
            <path d="M352 -128 C337 -131 318 -128 304 -116 C317 -119 331 -117 343 -110Z" fill="#B00410" stroke={TINTA} strokeWidth={1} strokeLinejoin="round" />
            <path d="M336 -114 C340 -121 347 -125 355 -126" fill="none" stroke="#FF6A72" strokeWidth={1.6} strokeLinecap="round" />
            <circle cx={302} cy={-115} r={6.5} fill="#FFFFFF" stroke={TINTA} strokeWidth={1} />
            <circle cx={303.5} cy={-113} r={3.4} fill="#DCE5EE" />
            <path d="M327 -100 H383 Q388 -100 388 -95 Q388 -90 383 -90 H327 Q322 -90 322 -95 Q322 -100 327 -100Z" fill="#FFFFFF" stroke={TINTA} strokeWidth={1} />
            <path d="M322.6 -93 Q324 -90.6 327 -90.6 H383 Q386 -90.6 387.4 -93Z" fill="#DCE5EE" />
            {/* rodas: pneu, aro e cubo (a parte de dentro gira) */}
            {RODAS.map((x, i) => (
              <g key={x} transform={`translate(${x} -12)`}>
                <circle r={12} fill="#1C1D21" stroke={TINTA} strokeWidth={1} />
                <circle r={10.2} fill="none" stroke="#34373D" strokeWidth={1.2} />
                <circle r={6.8} fill="url(#aro)" stroke="#6E767E" strokeWidth={0.8} />
                <g ref={el => { rodas.current[i] = el; }}>
                  {Array.from({ length: 6 }, (_, k) => (
                    <circle key={k} cx={r1(Math.cos((k * Math.PI) / 3) * 4.2)} cy={r1(Math.sin((k * Math.PI) / 3) * 4.2)} r={0.9} fill="#5C646C" />
                  ))}
                  <rect x={-0.7} y={-10.6} width={1.4} height={3} fill="#4A4F57" />
                </g>
                <circle r={1.9} fill="#4A4F57" />
              </g>
            ))}
          </g>

          {/* a plataforma: chapa do piso, longarina com nervuras e mesa inferior */}
          <rect x={0} y={-18} width={L} height={18} fill="#F5C400" />
          <rect x={0} y={-18} width={L} height={3.5} fill="#FFE36A" />
          <rect x={0} y={-4} width={L} height={4} fill="#C99A00" />
          {Array.from({ length: 15 }, (_, i) => (
            <g key={i}>
              <rect x={22 + i * 36} y={-14.5} width={2.8} height={10.5} fill="#D9A900" />
              <rect x={21.2 + i * 36} y={-14.5} width={0.9} height={10.5} fill="#FFE36A" />
            </g>
          ))}
          <rect x={252} y={-15} width={68} height={11.5} rx={1.5} fill="#E30613" stroke={TINTA} strokeWidth={0.6} />
          <text x={286} y={-5.6} textAnchor="middle" fontFamily="var(--font-natal), Arial" fontWeight={900} fontSize={10}
            letterSpacing={1} fill="#FFFFFF" style={{ fontVariationSettings: '"wdth" 80' }}>PILI</text>
          <rect x={0} y={-18} width={L} height={18} fill="none" stroke={TINTA} strokeWidth={1.2} />
          <rect x={L - 18} y={-50} width={18} height={32} fill="url(#zebra)" stroke={TINTA} strokeWidth={1.2} />
          <rect x={L - 20} y={-53} width={22} height={4} rx={1} fill="#3A3D42" stroke={TINTA} strokeWidth={0.8} />
          {CILINDROS.map((c, i) => (
            <path key={i} d={`M${c.lx - 7} -4 V1.5 A7 7 0 0 0 ${c.lx + 7} 1.5 V-4Z`} fill="#D4A800" stroke={TINTA} strokeWidth={0.9} />
          ))}
        </g>
        {/* pino da articulacao (fica parado: e o centro do giro) */}
        <circle cx={HX} cy={HY} r={6} fill="#5C646C" stroke={TINTA} strokeWidth={1} />
        <circle cx={HX} cy={HY} r={2} fill="#2B2F36" />
      </g>


      {/* presentes caindo e estrelas subindo */}
      {Array.from({ length: N_PRESENTES }, (_, i) => (
        <g key={`p${i}`} ref={el => { presentes.current[i] = el; }} opacity={0}><use href={`#presente-${i % CORES_PRESENTE.length}`} /></g>
      ))}
      {Array.from({ length: N_ESTRELAS }, (_, i) => (
        <g key={`e${i}`} ref={el => { estrelas.current[i] = el; }} opacity={0}>
          <circle r={13} fill="url(#halo-estrela)" />
          <use href="#estrela" fill={i % 3 ? '#F5C400' : '#FFFFFF'} />
        </g>
      ))}
    </svg>
  );
}
