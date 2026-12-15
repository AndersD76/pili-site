"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import CENAS from "./cenas-natal.json";
import "./cartao-natal.css";

/**
 * Cartao de Natal da PILI em pili.ind.br/natal (Daniel, 15/12/2026: "nada
 * remetia a empresa e aos produtos; e tava sem narracao" / "quero algo top
 * animado e corporativo" / "melhor usar o site, nao o portal").
 *
 * Uma historia em cenas, como um story: fotos reais dos tombadores e coletores
 * com movimento de camera, titulo animado, neve, guirlanda, treno, musica e
 * NARRACAO em cada cena. A cena so passa quando a fala dela termina.
 *
 * Narracao: /cartao-natal/narracao/<variante>/<n>.mp3, gerada da fala em
 * cenas-natal.json (voz neural Thalita). Uma gravacao de pessoa pode substituir
 * os arquivos com o mesmo nome.
 *
 * Cores: vermelho e amarelo sao --pili-safety e --pili-equipment (em hex porque
 * o canvas e o SVG usam o valor direto); o azul de noite, o verde do pinheiro e
 * o dourado sao so desta pagina de Natal.
 */

export type Variante = keyof typeof CENAS;

interface Cena { foto: string; titulo: string; texto: string; fala: string }

const VERMELHO = '#E30613';
const OURO = '#E2B65A';
const PAUSA_ENTRE_CENAS = 900;
const SEM_AUDIO_MS = 6500;

const semAssinatura = () => () => {};
const useNoNavegador = () => useSyncExternalStore(semAssinatura, () => true, () => false);

// ------------------------------------------------------------------ audio
class Som {
  ctx: AudioContext | null = null;
  mestre: GainNode | null = null;
  musica: GainNode | null = null;
  private brutos = new Map<string, Promise<ArrayBuffer | null>>();
  private prontos = new Map<string, AudioBuffer | null>();
  private fonteMusica: AudioBufferSourceNode | null = null;
  private fonteFala: AudioBufferSourceNode | null = null;

  baixar(url: string) {
    if (!this.brutos.has(url)) {
      this.brutos.set(url, fetch(url).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    }
  }

  destravar() {
    if (this.ctx) { this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch { /* sem audioSession */ }
    this.ctx = new AC();
    this.mestre = this.ctx.createGain();
    this.mestre.connect(this.ctx.destination);
    this.musica = this.ctx.createGain();
    this.musica.gain.value = 0.45;
    this.musica.connect(this.mestre);
    this.ctx.resume().catch(() => {});
  }

  async buffer(url: string): Promise<AudioBuffer | null> {
    if (this.prontos.has(url)) return this.prontos.get(url) ?? null;
    this.baixar(url);
    const bruto = await this.brutos.get(url)!;
    let b: AudioBuffer | null = null;
    if (bruto && this.ctx) {
      try { b = await this.ctx.decodeAudioData(bruto.slice(0)); } catch { b = null; }
    }
    this.prontos.set(url, b);
    return b;
  }

  async tocarMusica(url: string) {
    const b = await this.buffer(url);
    if (!b || !this.ctx || !this.musica) return;
    this.fonteMusica?.stop();
    const f = this.ctx.createBufferSource();
    f.buffer = b; f.loop = true; f.connect(this.musica); f.start();
    this.fonteMusica = f;
  }

  /** Fala por cima da musica (a musica abaixa enquanto ela fala). Devolve a duracao em ms. */
  async falar(url: string, aoTerminar: () => void): Promise<number> {
    const b = await this.buffer(url);
    if (!b || !this.ctx || !this.mestre || !this.musica) return 0;
    this.fonteFala?.stop();
    const f = this.ctx.createBufferSource();
    f.buffer = b; f.connect(this.mestre);
    const t = this.ctx.currentTime;
    this.musica.gain.cancelScheduledValues(t);
    this.musica.gain.setTargetAtTime(0.16, t, 0.25);
    f.onended = () => {
      if (this.fonteFala !== f) return;
      if (this.ctx && this.musica) this.musica.gain.setTargetAtTime(0.45, this.ctx.currentTime, 0.6);
      aoTerminar();
    };
    f.start();
    this.fonteFala = f;
    return b.duration * 1000;
  }

  pararFala() { if (this.fonteFala) { this.fonteFala.onended = null; this.fonteFala.stop(); this.fonteFala = null; } }
  mudo(m: boolean) { if (this.mestre && this.ctx) this.mestre.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05); }
  parar() { this.pararFala(); this.fonteMusica?.stop(); this.fonteMusica = null; }
}

// ------------------------------------------------------------------ neve e brilhos (canvas)
/** Desenha a neve e os brilhos no canvas; devolve a limpeza. Fora do hook, porque mexe no canvas a cada quadro. */
function animarNeve(cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D, cor: string, explodir: { current: number }) {
  const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0, h = 0, raf = 0, ultimaExplosao = 0;
  const ajustar = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = cv.clientWidth; h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  ajustar();
  window.addEventListener('resize', ajustar);
  type P = { x: number; y: number; r: number; vx: number; vy: number; f: number; brilho: boolean; vida: number };
  const flocos: P[] = Array.from({ length: 70 }, () => ({
    x: Math.random() * w, y: Math.random() * h, r: 0.8 + Math.random() * 2.6, vx: 0, vy: 0.25 + Math.random() * 0.8,
    f: Math.random() * 6.28, brilho: false, vida: 1,
  }));
  const faiscas: P[] = [];
  const passo = () => {
    ctx.clearRect(0, 0, w, h);
    if (explodir.current !== ultimaExplosao) {
      ultimaExplosao = explodir.current;
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * 6.28, v = 1.5 + Math.random() * 4.5;
        faiscas.push({ x: w / 2, y: h * 0.5, r: 1 + Math.random() * 2.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, f: 0, brilho: true, vida: 1 });
      }
    }
    for (const p of flocos) {
      p.f += 0.012; p.y += p.vy; p.x += Math.sin(p.f) * 0.45;
      if (p.y > h + 6) { p.y = -6; p.x = Math.random() * w; }
      ctx.globalAlpha = 0.35 + p.r / 7;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill();
    }
    for (let i = faiscas.length - 1; i >= 0; i--) {
      const p = faiscas[i];
      if (!p) continue;
      p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.vx *= 0.985; p.vida -= 0.011;
      if (p.vida <= 0) { faiscas.splice(i, 1); continue; }
      ctx.globalAlpha = p.vida;
      ctx.fillStyle = Math.random() < 0.3 ? '#fff4d6' : cor;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!reduzir) raf = requestAnimationFrame(passo);
  };
  passo();
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', ajustar); };
}

