import { render, screen } from "@testing-library/react";

import http from "../../../api/http";
import ProductGallery from "./ProductGallery";
import AdminProductGallery from "../../../pages/admin/Products/components/ProductGallery";

jest.mock("../../../api/http", () => ({
  __esModule: true,
  default: { post: jest.fn(), get: jest.fn() },
}));

const product = {
  id: 6,
  nome: "Camisa Teste",
  folder: "23-24-01",
  team: { slug: "time", league: { slug: "liga", country: { slug: "pais" } } },
  images: [
    { id: 1, fileName: "00.jpg" },
    { id: 2, fileName: "01.jpg" },
  ],
};

describe.each([
  ["Ui/ProductGallery", ProductGallery],
  ["admin/Products/components/ProductGallery", AdminProductGallery],
])("%s", (_nome, Galeria) => {
  it("não oferece envio de imagens (o endpoint por produto responde 410)", () => {
    const { container } = render(<Galeria product={product} />);

    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.querySelector('input[type="file"]')).toBeNull();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "As imagens agora são enviadas em cada versão do produto."
      )
    ).toBeInTheDocument();
    expect(http.post).not.toHaveBeenCalled();
  });

  it("mostra as imagens antigas do produto, só para consulta", () => {
    render(<Galeria product={product} />);

    expect(
      screen.getAllByRole("img").map((img) => img.getAttribute("src"))
    ).toEqual([
      "/images/pais/liga/time/23-24-01/00.jpg",
      "/images/pais/liga/time/23-24-01/01.jpg",
    ]);
  });

  it("sem imagens antigas: aviso de galeria vazia", () => {
    render(<Galeria product={{ ...product, images: [] }} />);

    expect(
      screen.getByText("Nenhuma imagem antiga neste produto.")
    ).toBeInTheDocument();
  });
});
