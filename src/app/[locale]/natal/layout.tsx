import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { SITE_URL } from "@/lib/constants";

/**
 * pili.ind.br/natal: o titulo, a descricao e a imagem (opengraph-image) sao o
 * que aparece quando o link e colado no WhatsApp. Fora da busca.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Boas festas da PILI",
  description: "Uma mensagem de fim de ano da PILI para você. Abra com o som ligado.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Boas festas da PILI",
    description: "Uma mensagem de fim de ano para você. Abra com o som ligado.",
    type: "website",
    locale: "pt_BR",
    siteName: "PILI",
  },
};

export const viewport: Viewport = {
  themeColor: "#14181D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/**
 * Archivo (a fonte do manual da PILI) com o eixo de largura: o cartao
 * corporativo usa a versao expandida e o animado, a condensada. A Archivo do
 * site so tem os pesos fixos, sem esse eixo.
 */
const archivoLargura = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-natal",
  display: "swap",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className={archivoLargura.variable}>{children}</div>;
}
