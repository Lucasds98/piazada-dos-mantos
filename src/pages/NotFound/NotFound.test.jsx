import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import NotFound from "./NotFound";

function renderEm(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<p>Página inicial</p>} />
        <Route path="/produto/:id" element={<p>Página de produto</p>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </MemoryRouter>
  );
}

test("rota desconhecida exibe a página não encontrada", () => {
  renderEm("/rota-que-nao-existe");

  expect(screen.getByText("Página não encontrada.")).toBeInTheDocument();
});

test("rotas conhecidas não exibem a página não encontrada", () => {
  renderEm("/produto/92");

  expect(screen.getByText("Página de produto")).toBeInTheDocument();
  expect(screen.queryByText("Página não encontrada.")).not.toBeInTheDocument();
});

test("o botão leva para o início", () => {
  renderEm("/qualquer/caminho/inexistente");

  userEvent.click(screen.getByRole("button", { name: "Ir para o início" }));

  expect(screen.getByText("Página inicial")).toBeInTheDocument();
});
