import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import Footer from "./Footer";

function renderFooter() {
  return render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>
  );
}

test("exibe marca, contato e copyright", () => {
  renderFooter();

  expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  expect(screen.getByText("Piazada dos Mantos")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Contato" })).toBeInTheDocument();
  expect(
    screen.getByText(`© ${new Date().getFullYear()} Piazada dos Mantos`)
  ).toBeInTheDocument();
});

test("a marca leva para a home", () => {
  renderFooter();

  expect(
    screen.getByRole("link", { name: /Piazada dos Mantos/ })
  ).toHaveAttribute("href", "/");
});

test("link do Instagram aponta para @piazadadosmantos em nova aba", () => {
  renderFooter();

  const link = screen.getByRole("link", { name: /Instagram/ });

  expect(link).toHaveAttribute(
    "href",
    "https://www.instagram.com/piazadadosmantos/"
  );
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

test("link do WhatsApp mantém o número atual e abre em nova aba", () => {
  renderFooter();

  const link = screen.getByRole("link", { name: /WhatsApp/ });

  expect(link).toHaveAttribute("href", "https://wa.me/5541999716047");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});