function useNeve(canvas: React.RefObject<HTMLCanvasElement | null>, cor: string, explosao: number) {
  const explodir = useRef(0);
  useEffect(() => { explodir.current = explosao; }, [explosao]);
  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    return animarNeve(cv, ctx, cor, explodir);
  }, [canvas, cor]);
}

// ------------------------------------------------------------------ enfeites de Natal
const AMARELO = '#F5C400'; // o amarelo dos equipamentos PILI
const PINHO = '#0F3D2E';

/** Guirlanda de pinheiro no topo, com luzes piscando (vermelho, amarelo PILI, branco). */
function Guirlanda() {
  const cores = [VERMELHO, AMARELO, '#ffffff', '#4cc36a'];
  const n = 13;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-20">
      <svg viewBox="0 0 400 60" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-14 w-full drop-shadow-[0_4px_6px_rgba(0,0,0,.45)]">
        <defs>
          <linearGradient id="pinho" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1f6b4a" /><stop offset="1" stopColor={PINHO} /></linearGradient>
        </defs>
        <path d="M0 0 H400 V14 Q350 44 300 20 Q250 46 200 20 Q150 46 100 20 Q50 46 0 14 Z" fill="url(#pinho)" />
        {Array.from({ length: 60 }, (_, i) => {
          const x = Math.round((i / 59) * 4000) / 10;
          const y = Math.round((14 + Math.abs(Math.sin((x / 100) * Math.PI)) * 22 - 4) * 10) / 10;
          return <path key={i} d={`M${x} ${y - 9} l3 11 l-6 0 z`} fill={i % 2 ? '#2b8a5e' : '#174f37'} opacity=".9" />;
        })}
      </svg>
      {Array.from({ length: n }, (_, i) => {
        const x = (i + 0.5) / n;
        const y = Math.round(14 + Math.abs(Math.sin(x * 4 * Math.PI)) * 20);
        const cor = cores[i % cores.length];
        return (
          <span key={i} className="pili-lampada absolute block h-3.5 w-2.5 rounded-b-full"
            style={{ left: `${x * 100}%`, top: y, background: cor, color: cor, animationDelay: `${(i % 5) * 0.27}s` }} />
        );
      })}
    </div>
  );
}

