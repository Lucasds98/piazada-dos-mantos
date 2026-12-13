import { render, screen, within } from "@testing-library/react";

import Benefits from "./Benefits";

function renderBenefits() {
  render(<Benefits />);

  return screen.getByRole("region", { name: "Benefícios" });
}

test("renderiza os quatro benefícios em uma lista", () => {
  const section = renderBenefits();

  const items = within(section).getAllByRole("listitem");

  expect(items).toHaveLength(4);
  items.forEach((item) => expect(item).toHaveClass("benefit"));
});

test("exibe o conteúdo institucional esperado", () => {
  renderBenefits();

  [
    ["Pronta entrega e encomenda", /disponibilidade de cada tamanho/],
    ["Personalização", /Nome e número/],
    ["Atendimento pelo WhatsApp", /Tire suas dúvidas/],
    ["Oficiais e retrôs", /oficiais, retrô, femininas e de treino/],
  ].forEach(([titulo, descricao]) => {
    const item = screen.getByText(titulo).closest("li");

    expect(within(item).getByText(descricao)).toBeInTheDocument();
  });
});

test("não exibe informações comerciais não confirmadas", () => {
  const section = renderBenefits();

  const text = section.textContent;

  [/frete/i, /grátis/i, /R\$/, /\d+x/i, /parcel/i, /garant/i, /prazo/i].forEach(
    (pattern) => expect(text).not.toMatch(pattern)
  );
});

test("ícones são decorativos e cada card mantém a estrutura responsiva", () => {
  const section = renderBenefits();

  // A grade (4 → 2 → 1 coluna) é aplicada por CSS em .benefits-list;
  // o jsdom não calcula media queries, então o teste garante a estrutura
  expect(within(section).getByRole("list")).toHaveClass("benefits-list");

  section.querySelectorAll(".benefit-icon").forEach((icon) => {
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon.querySelector("svg")).not.toBeNull();
  });
});
