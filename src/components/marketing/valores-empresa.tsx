"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, HardHat, Lightbulb, ShieldCheck } from "lucide-react";
import { Link } from "@/i18n/routing";
import { AnimateOnScroll } from "@/components/shared/animate-on-scroll";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ItensCertificacao,
  type ChaveCertificacao,
} from "@/components/marketing/certifications-band";

/**
 * Valores da página Empresa (Qualidade, Segurança, Inovação).
 *
 * Eram blocos estáticos: o clique não fazia nada. Cada card agora abre o
 * detalhe que já existe no site — a ISO 9001 em Qualidade; NR-12, NR-10 e a
 * garantia em Segurança; o PILI Tech em Inovação. Nenhum texto novo: tudo vem
 * das traduções de `certificacoes` e `ecossistema`.
 */
const VALORES: {
  key: "qualidade" | "seguranca" | "inovacao";
  icon: typeof ShieldCheck;
  certificacoes: ChaveCertificacao[];
  link: { href: string; rotulo: string };
}[] = [
  {
    key: "qualidade",
    icon: ShieldCheck,
    certificacoes: ["iso"],
    link: { href: "/certificacoes", rotulo: "certificacoes.verPagina" },
  },
  {
    key: "seguranca",
    icon: HardHat,
    certificacoes: ["nr12", "nr10", "garantia"],
    link: { href: "/certificacoes", rotulo: "certificacoes.verPagina" },
  },
  {
    key: "inovacao",
    icon: Lightbulb,
    certificacoes: [],
    link: { href: "/ecossistema", rotulo: "footer.fullEcosystem" },
  },
];

/** Nome de cada certificação no modal de Segurança. */
const ROTULO_CERTIFICACAO: Record<ChaveCertificacao, string> = {
  iso: "ISO 9001",
  nr12: "NR-12",
  nr10: "NR-10",
  garantia: "certificacoes.garantia.title",
};

export function ValoresEmpresa() {
  const t = useTranslations();
  const [aberto, setAberto] = useState<(typeof VALORES)[number] | null>(null);

  return (
    <>
      <div className="mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {VALORES.map((valor, i) => (
          <AnimateOnScroll key={valor.key} delay={i * 0.1} className="h-full">
            <button
              type="button"
              onClick={() => setAberto(valor)}
              className="group flex h-full w-full cursor-pointer flex-col border-t-2 border-t-pili-safety bg-pili-white p-8 text-left transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pili-safety"
            >
              <valor.icon className="h-10 w-10 text-pili-safety" />
              <h3 className="mt-4 font-display text-xl font-bold uppercase text-pili-black">
                {t(`empresa.pillars.${valor.key}.title`)}
              </h3>
              <p className="mt-3 leading-relaxed text-pili-concrete">
                {t(`empresa.pillars.${valor.key}.text`)}
              </p>
              {/* Visível sempre: no celular não há hover para revelar. */}
              <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-xs font-semibold uppercase tracking-wider text-pili-safety">
                {t("certificacoes.verDetalhes")}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </span>
            </button>
          </AnimateOnScroll>
        ))}
      </div>

      <Dialog open={aberto !== null} onOpenChange={(o) => !o && setAberto(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          {aberto && (
            <>
              <DialogHeader>
                <div className="flex items-start gap-3">
                  <aberto.icon className="h-8 w-8 shrink-0 text-pili-safety" />
                  <div className="text-left">
                    <DialogTitle className="font-display text-xl font-bold uppercase">
                      {t(`empresa.pillars.${aberto.key}.title`)}
                    </DialogTitle>
                    <DialogDescription className="mt-1 text-sm leading-relaxed">
                      {t(`empresa.pillars.${aberto.key}.text`)}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              {aberto.certificacoes.length === 1 && (
                <ItensCertificacao chave={aberto.certificacoes[0]!} />
              )}

              {aberto.certificacoes.length > 1 &&
                aberto.certificacoes.map((chave) => (
                  <section key={chave} className="space-y-3">
                    <div>
                      <h3 className="font-display text-base font-bold uppercase text-pili-black">
                        {chave === "garantia"
                          ? t(ROTULO_CERTIFICACAO[chave])
                          : ROTULO_CERTIFICACAO[chave]}
                      </h3>
                      <p className="font-mono text-xs uppercase tracking-wider text-pili-concrete">
                        {t(`certificacoes.${chave}.subtitle`)}
                      </p>
                    </div>
                    <ItensCertificacao chave={chave} />
                  </section>
                ))}

              {aberto.key === "inovacao" && (
                <div className="border-l-2 border-pili-safety bg-pili-paper p-4">
                  <h3 className="font-display text-sm font-bold uppercase text-pili-black">
                    {t("ecossistema.ownTech")}: PILI Tech
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-pili-iron">
                    {t("ecossistema.techDesc")}
                  </p>
                </div>
              )}

              <Link
                href={aberto.link.href}
                onClick={() => setAberto(null)}
                className="text-sm font-semibold uppercase tracking-wider text-pili-safety underline-offset-4 hover:underline"
              >
                {t(aberto.link.rotulo)}
              </Link>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
