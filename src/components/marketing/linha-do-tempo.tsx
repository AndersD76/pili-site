import Image from "next/image";
import { AnimateOnScroll } from "@/components/shared/animate-on-scroll";
import { cn } from "@/lib/utils";

export interface MarcoLinha {
  ano: string | null;
  titulo: string;
  texto: string;
  foto: string | null;
  alt: string | null;
}

/**
 * Trajetória da empresa em /empresa.
 *
 * Cada marco é uma linha: o ano grande, o título, o texto e, quando o painel
 * tem foto, a foto ao lado, alternando de lado a cada marco para a leitura
 * descer em zigue-zague. Marco sem foto ocupa a linha inteira, com o ano à
 * esquerda, e a página continua inteira enquanto as fotos não são enviadas.
 */
export function LinhaDoTempo({
  marcos,
  hoje,
  rotuloAnos,
}: {
  marcos: MarcoLinha[];
  /** Rótulo do marco sem ano. */
  hoje: string;
  /** Nome da lista de anos, para leitor de tela. */
  rotuloAnos: string;
}) {
  return (
    <>
      {marcos.length > 2 && (
        <nav aria-label={rotuloAnos} className="mt-10">
          <ul className="flex flex-wrap gap-2">
            {marcos.map((marco, i) => (
              <li key={i}>
                <a
                  href={`#marco-${i + 1}`}
                  className="inline-block border border-pili-mist px-3 py-1.5 font-mono text-xs font-bold text-pili-black transition-colors hover:border-pili-black hover:bg-pili-black hover:text-pili-white"
                >
                  {marco.ano ?? hoje}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <ol className="mt-12">
        {marcos.map((marco, i) => {
          const ano = marco.ano ?? hoje;
          const ultimo = i === marcos.length - 1;
          // Foto à esquerda nos marcos ímpares, à direita nos pares.
          const fotoADireita = i % 2 === 1;

          const numero = (
            <span
              aria-hidden="true"
              className={cn(
                "block font-display text-[clamp(3.5rem,9vw,7rem)] font-black uppercase leading-[0.85]",
                ultimo ? "text-pili-safety" : "text-pili-mist",
              )}
            >
              {ano}
            </span>
          );

          const texto = (
            <>
              <h3 className="font-display text-[length:var(--text-h3)] font-bold uppercase leading-tight text-pili-black">
                <span className="sr-only">{ano}: </span>
                {marco.titulo}
              </h3>
              <div className="mt-4 h-1 w-12 bg-pili-safety" />
              <p className="mt-4 max-w-xl whitespace-pre-line leading-relaxed text-pili-concrete">
                {marco.texto}
              </p>
            </>
          );

          return (
            <li
              key={i}
              id={`marco-${i + 1}`}
              className="border-t border-pili-mist py-12 first:border-t-0 first:pt-0 last:pb-0 lg:py-16"
            >
              <AnimateOnScroll>
                {marco.foto ? (
                  <article className="grid items-center gap-8 lg:grid-cols-12 lg:gap-14">
                    <figure
                      className={cn(
                        "relative lg:col-span-7",
                        fotoADireita && "lg:order-2",
                      )}
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-pili-paper">
                        <Image
                          src={marco.foto}
                          alt={marco.alt ?? marco.titulo}
                          fill
                          sizes="(min-width: 1152px) 640px, (min-width: 1024px) 55vw, 100vw"
                          className="object-cover"
                        />
                        <span className="absolute bottom-0 left-0 bg-pili-black px-3 py-1.5 font-mono text-xs font-bold text-pili-safety">
                          {ano}
                        </span>
                      </div>
                      <div
                        className={cn(
                          "absolute -bottom-3 h-1.5 w-24 bg-pili-safety",
                          fotoADireita ? "right-0" : "left-0",
                        )}
                      />
                    </figure>
                    <div className="lg:col-span-5">
                      {numero}
                      <div className="mt-5">{texto}</div>
                    </div>
                  </article>
                ) : (
                  <article className="grid gap-6 lg:grid-cols-12 lg:gap-14">
                    <div className="lg:col-span-5">{numero}</div>
                    <div className="lg:col-span-7 lg:pt-2">{texto}</div>
                  </article>
                )}
              </AnimateOnScroll>
            </li>
          );
        })}
      </ol>
    </>
  );
}
