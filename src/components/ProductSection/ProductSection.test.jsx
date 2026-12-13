import { act, fireEvent, render, screen } from "@testing-library/react";

import ProductSection from "./ProductSection";

jest.mock("../../hooks/useFavorites", () => () => ({
  isFavorite: () => false,
  toggleFavorite: jest.fn(),
}));

// O jsdom não calcula layout: as medidas do carrossel são simuladas aqui
const sizes = { scrollWidth: 0, clientWidth: 0 };
const originals = {};

beforeAll(() => {
  ["scrollWidth", "clientWidth"].forEach((prop) => {
    originals[prop] = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      prop
    );

    Object.defineProperty(HTMLElement.prototype, prop, {
      configurable: true,
      get() {
        return this.classList.contains("carousel") ? sizes[prop] : 0;
      },
    });
  });
});

afterAll(() => {
  Object.entries(originals).forEach(([prop, descriptor]) => {
    if (descriptor) {
      Object.defineProperty(HTMLElement.prototype, prop, descriptor);
    } else {
      delete HTMLElement.prototype[prop];
    }
  });
});

const camisas = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({
  id,
  nome: `Camisa ${id}`,
  imagens: [`/camisa-${id}.jpg`],
  preco: 159.99,
}));

function renderSection() {
  const utils = render(
    <ProductSection titulo="Lançamentos" camisas={camisas} />
  );
  const carousel = utils.container.querySelector(".carousel");

  return { ...utils, carousel };
}

function setScrollLeft(carousel, value) {
  Object.defineProperty(carousel, "scrollLeft", {
    configurable: true,
    writable: true,
    value,
  });

  fireEvent.scroll(carousel);
}

const prev = () => screen.queryByRole("button", { name: "Anterior" });
const next = () => screen.queryByRole("button", { name: "Próxima" });

test("sem setas quando todos os cards cabem na área visível", () => {
  sizes.scrollWidth = 900;
  sizes.clientWidth = 1000;

  renderSection();

  expect(prev()).not.toBeInTheDocument();
  expect(next()).not.toBeInTheDocument();
});

test("no início exibe só a seta da direita", () => {
  sizes.scrollWidth = 2000;
  sizes.clientWidth = 1000;

  renderSection();

  expect(prev()).not.toBeInTheDocument();
  expect(next()).toBeInTheDocument();
});

test("no meio exibe as duas setas e no fim só a da esquerda", () => {
  sizes.scrollWidth = 2000;
  sizes.clientWidth = 1000;

  const { carousel } = renderSection();

  setScrollLeft(carousel, 500);

  expect(prev()).toBeInTheDocument();
  expect(next()).toBeInTheDocument();

  setScrollLeft(carousel, 1000);

  expect(prev()).toBeInTheDocument();
  expect(next()).not.toBeInTheDocument();
});

test("recalcula as setas quando a largura da tela muda", () => {
  sizes.scrollWidth = 900;
  sizes.clientWidth = 1000;

  renderSection();

  expect(next()).not.toBeInTheDocument();

  sizes.clientWidth = 400;
  act(() => {
    window.dispatchEvent(new Event("resize"));
  });

  expect(next()).toBeInTheDocument();
});

test("as setas rolam o carrossel nas duas direções", () => {
  sizes.scrollWidth = 2000;
  sizes.clientWidth = 1000;

  const { carousel } = renderSection();
  carousel.scrollBy = jest.fn();

  setScrollLeft(carousel, 500);

  fireEvent.click(next());
  expect(carousel.scrollBy).toHaveBeenLastCalledWith({
    left: 320,
    behavior: "smooth",
  });

  fireEvent.click(prev());
  expect(carousel.scrollBy).toHaveBeenLastCalledWith({
    left: -320,
    behavior: "smooth",
  });
});

test("cards continuam renderizados e clicáveis", () => {
  sizes.scrollWidth = 2000;
  sizes.clientWidth = 1000;

  const onCardClick = jest.fn();
  render(
    <ProductSection
      titulo="Lançamentos"
      camisas={camisas}
      onCardClick={onCardClick}
    />
  );

  expect(screen.getAllByRole("article")).toHaveLength(8);

  fireEvent.click(screen.getAllByRole("button", { name: "Ver detalhes" })[0]);
  expect(onCardClick).toHaveBeenCalled();
});
