"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { SomNatal } from './audio-natal';

/**
 * Andamento das cenas, igual nos dois cartoes (a cara de cada um fica no
 * componente dele):
 * - se existir a narracao da cena (audio-natal.ts), a cena dura a fala + um respiro;
 * - sem narracao, dura o tempo de leitura do texto na tela + o respiro.
 */
export type Etapa = 'capa' | 'cena' | 'fim';

/**
 * As falas do roteiro.json levam "/" para marcar as pausas da gravacao
 * (docs/roteiro-narracao-natal.md). Na tela, as barras saem.
 */
export function semPausas(fala: string): string {
  return fala.replace(/\s*\/+\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

interface Opcoes {
  versao: 'corporativo' | 'animado';
  musica: string;
  falas: string[];
  /** Respiro depois da fala, em ms. */
  respiro: number;
}

export function useRoteiro({ versao, musica, falas, respiro }: Opcoes) {
  const som = useRef<SomNatal | null>(null);
  const [etapa, setEtapa] = useState<Etapa>('capa');
  const [cena, setCena] = useState(0);
  /** O texto da cena ja esta na tela (entra logo depois do titulo e fica ate a cena passar). */
  const [falando, setFalando] = useState(false);
  const [mudo, setMudo] = useState(false);
  /** Duracao total da cena (fala + respiro) em ms, para a barra de progresso. 0 = ainda nao se sabe. */
  const [duracao, setDuracao] = useState(0);
  const relogio = useRef<number | undefined>(undefined);
  const total = falas.length;

  const url = useCallback((n: number) => `/cartao-natal/narracao/${versao}/${n + 1}.mp3`, [versao]);

  // Baixa tudo enquanto a pessoa ainda olha a capa.
  useEffect(() => {
    const s = new SomNatal();
    som.current = s;
    s.baixar(musica);
    falas.forEach((_, i) => s.baixar(url(i)));
    return () => { s.parar(); window.clearTimeout(relogio.current); };
  }, [musica, falas, url]);

  const irPara = useCallback((n: number) => {
    window.clearTimeout(relogio.current);
    som.current?.pararFala();
    setFalando(false);
    setDuracao(0);
    if (n >= total) {
      setEtapa('fim');
      som.current?.encerrarMusica(6);
      return;
    }
    setEtapa('cena');
    setCena(Math.max(0, n));
  }, [total]);

  // Cada cena: mostra o texto (e toca a gravacao, se houver) e, no fim, respira e passa.
  useEffect(() => {
    if (etapa !== 'cena') return;
    let vivo = true;
    const s = som.current;
    // Passa uma vez so: pelo fim da fala ou pelo relogio de seguranca, o que vier primeiro.
    let passou = false;
    const proxima = () => { if (!vivo || passou) return; passou = true; relogio.current = window.setTimeout(() => irPara(cena + 1), respiro); };
    // ~180 palavras por minuto, mais o tempo de o olho chegar ao texto.
    const leitura = () => Math.max(4000, 1600 + (falas[cena] ?? "").split(/\s+/).length * 330);
    let seguranca = 0;
    const comeco = window.setTimeout(async () => {
      if (!vivo) return;
      setFalando(true);
      const ms = s ? await s.falar(url(cena), () => { if (vivo) proxima(); }) : 0;
      if (!vivo) return;
      setDuracao((ms || leitura()) + respiro);
      // Sem voz, passa pelo tempo de leitura; com voz, o relogio so garante que o cartao nunca trava.
      seguranca = window.setTimeout(() => { if (vivo) proxima(); }, ms ? ms + 1500 : leitura());
    }, 450);
    return () => { vivo = false; window.clearTimeout(comeco); window.clearTimeout(seguranca); };
  }, [etapa, cena, falas, respiro, irPara, url]);

  /** O toque de abrir: destrava o som e comeca. */
  const comecar = useCallback((atrasoMs = 0) => {
    const s = som.current;
    if (s) { s.destravar(); void s.tocarMusica(musica); }
    window.clearTimeout(relogio.current);
    if (atrasoMs > 0) relogio.current = window.setTimeout(() => irPara(0), atrasoMs);
    else irPara(0);
  }, [irPara, musica]);

  const reiniciar = useCallback(() => {
    const s = som.current;
    if (s) { s.destravar(); void s.tocarMusica(musica); }
    irPara(0);
  }, [irPara, musica]);

  const alternarMudo = useCallback(() => {
    setMudo(m => { som.current?.mudo(!m); return !m; });
  }, []);

  // Teclado: setas e espaco andam; M tira o som.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (etapa !== 'cena') return;
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); irPara(cena + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); irPara(cena - 1); }
      else if (e.key.toLowerCase() === 'm') alternarMudo();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [etapa, cena, irPara, alternarMudo]);

  return { etapa, cena, total, falando, mudo, duracao, comecar, reiniciar, irPara, alternarMudo };
}
