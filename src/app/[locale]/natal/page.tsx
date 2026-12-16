import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import CartaoCorporativo from "@/components/natal/corporativo/cartao-corporativo";

/**
 * pili.ind.br/natal: cartao de Natal da PILI, versao corporativa.
 * A festiva fica em /natal/animado. So em portugues (narracao e textos).
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale !== "pt-BR") notFound();
  setRequestLocale(locale);
  return <CartaoCorporativo />;
}
