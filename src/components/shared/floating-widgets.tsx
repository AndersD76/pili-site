"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { SITE_URL } from "@/lib/constants";
import { linkWhatsApp } from "@/lib/whatsapp";
import { useCookieConsent } from "./cookie-banner";
import { WhatsAppIcon } from "./brand-icons";
import { Giorgia } from "./giorgia";
import { useRodapeVisivel } from "./use-rodape-visivel";

/**
 * Botões flutuantes do canto inferior.
 *
 * Existiam soltos no layout, cada um com um `bottom-6` próprio e um `z-index`
 * diferente: o banner de cookies é `fixed bottom-0` de largura total em `z-50`
 * e cobria o botão do WhatsApp (`z-40`) e disputava camada com a GiorgIA. Aqui
 * os dois compartilham a mesma reserva vertical — `--fab-bottom`, que cresce
 * enquanto o banner está na tela — e ficam abaixo dele na pilha.
 */
export function FloatingWidgets({ whatsapp }: { whatsapp: string }) {
  const t = useTranslations("floating");
  const tw = useTranslations("whatsapp");
  const pathname = usePathname();
  const consent = useCookieConsent();
  const rodapeVisivel = useRodapeVisivel();

  // O botão aparece em todas as páginas: a página de origem vai junto para o
  // comercial saber o que a pessoa estava vendo.
  const url = linkWhatsApp(
    whatsapp,
    `${tw("geral")}\n\n${tw("pagina", { url: `${SITE_URL}${pathname}` })}`,
  );

  return (
    // `contents` não cria caixa própria: os filhos seguem `fixed` em relação à
    // viewport e apenas herdam a variável. Enquanto o banner está na tela ele
    // reserva a própria altura mais o respiro de 1.5rem.
    <div
      className={
        consent === "none" || consent === "unknown"
          ? "reserva-cookies contents [--fab-bottom:11rem] sm:[--fab-bottom:7.5rem]"
          : "contents [--fab-bottom:1.5rem]"
      }
    >
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={`fixed bottom-(--fab-bottom) left-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_4px_16px_rgba(37,211,102,0.4)] transition-all hover:scale-110 hover:shadow-[0_6px_24px_rgba(37,211,102,0.5)] ${
          rodapeVisivel
            ? "pointer-events-none translate-y-4 opacity-0"
            : "opacity-100"
        }`}
        aria-label={t("whatsappLabel")}
      >
        <WhatsAppIcon className="h-7 w-7" />
      </a>

      <Giorgia whatsapp={whatsapp} />
    </div>
  );
}
