// WhatsApp de atendimento da loja: +55 41 99971-6047
const WHATSAPP_NUMBER = "5541999716047";

/** Link do WhatsApp da loja, com a mensagem inicial já escrita. */
export function whatsappLink(texto) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(texto)}`;
}