/** Bolas de Natal penduradas, balancando. A do meio leva o simbolo da PILI. */
function Bolas() {
  const bolas = [
    // fios longos: as bolas ficam abaixo do logo e do botao de som
    { x: '14%', fio: 128, cor: VERMELHO, r: 26, d: 0 },
    { x: '50%', fio: 160, cor: AMARELO, r: 34, d: 0.4, pili: true },
    { x: '84%', fio: 118, cor: '#1f8a5a', r: 22, d: 0.8 },
  ];
  return (
    <div className="pointer-events-none absolute inset-x-0 top-6 z-20">
      {bolas.map((b, i) => (
        <div key={i} className="pili-pendulo absolute origin-top" style={{ left: b.x, animationDelay: `${b.d}s` }}>
          <div className="mx-auto w-px bg-white/60" style={{ height: b.fio }} />
          <div className="mx-auto -mb-1 h-2 w-3 rounded-sm bg-gradient-to-b from-[#f3e3a0] to-[#a77d22]" />
          <div className="relative grid place-items-center rounded-full shadow-[0_8px_20px_rgba(0,0,0,.45)]"
            style={{ width: b.r * 2, height: b.r * 2, marginLeft: -b.r + 6,
              background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,.85) 0 7%, transparent 22%), radial-gradient(circle at 50% 50%, ${b.cor} 0 60%, #000 140%)` }}>
            {b.pili && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/cartao-natal/simbolo-pili.png" alt="" className="h-7 w-7 object-contain opacity-90 [filter:brightness(0)_invert(1)]" />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Treno do Papai Noel com as renas, cruzando o ceu com um rastro de brilho. */
function Treno({ atraso = 0.6 }: { atraso?: number }) {
  const rena = (x: number) => (
    <g transform={`translate(${x} 0)`}>
      <ellipse cx="14" cy="20" rx="11" ry="5" />
      <path d="M5 23 l-3 9 M9 24 l1 9 M19 24 l-1 9 M23 23 l3 8" strokeWidth="1.8" stroke="currentColor" />
      <path d="M24 17 q4 -6 8 -6 l2 3 q-4 1 -6 5 z" />
      <path d="M30 11 l-2 -7 M30 11 l3 -6 M29 7 l-3 -2 M31 7 l3 -2" strokeWidth="1.3" stroke="currentColor" fill="none" />
    </g>
  );
  return (
    <div className="pili-treno pointer-events-none absolute left-0 top-[19%] z-20 w-[230px] text-white/90" style={{ animationDelay: `${atraso}s` }}>
      <svg viewBox="0 0 230 50" className="w-full drop-shadow-[0_0_8px_rgba(255,230,160,.9)]" fill="currentColor">
        <path d="M0 30 q40 -6 80 4" stroke="rgba(255,230,160,.8)" strokeWidth="1.2" strokeDasharray="2 5" fill="none" />
        {/* treno */}
        <path d="M78 34 h44 q10 0 12 -12 l3 -2 q-2 18 -16 20 h-46 z" />
        <path d="M80 28 h40 l4 -10 h-8 l-4 6 h-30 z" fill={VERMELHO} />
        <circle cx="100" cy="16" r="6" fill={VERMELHO} />
        <path d="M96 11 l10 -6 l2 5 z" fill={VERMELHO} /><circle cx="108" cy="5" r="2" fill="#fff" />
        <path d="M123 24 l14 -2" stroke="currentColor" strokeWidth="1.2" />
        <g transform="translate(136 6)">{rena(0)}{rena(32)}{rena(64)}</g>
        <circle cx="200" cy="18" r="2.2" fill={VERMELHO} className="pili-nariz" />
      </svg>
    </div>
  );
}

/** Gorro de Papai Noel, por cima do logo. */
function Gorro({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden>
      <path d="M8 38 C12 14 30 2 50 8 C58 11 60 20 56 26 C50 20 40 18 30 30 Z" fill={VERMELHO} />
      <rect x="2" y="34" width="44" height="11" rx="5.5" fill="#fff" />
      <circle cx="56" cy="28" r="6" fill="#fff" />
    </svg>
  );
}

/** Neve acumulada na borda de baixo. */
function MonteDeNeve() {
  return (
    <svg viewBox="0 0 400 40" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-10 w-full">
      <path d="M0 22 Q40 6 90 18 T180 16 T270 20 T340 12 T400 18 V40 H0 Z" fill="#f4f8fb" />
      <path d="M0 30 Q60 18 120 28 T240 26 T400 28 V40 H0 Z" fill="#dfe8ef" />
    </svg>
  );
}

/** Logo da PILI com o gorro. */
function LogoComGorro({ className = 'h-7' }: { className?: string }) {
  return (
    <span className="relative inline-block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/cartao-natal/logo-pili-branco.png" alt="PILI" className={`${className} w-auto drop-shadow`} />
      <Gorro className="absolute -left-[14%] -top-[62%] h-[95%] w-auto -rotate-12" />
    </span>
  );
}

/** Icone de som (ligado ou mudo), no lugar de emoji. */
function IconeSom({ mudo }: { mudo: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      {mudo ? <path d="M17 9l5 5M22 9l-5 5" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
    </svg>
  );
}

// ------------------------------------------------------------------ cartao
export default function CartaoNatal({ variante }: { variante: Variante }) {
  const roteiro = CENAS[variante] as { musica: string; cenas: Cena[] };
  const cenas = roteiro.cenas;
  const noNavegador = useNoNavegador();
  const som = useRef<Som | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [fase, setFase] = useState<'capa' | 'abrindo' | 'historia' | 'fim'>('capa');
  const [atual, setAtual] = useState(0);
  const [duracao, setDuracao] = useState(SEM_AUDIO_MS);
  const [mudo, setMudo] = useState(false);
  const [explosao, setExplosao] = useState(0);
  const animado = variante === 'animado';

  useNeve(canvas, AMARELO, explosao);

  // Baixa fotos e sons logo que abre, para nao travar depois do toque.
  useEffect(() => {
    if (!som.current) som.current = new Som();
    som.current.baixar(roteiro.musica);
    cenas.forEach((c, i) => {
      som.current!.baixar(`/cartao-natal/narracao/${variante}/${i + 1}.mp3`);
      const img = new Image(); img.src = c.foto;
    });
    return () => { som.current?.parar(); if (timer.current) clearTimeout(timer.current); };
  }, [cenas, roteiro.musica, variante]);

  const irPara = useCallback(async function ir(i: number): Promise<void> {
    if (timer.current) clearTimeout(timer.current);
    if (i >= cenas.length) { setFase('fim'); setExplosao(e => e + 1); return; }
    setAtual(i);
    const proxima = () => { timer.current = setTimeout(() => ir(i + 1), PAUSA_ENTRE_CENAS); };
    const ms = som.current ? await som.current.falar(`/cartao-natal/narracao/${variante}/${i + 1}.mp3`, proxima) : 0;
    if (ms > 0) setDuracao(ms + PAUSA_ENTRE_CENAS);
    else { setDuracao(SEM_AUDIO_MS); timer.current = setTimeout(() => ir(i + 1), SEM_AUDIO_MS); }
  }, [cenas.length, variante]);

  const abrir = () => {
    som.current?.destravar();
    som.current?.mudo(mudo);
    som.current?.tocarMusica(roteiro.musica);
    // O presente abre (tampa voa, luz e brilhos) e so depois comeca a historia.
    setFase('abrindo');
    setTimeout(() => setExplosao(e => e + 1), 450);
    timer.current = setTimeout(() => { setFase('historia'); irPara(0); }, 1900);
  };

  const deNovo = () => { som.current?.pararFala(); setFase('historia'); irPara(0); };
  const alternarMudo = () => { const m = !mudo; setMudo(m); som.current?.mudo(m); };

  const primeira = cenas[0] as Cena;
  const cena = cenas[atual] ?? primeira;
  const final = cenas[cenas.length - 1] ?? primeira;

  return (
    <main className="fixed inset-0 overflow-clip bg-[#0A1626] font-display text-white">
      {/* fundo do computador: a foto da cena, borrada */}
      <div className="absolute inset-0 scale-110 bg-cover bg-center opacity-40 blur-2xl transition-[background-image] duration-1000"
        style={{ backgroundImage: `url(${fase === 'capa' || fase === 'abrindo' ? primeira.foto : fase === 'fim' ? final.foto : cena.foto})` }} />

      <div className="relative mx-auto h-full w-full overflow-clip sm:my-[2vh] sm:h-[96vh] sm:max-w-[54vh] sm:rounded-[28px] sm:shadow-2xl sm:ring-1 sm:ring-white/10">
        {/* fotos das cenas */}
        {cenas.map((c, i) => {
          const ativa = (fase === 'historia' && i === atual) || (fase === 'fim' && i === cenas.length - 1) || ((fase === 'capa' || fase === 'abrindo') && i === 0);
          return (
            <div key={c.foto + i} className="absolute inset-0 transition-opacity duration-1000" style={{ opacity: ativa ? 1 : 0 }}>
              <div
                key={ativa ? `${fase}-${atual}` : 'parada'}
                className={`absolute inset-0 bg-cover ${ativa ? (i % 2 ? 'pili-pan-esq' : 'pili-pan-dir') : ''}`}
                style={{ backgroundImage: `url(${c.foto})`, animationDuration: `${Math.max(7000, duracao + 1500)}ms` }}
              />
            </div>
          );
        })}
        {/* escurecimento para o texto */}
        <div className={`absolute inset-0 transition-colors duration-700 ${fase === 'historia' ? 'bg-gradient-to-t from-[#071222]/95 via-[#071222]/20 to-[#071222]/55' : 'bg-[#071222]/75'}`} />
        <div className="pili-brilho-luz pointer-events-none absolute inset-0 mix-blend-screen" />

        <canvas ref={canvas} className="pointer-events-none absolute inset-0 z-20 h-full w-full" />
        <Guirlanda />
        <MonteDeNeve />
        {fase === 'historia' && atual % 2 === 1 && <Bolas key={`b${atual}`} />}
        {((fase === 'historia' && atual % 2 === 0) || fase === 'fim') && <Treno key={`t${fase}${atual}`} />}

        {/* topo: progresso e marca */}
        {fase === 'historia' && (
          <div className="absolute inset-x-0 top-[4.6rem] z-30 px-4">
            <div className="flex gap-1.5">
              {cenas.map((_, i) => (
                <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                  <div key={i === atual ? `p${atual}` : `q${i}`}
                    className={i < atual ? 'h-full w-full bg-white' : i === atual ? 'pili-progresso h-full bg-white' : 'h-full w-0'}
                    style={i === atual ? { animationDuration: `${duracao}ms` } : undefined} />
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between">
              <LogoComGorro className="h-7" />
              <button onClick={alternarMudo} aria-label={mudo ? 'Ligar o som' : 'Desligar o som'}
                className="grid h-10 w-10 place-items-center rounded-full bg-black/35 text-lg backdrop-blur">
                <IconeSom mudo={mudo} />
              </button>
            </div>
          </div>
        )}

        {/* CAPA: um presente da PILI */}
        {(fase === 'capa' || fase === 'abrindo') && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center px-8 text-center">
            <div className={`flex flex-col items-center transition-opacity duration-500 ${fase === 'abrindo' ? 'opacity-0' : ''}`}>
              <span className="pili-surge"><LogoComGorro className="h-11" /></span>
              <p className="pili-surge mt-2 text-xs font-semibold tracking-wide text-white/75" style={{ animationDelay: '.2s' }}>
                Tombadores e coletores de grãos, desde 1979
              </p>
              <h1 className="pili-surge pili-ouro mt-7 text-[2.6rem] font-black leading-[1.05] tracking-tight" style={{ animationDelay: '.4s' }}>
                Você ganhou<br />um presente!
              </h1>
            </div>

            <button onClick={fase === 'capa' && noNavegador ? abrir : undefined} aria-label="Abrir o presente"
              className={`pili-surge relative mt-10 h-48 w-48 ${fase === 'capa' ? 'pili-balanca cursor-pointer' : ''}`}
              style={{ animationDelay: '.6s' }}>
              {/* luz que sai do presente */}
              <span className={`pili-raios absolute left-1/2 top-1/2 -z-10 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full ${fase === 'abrindo' ? 'pili-raios-on' : ''}`} />
              {/* caixa */}
              <span className={`absolute inset-x-3 bottom-0 top-14 rounded-md shadow-2xl ${fase === 'abrindo' ? 'pili-caixa-abre' : ''}`}
                style={{ background: `linear-gradient(160deg, #ff2b37 0%, ${VERMELHO} 45%, #9c0410 100%)` }}>
                <span className="absolute inset-y-0 left-1/2 w-7 -translate-x-1/2" style={{ background: `linear-gradient(90deg, #b8862c, ${OURO}, #fff0c2, ${OURO}, #b8862c)` }} />
                {/* etiqueta com o simbolo da PILI */}
                <span className="absolute bottom-4 right-3 grid h-11 w-11 rotate-6 place-items-center rounded-md bg-white shadow">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/cartao-natal/simbolo-pili.png" alt="" className="h-7 w-7 object-contain" />
                </span>
              </span>
              {/* tampa com laco */}
              <span className={`absolute inset-x-0 top-9 h-9 rounded-md shadow-xl ${fase === 'abrindo' ? 'pili-tampa-voa' : ''}`}
                style={{ background: `linear-gradient(180deg, #ff3b46, ${VERMELHO})` }}>
                <span className="absolute inset-y-0 left-1/2 w-7 -translate-x-1/2" style={{ background: `linear-gradient(90deg, #b8862c, ${OURO}, #fff0c2, ${OURO}, #b8862c)` }} />
                <span className="absolute -top-9 left-1/2 h-10 w-12 -translate-x-[95%] -rotate-[28deg] rounded-[60%_10%_60%_10%] border-[7px]" style={{ borderColor: OURO }} />
                <span className="absolute -top-9 left-1/2 h-10 w-12 -translate-x-[5%] rotate-[28deg] rounded-[10%_60%_10%_60%] border-[7px]" style={{ borderColor: OURO }} />
                <span className="absolute -top-3 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full" style={{ background: OURO }} />
              </span>
            </button>

            <p className={`pili-surge mt-10 text-lg font-bold transition-opacity duration-300 ${fase === 'abrindo' ? 'opacity-0' : ''}`} style={{ animationDelay: '.9s' }}>
              {noNavegador ? 'Toque no presente para abrir' : 'Carregando…'}
            </p>
            <p className={`pili-surge mt-1 text-xs text-white/60 ${fase === 'abrindo' ? 'opacity-0' : ''}`} style={{ animationDelay: '1.1s' }}>Com som: ligue o volume</p>
          </div>
        )}

        {/* CENAS */}
        {fase === 'historia' && (
          <div key={atual} className="absolute inset-x-0 bottom-0 z-30 px-6 pb-14">
            <span className="pili-sobe inline-block rounded-full px-3 py-1 text-xs font-bold tracking-wide"
              style={{ background: VERMELHO }}>
              PILI · Natal 2026
            </span>
            <h2 className="mt-4 text-[2.6rem] font-black leading-[1.02] tracking-tight drop-shadow-lg" style={atual === cenas.length - 1 ? { color: AMARELO } : undefined}>
              {cena.titulo.split(' ').map((p, k) => (
                <span key={k} className={`${animado ? 'pili-pula' : 'pili-sobe'} mr-[0.25em] inline-block`} style={{ animationDelay: `${0.15 + k * 0.12}s` }}>{p}</span>
              ))}
            </h2>
            <div className="pili-risco mt-3 h-1 w-16 rounded-full" style={{ background: AMARELO }} />
            <p className="pili-sobe mt-3 text-lg font-medium text-white/90 drop-shadow" style={{ animationDelay: '.6s' }}>{cena.texto}</p>
          </div>
        )}

        {/* FIM */}
        {fase === 'fim' && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center px-7 text-center">
            <span className="pili-surge"><LogoComGorro className="h-12" /></span>
            <h2 className="pili-surge pili-ouro mt-8 text-6xl font-black leading-none tracking-tight" style={{ animationDelay: '.2s' }}>Feliz Natal</h2>
            <p className="pili-surge mt-3 text-xl font-semibold" style={{ animationDelay: '.4s' }}>e um próspero 2027</p>
            <p className="pili-surge mt-6 max-w-sm text-[15px] leading-relaxed text-white/85" style={{ animationDelay: '.6s' }}>
              Obrigado pela confiança e pela parceria em 2026. Seguimos juntos, safra após safra.
            </p>
            <div className="pili-surge mt-8 flex flex-wrap justify-center gap-3" style={{ animationDelay: '.85s' }}>
              <button onClick={deNovo} className="rounded-full px-6 py-3 font-bold" style={{ background: VERMELHO }}>Ver de novo</button>
              <a href="/pt-BR"
                className="rounded-full border border-white/40 px-6 py-3 font-bold backdrop-blur">Conheça a PILI</a>
            </div>
            <p className="pili-surge mt-10 text-xs tracking-wide text-white/60" style={{ animationDelay: '1.1s' }}>
              M. B. PILI Equipamentos Industriais · Erechim-RS
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
