"use client";

import { useEffect, useRef } from 'react';

/**
 * Ceu do cartao animado (canvas, sem filtro CSS): estrelas de tamanhos
 * variados piscando no alto (algumas com brilho em cruz), neve caindo em tres
 * profundidades (longe: pequena, lenta e apagada; perto: grande, rapida e
 * desfocada) e, no fim, chuva de confete dourado, vermelho, verde e branco.
 * Os flocos sao um sprite desenhado uma vez (drawImage e barato a 60 fps).
 * Com "reduzir movimento", so as estrelas paradas.
 */
const CORES_CONFETE = ['#F5C400', '#FFD45C', '#FFFFFF', '#1F7A4D', '#7CE0A3', '#FFE9A8'];
/** Camadas de neve: quantidade, raio, velocidade (px/s), balanco e opacidade. */
const CAMADAS = [
  { n: 90, r: [0.7, 1.4], v: [12, 22], balanco: 6, a: 0.5 },
  { n: 60, r: [1.6, 2.6], v: [26, 44], balanco: 12, a: 0.85 },
  { n: 16, r: [4, 6.5], v: [58, 86], balanco: 22, a: 0.45 },
] as const;

function sprite(raio: number, suave: number) {
  const c = document.createElement('canvas');
  c.width = c.height = raio * 2;
  const g = c.getContext('2d')!;
  const rg = g.createRadialGradient(raio, raio, 0, raio, raio, raio);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(suave, 'rgba(255,255,255,0.9)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, raio * 2, raio * 2);
  return c;
}

export function Neve({ confete }: { confete: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const comConfete = useRef(confete);
  useEffect(() => { comConfete.current = confete; }, [confete]);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, raf = 0, antes = performance.now();
    const ajustar = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    ajustar();
    const ro = new ResizeObserver(ajustar);
    ro.observe(cv);

    const nitido = sprite(32, 0.45);
    const desfocado = sprite(32, 0.1);
    const brilho = sprite(32, 0.02);
    const entre = (a: readonly [number, number]) => a[0] + Math.random() * (a[1] - a[0]);

    const estrelas = Array.from({ length: 80 }, (_, i) => ({
      x: Math.random(), y: Math.random() * 0.55,
      r: i < 8 ? 1.6 + Math.random() * 0.8 : 0.4 + Math.random() ** 2 * 1.4,
      cruz: i < 8, fase: Math.random() * 6.3, ritmo: 500 + Math.random() * 700,
    }));
    const flocos = CAMADAS.flatMap((c, k) => Array.from({ length: c.n }, () => ({
      k, x: Math.random(), y: Math.random(), r: entre(c.r), v: entre(c.v), f: Math.random() * 6,
    })));
    const confetes = Array.from({ length: 120 }, (_, i) => ({
      x: Math.random(), y: -Math.random(), v: 90 + Math.random() * 140, giro: Math.random() * 6.3,
      vg: (Math.random() * 2 - 1) * 6, larg: 5 + Math.random() * 6, cor: CORES_CONFETE[i % CORES_CONFETE.length]!,
      ativo: false,
    }));

    const quadro = (agora: number) => {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      ctx.clearRect(0, 0, w, h);

      for (const e of estrelas) {
        const a = parado ? 0.75 : 0.3 + 0.6 * (0.5 + 0.5 * Math.sin(agora / e.ritmo + e.fase * 3));
        const x = e.x * w, y = e.y * h;
        ctx.globalAlpha = a;
        if (e.cruz) {
          const t = e.r * 5;
          ctx.drawImage(brilho, x - t, y - t, t * 2, t * 2);
          ctx.fillStyle = '#FFF4D6';
          ctx.fillRect(x - t * 1.3, y - 0.5, t * 2.6, 1);
          ctx.fillRect(x - 0.5, y - t * 1.3, 1, t * 2.6);
        }
        ctx.fillStyle = '#FFF4D6';
        ctx.beginPath(); ctx.arc(x, y, e.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (parado) return;

      for (const f of flocos) {
        const c = CAMADAS[f.k]!;
        f.y += (f.v * dt) / h;
        if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); }
        const x = f.x * w + Math.sin(agora / 1600 + f.f) * c.balanco;
        const d = f.r * 2.4;
        ctx.globalAlpha = c.a;
        ctx.drawImage(f.k === 2 ? desfocado : nitido, x - d / 2, f.y * h - d / 2, d, d);
      }
      ctx.globalAlpha = 1;

      for (const c of confetes) {
        if (!c.ativo) {
          if (!comConfete.current) continue;
          c.ativo = true; c.y = -Math.random() * 0.6; c.x = Math.random();
        }
        c.y += (c.v * dt) / h;
        c.giro += c.vg * dt;
        if (c.y > 1.05) {
          if (comConfete.current) { c.y = -0.05; c.x = Math.random(); } else { c.ativo = false; continue; }
        }
        ctx.save();
        ctx.translate(c.x * w + Math.sin(agora / 600 + c.giro) * 10, c.y * h);
        ctx.rotate(c.giro);
        ctx.fillStyle = c.cor;
        ctx.fillRect(-c.larg / 2, -c.larg * 0.3, c.larg, c.larg * 0.6 * Math.abs(Math.cos(c.giro * 1.7)) + 1);
        ctx.restore();
      }
      raf = requestAnimationFrame(quadro);
    };
    raf = requestAnimationFrame(quadro);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />;
}
