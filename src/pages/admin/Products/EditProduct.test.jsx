import { act, render, screen } from "@testing-library/react";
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
    expect(screen.getByText("Carregando...")).toBeInTheDocument();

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
