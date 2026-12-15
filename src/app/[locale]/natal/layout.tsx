import type { Metadata, Viewport } from "next";
import { SITE_URL } from "@/lib/constants";

/**
 * pili.ind.br/natal: o titulo, a descricao e a imagem (opengraph-image) sao o
 * que aparece quando o link e colado no WhatsApp. Fora da busca.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Feliz Natal",
  description: "Um presente da PILI para você. Toque para abrir (com som).",
  robots: { index: false, follow: false },
  openGraph: {
    title: "A PILI tem um presente de Natal para você",
    description: "Toque para abrir, com música e narração. Boas festas!",
    type: "website",
    locale: "pt_BR",
    siteName: "PILI",
  },
};

export const viewport: Viewport = {
  themeColor: "#0A1626",
  width: "device-width",
  initialScale: 1,
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
