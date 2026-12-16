"use client";
/* eslint-disable @next/next/no-img-element -- fotos locais em cartoes animados; o next/image nao ajuda aqui */

import { useEffect, useState } from 'react';
import ROTEIRO from './roteiro.json';
import { semPausas, useRoteiro } from '../use-roteiro';
import { PalcoTombador, type EstadoPalco } from './palco-tombador';
import { Neve } from './neve';
import { Varal } from './varal';
import s from './animado.module.css';

/**
 * pili.ind.br/natal/animado: a versao FESTIVA.
 *
 * Daniel, 16/12/2026: "uma versao corporativa e outra animada; totalmente
 * diferentes; preciso do produto". Aqui o produto e o personagem: um tombador
 * PILI desenhado levanta um caminhao (de gorro) carregado de presentes, que
 * caem na moega e viram estrelas. As fotos reais dos tombadores e coletores
 * entram como cartoes. Ceu vermelho da PILI com estrelas, horizonte de neve
 * com pinheiros e casinhas, varal de luzes no alto e, no fim, a arvore com a
 * estrela e chuva de confete ("precisa ser mais natalino a tela", 16/12).
 * Archivo condensada bem pesada.
 * - Tela larga: texto a esquerda, palco a direita.
 * - Celular em pe: texto em cima, palco embaixo.
 */
const FALAS = ROTEIRO.cenas.map(c => semPausas(c.fala));
const LEGENDAS: Record<string, string> = {
  '/cartao-natal/fotos/tombador-ceu.jpg': 'Tombador PILI',
  '/cartao-natal/fotos/tombador-30.jpg': 'Tombador de 30 m',
  '/cartao-natal/fotos/descarga.jpg': 'Descarga na moega',
  '/catalogo/coletor-movel-2.jpg': 'Coletor móvel',
  '/catalogo/coletor-fixo.jpg': 'Coletor fixo',
  '/cartao-natal/fotos/galpao.jpg': 'Fábrica, Erechim (RS)',
};

