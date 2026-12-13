import { MessageCircle, Package, Shirt, Trophy } from "lucide-react";

import "./Benefits.css";

// Conteúdo institucional estático, somente com o que a loja já oferece:
// disponibilidade por tamanho (ProductVariant.disponibilidade), personalização
// na página do produto, atendimento pelo WhatsApp (menu e Footer) e as
// categorias com camisas cadastradas. Sem valores de frete, parcelamento,
// prazos ou garantias.
const BENEFITS = [
  {
    id: "disponibilidade",
    icon: Package,
    titulo: "Pronta entrega e encomenda",
    descricao: "Veja a disponibilidade de cada tamanho na página da camisa",
  },
  {
    id: "personalizacao",
    icon: Shirt,
    titulo: "Personalização",
    descricao: "Nome e número nas camisas que aceitam personalização",
  },
  {
    id: "atendimento",
    icon: MessageCircle,
    titulo: "Atendimento pelo WhatsApp",
    descricao: "Tire suas dúvidas direto com a Piazada dos Mantos",
  },
  {
    id: "catalogo",
    icon: Trophy,
    titulo: "Oficiais e retrôs",
    descricao: "Camisas oficiais, retrô, femininas e de treino",
  },
];

export default function Benefits() {
  return (
    <section className="benefits" aria-label="Benefícios">
      <ul className="benefits-list">
        {BENEFITS.map(({ id, icon: Icon, titulo, descricao }) => (
          <li className="benefit" key={id}>
            <span className="benefit-icon" aria-hidden="true">
              <Icon size={26} />
            </span>

            <div>
              <strong>{titulo}</strong>

              <small>{descricao}</small>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
