import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";

import http from "../../../../../api/http";
import useProductVariants from "../../../../../hooks/product/useProductVariants";

import VariantGallery from "./VariantGallery";

// Sem API real: só o cliente HTTP é simulado; hook, api e galeria são os reais
jest.mock("../../../../../api/http", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));

jest.mock("react-hot-toast", () => ({
  __esModule: true,
  default: Object.assign(jest.fn(), { success: jest.fn(), error: jest.fn() }),
}));

const imagem = (id, principal = false) => ({
  id,
  url: `https://imagens.exemplo/${id}.jpg`,
  ordem: id,
  principal,
});

const versoes = (...images) => ({
  data: [{ id: 7, nome: "Versão A", ordem: 0, images }],
});

const ANTIGA = imagem(1, true);
const NOVA = imagem(2, true);

const semResposta = (code, message) =>
  Object.assign(new Error(message), { isAxiosError: true, code });

const comResposta = (status, data) =>
  Object.assign(new Error(`HTTP ${status}`), {
    isAxiosError: true,
    response: { status, data },
  });

function Tela() {
  const api = useProductVariants(5);

  return api.variants.map((variant) => (
    <VariantGallery key={variant.id} variant={variant} api={api} />
  ));
}

const exibidas = () =>
  screen.queryAllByAltText(/^Versão A/).map((img) => img.getAttribute("src"));

async function abrirESelecionar() {
  const { container } = render(<Tela />);

  await screen.findByAltText(/^Versão A/);

  userEvent.upload(
    container.querySelector('input[type="file"]'),
    new File(["conteudo"], "camisa.jpg", { type: "image/jpeg" })
  );
}

const salvar = () =>
  userEvent.click(screen.getByRole("button", { name: "Salvar Fotos" }));

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  URL.createObjectURL = jest.fn(() => "blob:previa");
  http.get.mockResolvedValueOnce(versoes(ANTIGA));
});

afterEach(() => {
  console.error.mockRestore();
  delete URL.createObjectURL;
});

test("o envio de imagens tem timeout próprio de 120 s", async () => {
  http.post.mockResolvedValueOnce({ data: { success: true } });
  http.get.mockResolvedValueOnce(versoes(NOVA));

  await abrirESelecionar();
  salvar();

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Imagens enviadas com sucesso.")
  );

  const [url, corpo, config] = http.post.mock.calls[0];
  expect(url).toBe("/products/5/variants/7/images");
  expect(corpo.getAll("files")).toHaveLength(1);
  expect(config.timeout).toBe(120000);
  expect(exibidas()).toEqual([NOVA.url]);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("envio demorado: continua em 'Enviando...', sem erro e sem segundo clique", async () => {
  let concluir;
  http.post.mockReturnValueOnce(
    new Promise((resolve) => {
      concluir = resolve;
    })
  );
  http.get.mockResolvedValueOnce(versoes(NOVA));

  await abrirESelecionar();
  salvar();

  const botao = await screen.findByRole("button", { name: "Enviando..." });
  expect(botao).toBeDisabled();
  userEvent.click(botao);

  await act(async () => concluir({ data: { success: true } }));

  expect(toast.error).not.toHaveBeenCalled();
  expect(http.post).toHaveBeenCalledTimes(1);
});

describe.each([
  ["timeout", semResposta("ECONNABORTED", "timeout of 120000ms exceeded")],
  ["queda de conexão", semResposta("ERR_NETWORK", "Network Error")],
  ["502 do servidor intermediário", comResposta(502, "<html></html>")],
  ["503 sem mensagem da API", comResposta(503, "<html></html>")],
  [
    "500 da API",
    comResposta(500, { statusCode: 500, message: "Internal server error" }),
  ],
])("sem confirmação: %s", (_nome, erro) => {
  test("recarrega a lista, orienta a conferir e não reenvia", async () => {
    http.post.mockRejectedValueOnce(erro);
    http.get.mockResolvedValueOnce(versoes(NOVA));

    await abrirESelecionar();
    salvar();

    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent("Não recebemos a confirmação do envio.");
    expect(aviso).toHaveTextContent("podem ter sido salvas");
    expect(aviso).toHaveTextContent("A lista acima foi atualizada agora.");
    expect(exibidas()).toEqual([NOVA.url]);

    // Nem falha definitiva, nem sucesso
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(http.post).toHaveBeenCalledTimes(1);
  });
});

test("sem conexão também na lista: mantém as imagens e avisa que ela pode estar desatualizada; 'Atualizar lista' só consulta", async () => {
  http.post.mockRejectedValueOnce(semResposta("ERR_NETWORK", "Network Error"));
  http.get
    .mockRejectedValueOnce(semResposta("ERR_NETWORK", "Network Error"))
    .mockResolvedValueOnce(versoes(NOVA));

  await abrirESelecionar();
  salvar();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "ela pode estar desatualizada"
  );
  expect(exibidas()).toEqual([ANTIGA.url]);

  userEvent.click(screen.getByRole("button", { name: "Atualizar lista" }));

  await waitFor(() => expect(exibidas()).toEqual([NOVA.url]));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "A lista acima foi atualizada agora."
  );
  expect(http.post).toHaveBeenCalledTimes(1);
});

test.each([
  [
    503,
    "Não foi possível enviar as imagens agora. Nenhuma imagem foi alterada; tente novamente.",
  ],
  [413, "Cada imagem pode ter no máximo 10 MB."],
])(
  "falha confirmada pela API (%i): mostra a mensagem dela e mantém as imagens",
  async (status, message) => {
    http.post.mockRejectedValueOnce(comResposta(status, { message }));

    await abrirESelecionar();
    salvar();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(exibidas()).toEqual([ANTIGA.url]);
    expect(http.get).toHaveBeenCalledTimes(1);
  }
);

test("novo envio com sucesso remove o aviso do envio anterior", async () => {
  http.post
    .mockRejectedValueOnce(semResposta("ERR_NETWORK", "Network Error"))
    .mockResolvedValueOnce({ data: { success: true } });
  http.get
    .mockResolvedValueOnce(versoes(ANTIGA))
    .mockResolvedValueOnce(versoes(NOVA));

  await abrirESelecionar();
  salvar();
  await screen.findByRole("alert");
  salvar();

  await waitFor(() => expect(toast.success).toHaveBeenCalled());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
