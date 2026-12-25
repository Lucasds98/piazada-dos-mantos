import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";

import EditProduct from "./EditProduct";
import { getProduct } from "../../../api/products";

// Sem API real: getProduct controlado pelo teste; IDs e nomes fictícios
jest.mock("../../../api/products", () => ({ getProduct: jest.fn() }));

// O formulário completo não interessa aqui: só qual produto ele recebeu
jest.mock("./components/ProductForm", () => ({ product }) => (
  <div data-testid="form">{product.nome}</div>
));

function adiado() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let irPara;
function Navegador() {
  irPara = useNavigate();
  return null;
}

function renderizar(inicial) {
  render(
    <MemoryRouter initialEntries={[inicial]}>
      <Navegador />
      <Routes>
        <Route path="/admin/products/:id" element={<EditProduct />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  getProduct.mockReset();
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  console.log.mockRestore();
  console.error.mockRestore();
});

describe("EditProduct — só o produto da URL atual", () => {
  test("carrega o produto da URL", async () => {
    getProduct.mockResolvedValue({ id: 11, nome: "Produto Fictício 11" });

    renderizar("/admin/products/11");

    expect(await screen.findByTestId("form")).toHaveTextContent(
      "Produto Fictício 11"
    );
    expect(getProduct).toHaveBeenCalledWith("11");
  });

  test("trocar de produto não mostra o anterior enquanto carrega", async () => {
    const segundo = adiado();
    getProduct
      .mockResolvedValueOnce({ id: 11, nome: "Produto Fictício 11" })
      .mockReturnValueOnce(segundo.promise);

    renderizar("/admin/products/11");
    await screen.findByText("Produto Fictício 11");

    act(() => irPara("/admin/products/12"));

    expect(screen.queryByText("Produto Fictício 11")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Carregando produto..."
    );

    await act(async () => {
      segundo.resolve({ id: 12, nome: "Produto Fictício 12" });
    });
    expect(screen.getByTestId("form")).toHaveTextContent("Produto Fictício 12");
  });

  test("falha ao carregar o novo produto não deixa o anterior na tela", async () => {
    getProduct
      .mockResolvedValueOnce({ id: 11, nome: "Produto Fictício 11" })
      .mockRejectedValueOnce(new Error("falha simulada"));

    renderizar("/admin/products/11");
    await screen.findByText("Produto Fictício 11");

    await act(async () => irPara("/admin/products/12"));

    expect(screen.queryByText("Produto Fictício 11")).not.toBeInTheDocument();
  });

  test("resposta atrasada do produto anterior é ignorada", async () => {
    const primeiro = adiado();
    getProduct
      .mockReturnValueOnce(primeiro.promise)
      .mockResolvedValueOnce({ id: 12, nome: "Produto Fictício 12" });

    renderizar("/admin/products/11");
    await act(async () => irPara("/admin/products/12"));
    expect(screen.getByTestId("form")).toHaveTextContent("Produto Fictício 12");

    await act(async () => {
      primeiro.resolve({ id: 11, nome: "Produto Fictício 11" });
    });
    expect(screen.getByTestId("form")).toHaveTextContent("Produto Fictício 12");
  });
});

describe("EditProduct — skeleton e erro", () => {
  test("carregando: skeleton do formulário com título, 'Voltar' e as seções reais", async () => {
    const resposta = adiado();
    getProduct.mockReturnValueOnce(resposta.promise);

    renderizar("/admin/products/11");

    expect(screen.getByRole("status")).toHaveTextContent(
      "Carregando produto..."
    );
    expect(
      screen.getByRole("heading", { name: "Editar Produto" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Voltar" })).toBeInTheDocument();
    for (const secao of [
      "Informações Básicas",
      "Organização",
      "Comercial",
      "SEO",
    ]) {
      expect(screen.getByText(secao)).toBeInTheDocument();
    }
    expect(screen.queryByTestId("form")).not.toBeInTheDocument();

    await act(async () => {
      resposta.resolve({ id: 11, nome: "Produto Fictício 11" });
    });

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByTestId("form")).toHaveTextContent("Produto Fictício 11");
  });

  test("falha: mensagem de erro (não fica carregando) e 'Tentar novamente' busca de novo", async () => {
    getProduct
      .mockRejectedValueOnce(new Error("falha simulada"))
      .mockResolvedValueOnce({ id: 11, nome: "Produto Fictício 11" });

    renderizar("/admin/products/11");

    expect(
      await screen.findByText("Não foi possível carregar o produto.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(await screen.findByTestId("form")).toHaveTextContent(
      "Produto Fictício 11"
    );
    expect(getProduct).toHaveBeenCalledTimes(2);
    expect(getProduct).toHaveBeenLastCalledWith("11");
  });

  test("404: 'Produto não encontrado' sem 'Tentar novamente'", async () => {
    getProduct.mockRejectedValueOnce({ response: { status: 404 } });

    renderizar("/admin/products/999");

    expect(
      await screen.findByText("Produto não encontrado.")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Tentar novamente" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Voltar para produtos" })
    ).toBeInTheDocument();
  });
});
