"use client";
/* eslint-disable @next/next/no-img-element -- fotos locais em tela cheia, trocadas por fade; o next/image nao ajuda aqui */

import ROTEIRO from './roteiro.json';
import { semPausas, useRoteiro } from '../use-roteiro';
import { useCampanha } from '../use-campanha';
import { Atmosfera } from './atmosfera';
import { EstrelaFina, Guirlanda, Ramo } from './ornamentos';
import s from './corporativo.module.css';

/**
 * pili.ind.br/natal: a versao CORPORATIVA, um filme institucional curto de Natal.
 *
 * Daniel, 16/12/2026: "precisam ser pra tela grande e pequena; uma versao
 * corporativa e outra animada; totalmente diferentes; preciso do produto" e
 * "precisa ser mais natalino a tela; um mais sobrio e outro mais festivo".
 *
 * O produto e a imagem: fotos reais dos tombadores e coletores, uma por cena,
 * com camera lenta. Por cima, um Natal elegante: luzes desfocadas douradas e
 * vermelhas, neve fina em algumas cenas, ramos de pinheiro com luzinhas nos
 * cantos e, na capa e no fim, a guirlanda em traco fino dourado.
 * - Tela larga: foto na tela toda e o texto no terco de baixo, como cinema.
 * - Celular em pe: foto em cima e o texto num painel embaixo, sem cobrir o
 *   equipamento.
 * Paleta: grafite, dourado, vermelho PILI e verde-pinheiro escuro.
 * A narracao de cada cena vem de audio-natal.ts (voz escolhida pelo Daniel).
 */
const FALAS = ROTEIRO.cenas.map(c => semPausas(c.fala));
const CAPA = '/catalogo/sobre.jpg';
const FINAL = '/cartao-natal/fotos/tombador-caminhao.jpg';
/** Cenas com neve fina (as outras ficam so com as luzes, para nao cansar). */
const COM_NEVE = new Set([0, 3, 5]);

export default function CartaoCorporativo() {
  const r = useRoteiro({ versao: 'corporativo', musica: ROTEIRO.musica, falas: FALAS, respiro: 1500 });
  const campanha = useCampanha(r.etapa);
  const c = ROTEIRO.cenas[r.cena] ?? ROTEIRO.cenas[0]!;
  const emCena = r.etapa === 'cena';
  const luzes = emCena ? 14 : 32;
  const neve = emCena ? (COM_NEVE.has(r.cena) ? 70 : 0) : 110;

  return (
    <main className={s.palco} data-etapa={r.etapa}>
      {/* Fotos: todas montadas, so a da cena aparece (troca em fade, sem recarregar). */}
      <div className={s.fotos} aria-hidden>
        <img src={CAPA} alt="" className={s.foto} data-ativa={r.etapa === 'capa'} style={{ objectPosition: '60% 50%' }} />
        {ROTEIRO.cenas.map((cena, i) => (
          <img key={cena.foto} src={cena.foto} alt="" className={s.foto}
            data-ativa={emCena && r.cena === i}
            style={{ objectPosition: cena.foco }} />
        ))}
        <img src={FINAL} alt="" className={s.foto} data-ativa={r.etapa === 'fim'} style={{ objectPosition: '55% 45%' }} />
        <div className={s.veu} />
        <Atmosfera luzes={luzes} neve={neve} />
      </div>

      <Ramo className={s.ramoTopo} />
      <Ramo className={s.ramoBase} />

      <header className={s.topo}>
        <div className={s.marca}>
          <img src="/cartao-natal/logo-pili-branco.png" alt="PILI" className={s.logo} width={110} height={37} />
          <span className={s.filete} aria-hidden />
          <EstrelaFina className={s.estrela} />
        </div>
        {emCena && (
          <button type="button" className={s.som} onClick={r.alternarMudo} aria-pressed={r.mudo}>
            {r.mudo ? 'Ligar o som' : 'Sem som'}
          </button>
        )}
      </header>

      {r.etapa === 'capa' && (
        <section className={s.capa}>
          <Guirlanda className={s.guirlandaCapa} />
          <div className={s.capaTexto}>
            <h1 className={s.capaTitulo}>Boas festas</h1>
            <p className={s.capaApoio}>Uma mensagem de Natal da PILI para você. Cerca de um minuto, com música.</p>
            <button type="button" className={s.assistir} onClick={() => r.comecar()} autoFocus>
              <span className={s.play} aria-hidden />
              Assistir com som
            </button>
          </div>
        </section>
      )}

      {emCena && (
        <section className={s.texto} aria-live="polite" key={r.cena}>
          <h2 className={s.titulo}>{c.titulo}</h2>
          <p className={s.legenda} data-visivel={r.falando}>{FALAS[r.cena]}</p>
        </section>
      )}

      {emCena && (
        <nav className={s.cenas} aria-label="Cenas">
          {ROTEIRO.cenas.map((cena, i) => (
            <button key={i} type="button" className={s.cenaBotao} onClick={() => r.irPara(i)}
              aria-label={`Cena ${i + 1}: ${cena.titulo}`} aria-current={i === r.cena}>
              <span className={s.trilho}>
                <span className={s.enche}
                  data-estado={i < r.cena ? 'feita' : i === r.cena && r.duracao ? 'andando' : 'vazia'}
                  style={i === r.cena && r.duracao ? { animationDuration: `${r.duracao}ms` } : undefined} />
              </span>
            </button>
          ))}
        </nav>
      )}

      {r.etapa === 'fim' && (
        <section className={s.fim}>
          <Guirlanda className={s.guirlandaFim} />
          <h2 className={s.fimTitulo}>Boas festas</h2>
          <p className={s.fimFrase}>Feliz Natal e uma safra farta em 2027.</p>
          <p className={s.fimAssina}>Da família PILI para a sua</p>
          <div className={s.acoes}>
            <button type="button" className={s.assistir} onClick={r.reiniciar}>Assistir de novo</button>
            <a className={s.link} href="https://www.pili.ind.br" onClick={campanha.clicouConhecer}>Conhecer a PILI</a>
          </div>
        </section>
      )}
    </main>
  );
}
