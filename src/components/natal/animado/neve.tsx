"use client";

import { useEffect, useRef } from 'react';

/**
 * Ceu do cartao animado (canvas, sem filtro CSS): estrelas piscando no alto,
 * neve caindo e, no fim, chuva de confete dourado, vermelho, verde e branco.
 * Com "reduzir movimento", so as estrelas paradas.
 */
const CORES_CONFETE = ['#F5C400', '#FFD45C', '#FFFFFF', '#1F7A4D', '#7CE0A3', '#FFE9A8'];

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

    const estrelas = Array.from({ length: 70 }, () => ({
      x: Math.random(), y: Math.random() * 0.55, r: 0.6 + Math.random() * 1.4, fase: Math.random() * 6.3,
    }));
    const flocos = Array.from({ length: 150 }, () => ({
      x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3,
      v: 22 + Math.random() * 46, f: Math.random() * 6,
    }));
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
        const a = parado ? 0.7 : 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(agora / 700 + e.fase * 3));
        ctx.fillStyle = `rgba(255,244,214,${a.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(e.x * w, e.y * h, e.r, 0, Math.PI * 2); ctx.fill();
      }
      if (parado) return;

      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const f of flocos) {
        f.y += (f.v * dt) / h;
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        const x = f.x * w + Math.sin(agora / 1500 + f.f) * 16;
        ctx.beginPath(); ctx.arc(x, f.y * h, f.r, 0, Math.PI * 2); ctx.fill();
      }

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
