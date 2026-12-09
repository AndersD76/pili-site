import type { CSSProperties } from "react";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { X } from "lucide-react";
import { AberturaNatalControle } from "@/components/marketing/abertura-natal-controle";
import { ArvoreTrelica } from "@/components/marketing/arvore-trelica";
import { scriptAberturaNatal, temporadaNatal } from "@/lib/natal";

const TITULO_ID = "abertura-natal-titulo";

/**
 * Neve com posições fixas por índice: o HTML do servidor é sempre o mesmo e
 * os flocos se espalham pela tela sem sorteio (passo da razão áurea).
 */
const FLOCOS = Array.from({ length: 42 }, (_, i) => ({
  esquerda: `${((i * 61.803) % 100).toFixed(2)}%`,
  tamanho: 2 + (i % 3),
  duracao: `${9 + ((i * 7) % 8)}s`,
  atraso: `-${((i * 1.37) % 12).toFixed(2)}s`,
  opacidade: 0.25 + (i % 4) * 0.12,
  deriva: i % 2 === 0 ? "natal-neve-a" : "natal-neve-b",
}));

const sobe = (s: number) => ({ "--d": `${s}s` }) as CSSProperties;

/**
 * Abertura de Natal do site: de 1º de dezembro a 6 de janeiro, uma vez por
 * temporada para cada visitante. Fecha sozinha em alguns segundos.
 */
export async function AberturaNatal() {
  const temporada = temporadaNatal();
  if (!temporada) return null;
  const t = await getTranslations("natal");

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: scriptAberturaNatal(temporada.chave) }} />
      <AberturaNatalControle rotuloId={TITULO_ID}>
        <div className="natal-grade pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="natal-brilho pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="natal-neve pointer-events-none absolute inset-0" aria-hidden="true">
          {FLOCOS.map((f, i) => (
            <span
              key={i}
              className={`natal-floco absolute -top-3 rounded-full bg-pili-white ${f.deriva}`}
              style={{
                left: f.esquerda,
                width: f.tamanho,
                height: f.tamanho,
                opacity: f.opacidade,
                animationDuration: f.duracao,
                animationDelay: f.atraso,
              }}
            />
          ))}
        </div>

        <button
          type="button"
          data-natal-fechar
          className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-pili-cement transition-colors hover:bg-pili-white/10 hover:text-pili-white sm:right-6 sm:top-5"
        >
          {t("pular")}
          <X className="size-4" aria-hidden="true" />
        </button>

        {/* Em telas baixas o conteúdo rola dentro da abertura, sem cortar o botão. */}
        <div className="absolute inset-0 overflow-y-auto">
          <div className="relative mx-auto flex min-h-full w-full max-w-6xl flex-col items-center justify-center gap-4 px-6 pb-10 pt-14 lg:flex-row lg:gap-20 lg:py-10">
            <ArvoreTrelica className="h-[46vh] max-h-[440px] w-auto shrink-0 overflow-visible [@media(max-height:700px)]:h-[36vh] lg:h-[72vh] lg:max-h-[640px] lg:[@media(max-height:700px)]:h-[68vh]" />

            <div className="flex max-w-md flex-col items-center text-center lg:items-start lg:text-left">
              <Image
                src="/images/logo-pili-white.png"
                alt="PILI Industrial"
                width={1200}
                height={404}
                className="natal-sobe h-9 w-auto lg:h-12"
                style={sobe(2.6)}
              />
              <h2
                id={TITULO_ID}
                className="natal-sobe mt-4 font-display text-5xl font-bold tracking-tight text-pili-white lg:mt-8 lg:text-7xl"
                style={sobe(2.75)}
              >
                {t("titulo")}
              </h2>
              <span
                className="natal-sobe mt-4 block h-1 w-16 bg-pili-safety lg:mt-6"
                style={sobe(2.9)}
                aria-hidden="true"
              />
              <p
                className="natal-sobe mt-4 text-base leading-relaxed text-pili-mist lg:mt-6 lg:text-xl"
                style={sobe(3.0)}
              >
                {t("mensagem", { ano: String(temporada.ano), proximo: String(temporada.proximo) })}
              </p>
              <p
                className="natal-sobe mt-3 font-mono text-xs text-pili-cement lg:mt-4 lg:text-sm"
                style={sobe(3.1)}
              >
                {t("assinatura")}
              </p>
              <button
                type="button"
                data-natal-fechar
                className="natal-sobe mt-6 inline-flex items-center rounded-md bg-pili-safety px-6 py-3 text-sm font-semibold text-pili-white transition-colors hover:bg-pili-safety-bright lg:mt-8 lg:text-base"
                style={sobe(3.25)}
              >
                {t("entrar")}
              </button>
            </div>
          </div>
        </div>

        <div
          className="natal-progresso absolute inset-x-0 bottom-0 h-[3px] origin-left bg-pili-safety"
          aria-hidden="true"
        />
      </AberturaNatalControle>
    </>
  );
}
