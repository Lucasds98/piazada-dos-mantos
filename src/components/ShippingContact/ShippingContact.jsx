import { FaWhatsapp } from "react-icons/fa";

import { whatsappLink } from "../../utils/whatsapp";

import "./ShippingContact.css";

const formatCep = (cep) =>
  String(cep ?? "").replace(/^(\d{5})(\d{3})$/, "$1-$2");

const TITULOS = {
  A_COMBINAR: "Frete a combinar",
  OUTRA_CIDADE: "Entrega para outra cidade",
};

/**
 * Cotação sem valor (A_COMBINAR ou OUTRA_CIDADE): explica o motivo e leva ao
 * WhatsApp da loja. A mensagem leva só o CEP e a cidade cotados.
 */
export default function ShippingContact({ cotacao }) {
  const texto = `Olá! Quero consultar o frete da Piazada dos Mantos para o CEP ${formatCep(cotacao.cep)} (${cotacao.cidade}/${cotacao.uf}).`;

  return (
    <div
      className="shipping-contact"
      role="status"
      data-testid="frete-sem-valor"
    >
      <strong>{TITULOS[cotacao.resultado]}</strong>

      <p>{cotacao.mensagem}</p>

      <a href={whatsappLink(texto)} target="_blank" rel="noopener noreferrer">
        <FaWhatsapp aria-hidden="true" />
        Consultar frete pelo WhatsApp
      </a>
    </div>
  );
}
