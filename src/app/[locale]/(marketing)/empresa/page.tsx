import { Link } from "@/i18n/routing";
import { setRequestLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { generatePageMetadata,
  generateBreadcrumbJsonLd,
  jsonLdScript,
} from "@/lib/seo";
import { getSiteSettings, anosDeMercado } from "@/lib/site-settings";
import { getMarcosHistoria } from "@/lib/conteudo-editavel";
import { ArrowRight } from "lucide-react";
import { AnimateOnScroll } from "@/components/shared/animate-on-scroll";
import { StatsBand } from "@/components/marketing/stats-band";
import { ValoresEmpresa } from "@/components/marketing/valores-empresa";
import { LinhaDoTempo, type MarcoLinha } from "@/components/marketing/linha-do-tempo";
import { CulturaEmpresa } from "@/components/marketing/cultura-empresa";
import { cn } from "@/lib/utils";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "empresa" });
  const settings = await getSiteSettings();
  return generatePageMetadata({
    locale,
    title: t("title"),
    description: t("metaDesc", {
      name: settings.razaoSocial,
      founded: settings.fundacao,
      years: anosDeMercado(settings),
      equipment: settings.statsEquipamentos,
      countries: settings.statsPaises,
    }),
    path: "/empresa",
  });
}

/**
 * Trajetória padrão, usada enquanto ninguém cadastrar marcos em /admin/historia.
 * Ano na linha do tempo; título e texto vêm de `empresa.timeline`.
 */
const TIMELINE = [
  { year: "1979", key: "fundacao" },
  { year: "1990", key: "primeiroTombador" },
  { year: "2010", key: "expansao" },
  { year: "2017", key: "paranagua" },
  { year: "2020", key: "ecossistema" },
  { year: null, key: "global" },
] as const;

const AREAS = ["engenharia", "producao", "posVenda"] as const;

