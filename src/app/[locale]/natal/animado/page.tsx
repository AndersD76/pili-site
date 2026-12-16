import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import CartaoAnimado from "@/components/natal/animado/cartao-animado";

/** pili.ind.br/natal/animado: a versao festiva do cartao de Natal. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale !== "pt-BR") notFound();
  setRequestLocale(locale);
  return <CartaoAnimado />;
}