/** Conta de 1979 ate 2026 quando a cena de Erechim entra. */
function Ano({ ativo }: { ativo: boolean }) {
  const [ano, setAno] = useState(1979);
  useEffect(() => {
    if (!ativo) return;
    let raf = 0;
    const t0 = performance.now();
    const passo = (t: number) => {
      const k = Math.min(1, (t - t0) / 2600);
      const suave = 1 - (1 - k) ** 3;
      setAno(Math.round(1979 + suave * (2026 - 1979)));
      if (k < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(raf); };
  }, [ativo]);
  return <span className={s.ano} aria-label="De 1979 a 2026">{ativo ? ano : 1979}</span>;
}

export default function CartaoAnimado() {
  const r = useRoteiro({ versao: 'animado', musica: ROTEIRO.musica, falas: FALAS, respiro: 900 });
  const [abrindo, setAbrindo] = useState(false);
  const c = ROTEIRO.cenas[r.cena] ?? ROTEIRO.cenas[0]!;
  const estado: EstadoPalco = r.etapa === 'capa' ? 'capa' : r.etapa === 'fim' ? 'final' : (c.palco as EstadoPalco);
  const comFotos = estado === 'fotos' || estado === 'coletor' || estado === 'erechim';
  const fotos = r.etapa === 'cena' && 'fotos' in c ? (c.fotos as string[]) : [];

  const abrir = () => {
    if (abrindo) return;
    setAbrindo(true);
    r.comecar(1100);
  };
  const deNovo = () => { setAbrindo(false); r.reiniciar(); };

  return (
    <main className={s.palco} data-etapa={r.etapa} data-estado={estado}>
      {/* Palco (paisagem de neve + tombador): sempre na tela, inclusive na capa. */}
      <div className={s.fundo} aria-hidden={r.etapa === 'capa'}>
        <div className={s.palcoSvg}>
          <PalcoTombador estado={estado} />
        </div>
      </div>
      <Neve confete={r.etapa === 'fim' || (r.etapa === 'cena' && estado === 'final')} />
      <Varal className={s.varal} bolas={s.bolas} />

      <header className={s.topo}>
        <img src="/cartao-natal/logo-pili-branco.png" alt="PILI" className={s.logo} width={110} height={37} />
        {r.etapa === 'cena' && (
          <button type="button" className={s.som} onClick={r.alternarMudo} aria-pressed={r.mudo}>
            {r.mudo ? 'Ligar o som' : 'Sem som'}
          </button>
        )}
      </header>

      {r.etapa === 'capa' && (
        <section className={s.capa} data-abrindo={abrindo}>
          <div className={s.capaTexto}>
            <h1 className={s.capaTitulo}><span className={s.linha}>O nosso maior</span> <span className={s.linha}>presente em</span> <span className={s.linha}>2026 foi você.</span></h1>
            <p className={s.capaApoio}>Toque para abrir a nossa mensagem de Natal. Com som fica melhor.</p>
          </div>
          <button type="button" className={s.presente} onClick={abrir} aria-label="Abrir a mensagem de Natal">
            <svg viewBox="-50 -40 340 300" aria-hidden>
              {/* guirlanda atras do presente */}
              <g className={s.guirlanda}>
                {Array.from({ length: 40 }, (_, i) => {
                  const a = (i / 40) * Math.PI * 2;
                  return <circle key={i} cx={Math.round(120 + Math.cos(a) * 128)} cy={Math.round(130 + Math.sin(a) * 128)} r={i % 2 ? 22 : 19}
                    fill={i % 3 ? '#1F7A4D' : '#14532D'} />;
                })}
                {Array.from({ length: 14 }, (_, i) => {
                  const a = (i / 14) * Math.PI * 2 + 0.2;
                  return <circle key={`b${i}`} cx={Math.round(120 + Math.cos(a) * 132)} cy={Math.round(130 + Math.sin(a) * 132)} r={5}
                    fill={i % 2 ? '#E30613' : '#F5C400'} className={s.baga} style={{ animationDelay: `${(i % 4) * 0.3}s` }} />;
                })}
                <path d="M120 250 C96 226 70 250 92 262 Z M120 250 C144 226 170 250 148 262 Z" fill="#E30613" />
              </g>
              <ellipse cx="120" cy="226" rx="92" ry="9" fill="#5F0C00" opacity=".55" />
              <rect x="34" y="96" width="172" height="128" rx="6" fill="#F5C400" />
              <rect x="150" y="96" width="56" height="128" fill="#D4A800" />
              <rect x="108" y="96" width="24" height="128" fill="#FFFFFF" />
              <g className={s.tampa}>
                <rect x="24" y="70" width="192" height="34" rx="6" fill="#FFE36A" />
                <rect x="160" y="70" width="56" height="34" fill="#F5C400" />
                <rect x="106" y="70" width="28" height="34" fill="#FFFFFF" />
                <path d="M120 70 C92 22 52 38 72 62 C80 70 104 72 120 70 C136 72 160 70 168 62 C188 38 148 22 120 70Z" fill="#FFFFFF" />
                <circle cx="120" cy="66" r="9" fill="#F7F7F7" />
              </g>
            </svg>
            <span className={s.abrirRotulo}>Abrir</span>
          </button>
        </section>
      )}

      {r.etapa !== 'capa' && (
        <div className={s.cena}>
          <section className={s.texto} aria-live="polite">
            <h2 className={s.titulo} key={`${r.etapa}-${r.cena}`}>
              {(r.etapa === 'fim' ? 'Feliz Natal!' : c.titulo).split(' ').map((p, i) => (
                <span key={i} className={s.palavra} style={{ animationDelay: `${i * 0.12}s` }}>{p}</span>
              ))}
            </h2>
            {r.etapa === 'cena' && <p className={s.legenda} data-visivel={r.falando}>{FALAS[r.cena]}</p>}
            {r.etapa === 'fim' && (
              <>
                <p className={s.legenda} data-visivel>Que 2027 venha com safra cheia. Um abraço da família PILI.</p>
                <div className={s.acoes}>
                  <button type="button" className={s.botao} onClick={deNovo}>Ver de novo</button>
                  <a className={s.botaoClaro} href="https://www.pili.ind.br">Conhecer a PILI</a>
                </div>
              </>
            )}
            {r.etapa === 'cena' && (
              <nav className={s.cenas} aria-label="Cenas">
                {ROTEIRO.cenas.map((cena, i) => (
                  <button key={i} type="button" className={s.cenaBotao} onClick={() => r.irPara(i)}
                    aria-label={`Cena ${i + 1}: ${cena.titulo}`} aria-current={i === r.cena}>
                    <span className={s.pilula}>
                      <span className={s.enche}
                        data-estado={i < r.cena ? 'feita' : i === r.cena && r.duracao ? 'andando' : 'vazia'}
                        style={i === r.cena && r.duracao ? { animationDuration: `${r.duracao}ms` } : undefined} />
                    </span>
                  </button>
                ))}
              </nav>
            )}
          </section>

          <div className={s.area}>
            {comFotos && (
              <div className={s.cartoes} data-qtd={fotos.length} key={r.cena}>
                {estado === 'erechim' && <Ano ativo />}
                {fotos.map((f, i) => (
                  <figure key={f} className={s.cartao} style={{ animationDelay: `${0.15 + i * 0.28}s` }}>
                    <img src={f} alt={LEGENDAS[f] ?? ''} />
                    <figcaption>{LEGENDAS[f]}</figcaption>
                  </figure>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