export default async function EmpresaPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations();
  // Institucionais e números vêm do painel.
  const settings = await getSiteSettings();
  const anos = anosDeMercado(settings);

  // Marcos cadastrados no painel substituem a trajetória padrão por inteiro.
  // Misturar as duas fontes produziria uma linha do tempo com anos repetidos.
  const marcos = await getMarcosHistoria();
  const linhaDoTempo: MarcoLinha[] =
    marcos.length > 0
      ? marcos
      : TIMELINE.map((e) => ({
          ano: e.year as string | null,
          titulo: t(`empresa.timeline.${e.key}.title`),
          texto:
            e.key === "global"
              ? t("empresa.globalText", {
                  equipment: settings.statsEquipamentos,
                  countries: settings.statsPaises,
                })
              : t(`empresa.timeline.${e.key}.text`),
          foto: null,
          alt: null,
        }));

  // O hero mostra o começo e o agora: a primeira e a última foto da
  // trajetória. Com menos de duas fotos, fica a imagem de fundo de sempre.
  const comFoto = linhaDoTempo.filter((m) => m.foto);
  const antes = comFoto.length >= 2 ? comFoto[0] : undefined;
  const agora = comFoto.length >= 2 ? comFoto[comFoto.length - 1] : undefined;

  return (
    <main className="pt-[var(--header-height)]">
      {/* Breadcrumb do schema.org: o Google usa para desenhar a trilha
          no resultado da busca, no lugar da URL crua. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            generateBreadcrumbJsonLd([
              { name: "Home", url: "/" },
              { name: "Empresa", url: "/pt-BR/empresa" },
            ]),
          ),
        }}
      />
      {/* Hero */}
      <section className="relative overflow-hidden bg-pili-black px-6 py-24 lg:px-8 lg:py-32">
        {!agora && (
          <Image
            src="/images/tombador-pili.jpg"
            alt={t("empresa.imageAlt")}
            fill
            priority
            className="object-cover opacity-30"
          />
        )}
        <div className="absolute left-0 top-0 h-full w-1.5 bg-pili-safety" />
        <div className="absolute inset-0 grid-pattern opacity-20" />
        <div
          className={cn(
            "relative mx-auto grid max-w-6xl items-center gap-16",
            agora && "lg:grid-cols-2",
          )}
        >
          <AnimateOnScroll>
            <span className="font-mono text-xs uppercase tracking-widest text-pili-safety">
              {t("empresa.title")} &middot;{" "}
              {t("empresa.since", { year: settings.fundacao })}
            </span>
            <h1 className="mt-3 font-display text-[length:var(--text-display-1)] font-black uppercase leading-[0.95] text-pili-white">
              {t("empresa.slogan")}
            </h1>
            <div className="mt-6 flex items-start gap-4">
              <div className="mt-3 h-px w-12 shrink-0 bg-pili-safety" />
              <p className="max-w-2xl text-pili-cement">
                {t("empresa.intro", {
                  year: settings.fundacao,
                  years: anos,
                  equipment: settings.statsEquipamentos,
                  countries: settings.statsPaises,
                })}
              </p>
            </div>
          </AnimateOnScroll>

          {antes && agora && (
            <AnimateOnScroll delay={0.15} className="relative pb-10 sm:pl-10">
              <div className="relative aspect-[4/3] overflow-hidden border border-pili-steel">
                <Image
                  src={agora.foto!}
                  alt={agora.alt ?? agora.titulo}
                  fill
                  priority
                  sizes="(min-width: 1152px) 540px, (min-width: 1024px) 45vw, 100vw"
                  className="object-cover"
                />
                <span className="absolute right-0 top-0 bg-pili-safety px-3 py-1.5 font-mono text-xs font-bold text-pili-white">
                  {agora.ano ?? t("empresa.today")}
                </span>
              </div>
              <div className="absolute bottom-0 left-0 w-1/2 max-w-64 border-4 border-pili-black shadow-2xl">
                <div className="relative aspect-[4/3]">
                  <Image
                    src={antes.foto!}
                    alt={antes.alt ?? antes.titulo}
                    fill
                    sizes="256px"
                    className="object-cover"
                  />
                </div>
                <span className="absolute left-0 top-0 bg-pili-black px-2 py-1 font-mono text-xs font-bold text-pili-safety">
                  {antes.ano ?? t("empresa.today")}
                </span>
              </div>
            </AnimateOnScroll>
          )}
        </div>
      </section>

      {/* Stats */}
      <StatsBand
        anos={anos}
        equipamentos={settings.statsEquipamentos}
        paises={settings.statsPaises}
        capacidade={settings.statsCapacidade}
      />

      {/* Historia / Timeline */}
      <section className="py-24 px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <AnimateOnScroll>
            <span className="font-mono text-xs uppercase tracking-widest text-pili-safety">
              {t("empresa.trajectory")}
            </span>
            <h2 className="mt-2 font-display text-[length:var(--text-h1)] font-black uppercase text-pili-black accent-line">
              {t("empresa.historyTitle", { year: settings.fundacao })}
            </h2>
            <p className="mt-6 max-w-2xl leading-relaxed text-pili-concrete">
              {t("empresa.historyIntro")}
            </p>
          </AnimateOnScroll>
          <LinhaDoTempo
            marcos={linhaDoTempo}
            hoje={t("empresa.today")}
            rotuloAnos={t("empresa.yearsNav")}
          />
        </div>
      </section>

      {/* Valores */}
      <section className="bg-pili-paper py-24 px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <AnimateOnScroll>
            <span className="font-mono text-xs uppercase tracking-widest text-pili-safety">
              {t("empresa.values")}
            </span>
            <h2 className="mt-2 font-display text-[length:var(--text-h1)] font-black uppercase text-pili-black accent-line">
              {t("empresa.ourValues")}
            </h2>
          </AnimateOnScroll>
          <ValoresEmpresa />
        </div>
      </section>

      <CulturaEmpresa />

      {/* Infraestrutura */}
      <section className="bg-pili-paper py-24 px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <AnimateOnScroll>
            <span className="font-mono text-xs uppercase tracking-widest text-pili-safety">
              {t("empresa.capacity")}
            </span>
            <h2 className="mt-2 font-display text-[length:var(--text-h1)] font-black uppercase text-pili-black accent-line">
              {t("empresa.infrastructure")}
            </h2>
          </AnimateOnScroll>
          <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {AREAS.map((area, i) => (
              <AnimateOnScroll key={area} delay={i * 0.1}>
                <div className="border border-pili-mist bg-pili-white p-8 transition-all hover:border-pili-black">
                  <h3 className="font-display text-lg font-bold uppercase text-pili-black">
                    {area === "engenharia"
                      ? t("empresa.engineering")
                      : t(`empresa.pillars.${area}.title`)}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-pili-concrete">
                    {t(`empresa.pillars.${area}.text`)}
                  </p>
                </div>
              </AnimateOnScroll>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative bg-pili-graphite py-24 px-6 lg:px-8 stripe-pattern">
        <div className="relative mx-auto max-w-4xl text-center">
          <AnimateOnScroll>
            <h2 className="font-display text-[length:var(--text-h2)] font-black uppercase text-pili-white">
              {t("empresa.seeProducts")}
            </h2>
            <p className="mt-4 text-pili-cement">
              {t("produtos.intro")}
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <Link
                href="/produtos"
                className="inline-flex items-center gap-2 bg-pili-safety px-8 py-4 text-sm font-semibold uppercase tracking-wider text-pili-white transition-colors hover:bg-pili-safety-deep"
              >
                {t("hero.cta_secondary")}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contato"
                className="border border-pili-white px-8 py-4 text-sm font-semibold uppercase tracking-wider text-pili-white transition-colors hover:bg-pili-white hover:text-pili-black"
              >
                {t("contato.talkToUs")}
              </Link>
            </div>
          </AnimateOnScroll>
        </div>
      </section>
    </main>
  );
}
