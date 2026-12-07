import { getTranslations } from "next-intl/server";
import { AnimateOnScroll } from "@/components/shared/animate-on-scroll";

const AREAS = [
  "ergonomia",
  "sustentabilidade",
  "tecnologia",
  "comunicacao",
  "seguranca",
] as const;

const PROGRAMAS = ["organiza", "saber", "integra"] as const;

/**
 * Cultura da empresa em /empresa: a mensagem central do programa "Melhor a
 * cada entrega", as frentes de melhoria e os programas internos Mais PILI.
 * Textos da apresentação interna do programa, em `empresa.cultura`.
 */
export async function CulturaEmpresa() {
  const t = await getTranslations("empresa.cultura");

  return (
    <section className="px-6 py-24 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <AnimateOnScroll>
          <span className="font-mono text-xs uppercase tracking-widest text-pili-safety">
            {t("eyebrow")}
          </span>
          <h2 className="mt-2 font-display text-[length:var(--text-h1)] font-black uppercase text-pili-black accent-line">
            {t("title")}
          </h2>
        </AnimateOnScroll>

        <div className="mt-16 grid gap-12 lg:grid-cols-12 lg:gap-14">
          <AnimateOnScroll className="lg:col-span-7">
            <blockquote className="border-l-4 border-pili-safety pl-6 lg:pl-8">
              <p className="font-display text-[length:var(--text-h2)] font-bold leading-tight text-pili-black">
                &ldquo;{t("quote")}&rdquo;
              </p>
              <footer className="mt-5 font-mono text-xs uppercase tracking-widest text-pili-concrete">
                {t("guided")}
              </footer>
            </blockquote>
          </AnimateOnScroll>

          <AnimateOnScroll className="lg:col-span-5" delay={0.1}>
            <h3 className="font-display text-lg font-bold uppercase text-pili-black">
              {t("programTitle")}
            </h3>
            <p className="mt-3 leading-relaxed text-pili-concrete">
              {t("programText")}
            </p>
            <p className="mt-8 font-mono text-xs uppercase tracking-widest text-pili-safety">
              {t("areasLabel")}
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {AREAS.map((area) => (
                <li
                  key={area}
                  className="bg-pili-paper px-3 py-1.5 text-sm text-pili-black"
                >
                  {t(`areas.${area}`)}
                </li>
              ))}
            </ul>
          </AnimateOnScroll>
        </div>

        <div className="mt-20">
          <AnimateOnScroll>
            <p className="font-mono text-xs uppercase tracking-widest text-pili-safety">
              {t("programsLabel")}
            </p>
          </AnimateOnScroll>
          <div className="mt-4 grid gap-6 sm:grid-cols-3">
            {PROGRAMAS.map((programa, i) => {
              const titulo = t(`programs.${programa}.title`);
              return (
                <AnimateOnScroll key={programa} delay={i * 0.1}>
                  <div className="h-full border border-pili-mist bg-pili-white p-8 transition-colors hover:border-pili-black">
                    <h4 className="font-display text-2xl font-black text-pili-black">
                      {titulo.replace(/\+$/, "")}
                      {titulo.endsWith("+") && (
                        <span className="text-pili-safety">+</span>
                      )}
                    </h4>
                    <p className="mt-3 text-sm leading-relaxed text-pili-concrete">
                      {t(`programs.${programa}.text`)}
                    </p>
                  </div>
                </AnimateOnScroll>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
