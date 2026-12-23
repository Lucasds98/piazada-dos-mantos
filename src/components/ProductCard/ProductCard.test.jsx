import { render, screen } from "@testing-library/react";

import ProductCard from "./ProductCard";

jest.mock("../../hooks/useFavorites", () => () => ({
  isFavorite: () => false,
  toggleFavorite: jest.fn(),
}));

const camisa = {
  id: 1,
  nome: "Camisa Teste",
  imagens: ["/capa.jpg"],
};

// Price formata com toLocaleString("pt-BR"); o espaço entre "R$" e o valor
// pode variar conforme o ambiente
function priceText() {
  return screen.getByText(/R\$/).textContent.replace(/\s+/g, " ");
}

test("exibe o preço do produto", () => {
  render(<ProductCard camisa={{ ...camisa, preco: 159.99 }} />);

  expect(priceText()).toBe("R$ 159,99");
  expect(screen.queryByText("A partir de")).not.toBeInTheDocument();
});

test("versões com preços diferentes exibem 'A partir de'", () => {
  render(
    <ProductCard camisa={{ ...camisa, preco: 139.99, precoAPartirDe: true }} />
  );

  expect(screen.getByText("A partir de")).toBeInTheDocument();
  expect(priceText()).toBe("R$ 139,99");
});

test("produto sem preço não exibe valor", () => {
  render(<ProductCard camisa={{ ...camisa, preco: null }} />);

  expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
  expect(screen.getByText("Camisa Teste")).toBeInTheDocument();
});

test("nome longo continua completo no texto, na dica e no alt da imagem", () => {
  const nome =
    "Camisa Athletico Paranaense Home 2024 - Feminina Versão Torcedor Manga Longa";

  render(<ProductCard camisa={{ ...camisa, nome, preco: 139.99 }} />);

  const heading = screen.getByRole("heading", { level: 3 });

  expect(heading).toHaveTextContent(nome);
  expect(heading).toHaveAttribute("title", nome);
  expect(screen.getByRole("img", { name: nome })).toBeInTheDocument();
});

test("imagem do R2 é usada como veio da API", () => {
  const r2 = "https://img.exemplo.com/variantes/1/imagens/a.webp";

  render(<ProductCard camisa={{ ...camisa, imagens: [r2] }} />);

  expect(screen.getByRole("img", { name: "Camisa Teste" })).toHaveAttribute(
    "src",
    r2
  );
});

test("produto sem imagem mostra o placeholder real da loja", () => {
  render(<ProductCard camisa={{ ...camisa, imagens: [] }} />);

  expect(screen.getByRole("img", { name: "Camisa Teste" })).toHaveAttribute(
    "src",
    "/images/logo.png"
  );
});
