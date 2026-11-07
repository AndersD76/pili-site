/**
 * Link de WhatsApp com a mensagem já escrita.
 *
 * Toda conversa aberta pelo site começa com "Vim pelo site da PILI" (as
 * mensagens ficam no namespace `whatsapp` das traduções). Sem isso o comercial
 * não tinha como separar um contato do site de um número que chegou por
 * indicação ou pelo cartão de visita. O rodapé e a página de contato abriam a
 * conversa em branco.
 */
export function linkWhatsApp(numero: string, mensagem: string): string {
  return `https://wa.me/${numero.replace(/\D/g, "")}?text=${encodeURIComponent(mensagem)}`;
}
