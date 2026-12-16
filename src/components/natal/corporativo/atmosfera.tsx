"use client";

import { useEffect, useRef } from 'react';

/**
 * Atmosfera de Natal do cartao corporativo, sobre as fotos: luzes desfocadas
 * (bokeh) douradas e vermelhas subindo devagar e neve fina caindo.
 * Daniel, 16/12/2026: "precisa ser mais natalino a tela", sem perder o sobrio.
 *
 * A quantidade muda por cena (props) sem recriar o canvas: as particulas
 * existem desde o comeco e so as N primeiras aparecem, com fade.
 * O desfoque e desenhado (gradiente radial); filtro CSS animado trava celular.
 * Com "reduzir movimento", fica um quadro parado.
 */
const MAX_LUZES = 36;
const MAX_FLOCOS = 130;
const CORES = ['226,182,90', '255,226,170', '227,6,19', '226,182,90', '255,244,224'];

export function Atmosfera({ luzes, neve }: { luzes: number; neve: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const alvo = useRef({ luzes, neve });
  useEffect(() => { alvo.current = { luzes, neve }; }, [luzes, neve]);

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

    const bokeh = Array.from({ length: MAX_LUZES }, (_, i) => ({
      x: Math.random(), y: Math.random(), r: 8 + Math.random() * 30,
      v: 0.006 + Math.random() * 0.014, fase: Math.random() * 6.3, cor: CORES[i % CORES.length]!,
      a: 0,
    }));
    const flocos = Array.from({ length: MAX_FLOCOS }, () => ({
      x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.5,
      v: 10 + Math.random() * 22, fase: Math.random() * 6.3, a: 0,
    }));

    const quadro = (t: number) => {
      const dt = Math.min(0.05, (t - antes) / 1000);
      antes = t;
      ctx.clearRect(0, 0, w, h);
      const { luzes: nL, neve: nN } = alvo.current;
      const menor = Math.min(w, h);

      bokeh.forEach((l, i) => {
        l.a += ((i < nL ? 1 : 0) - l.a) * (parado ? 1 : Math.min(1, dt * 1.2));
        if (l.a < 0.01) return;
        l.y -= l.v * dt;
        if (l.y < -0.1) { l.y = 1.1; l.x = Math.random(); }
        const px = l.x * w + Math.sin(t / 2600 + l.fase) * 14;
        const py = l.y * h;
        const r = l.r * (menor / 800 + 0.4);
        const brilho = (0.16 + 0.1 * Math.sin(t / 1400 + l.fase)) * l.a;
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, `rgba(${l.cor},${brilho + 0.2 * l.a})`);
        g.addColorStop(0.4, `rgba(${l.cor},${brilho})`);
        g.addColorStop(1, `rgba(${l.cor},0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      });

      flocos.forEach((f, i) => {
        f.a += ((i < nN ? 1 : 0) - f.a) * (parado ? 1 : Math.min(1, dt * 0.8));
        if (f.a < 0.01) return;
        f.y += (f.v * dt) / Math.max(h, 1);
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        const px = f.x * w + Math.sin(t / 1800 + f.fase) * 10;
        ctx.fillStyle = `rgba(255,255,255,${0.7 * f.a})`;
        ctx.beginPath(); ctx.arc(px, f.y * h, f.r, 0, Math.PI * 2); ctx.fill();
      });

      if (!parado) raf = requestAnimationFrame(quadro);
    };
    raf = requestAnimationFrame(quadro);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />;
}
