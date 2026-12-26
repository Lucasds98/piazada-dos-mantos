import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import Settings from "./index";
import { erroOrdemFaixas, getAlteracoes, toFormValues } from "./settingsForm";

import useAdminSettings from "../../../hooks/useAdminSettings";

jest.mock("../../../hooks/useAdminSettings", () => jest.fn());
jest.mock("react-hot-toast", () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const VAZIAS = {
  personalizacaoPreco: null,
  tamanhoEspecialPreco: 19.99,
  freteGratisAtivo: false,
  freteGratisAcimaDe: null,
  faixa1MaxKm: null,
  faixa1Valor: null,
  faixa2MaxKm: null,
  faixa2Valor: null,
  faixa3MaxKm: null,
  faixa3Valor: null,
  origemCep: null,
  origemEndereco: null,
  cidadesCobertura: ["Curitiba", "Pinhais"],
};
const COMPLETAS = {
  ...VAZIAS,
  faixa1MaxKm: 5,
  faixa1Valor: 10,
  faixa2MaxKm: 10,
  faixa2Valor: 20,
  faixa3MaxKm: 25,
  faixa3Valor: 30,
};

let saveSettings;

function setup(valores = VAZIAS) {
  saveSettings = jest.fn().mockResolvedValue({});
  useAdminSettings.mockReturnValue({
    settings: { valores, versao: "v1", ausentes: [], invalidas: [] },
    loading: false,
    error: null,
    reload: jest.fn(),
    saveSettings,
  });

  render(
    <MemoryRouter>
      <Settings />
    </MemoryRouter>
  );
}

const campo = (nome) => screen.getByRole("textbox", { name: nome });
const salvar = () => screen.getByRole("button", { name: /Salvar alterações/ });

async function salvarEConfirmar() {
  await userEvent.click(salvar());
  await userEvent.click(
    await screen.findByRole("button", { name: "Confirmar e salvar" })
  );
}

test("nunca configurado não conta como alteração; limite de 25 km visível", () => {
  setup();

  expect(screen.getByText("Nenhuma alteração")).toBeInTheDocument();
  expect(screen.queryByText("Alterado")).not.toBeInTheDocument();
  expect(salvar()).toBeDisabled();
  expect(screen.getByRole("note")).toHaveTextContent("Limite de 25 km");
});

test.each([
  ["Faixa 1 — valor", "10,00", { faixa1Valor: 10 }],
  ["Faixa 3 — até", "25", { faixa3MaxKm: 25 }],
  ["Personalização (nome e número)", "35", { personalizacaoPreco: 35 }],
  [
    "Endereço de origem",
    "Rua de Teste, 1",
    { origemEndereco: "Rua de Teste, 1" },
  ],
  ["CEP de origem", "80010000", { origemCep: "80010000" }],
])("salva só %s, com os demais vazios", async (nome, texto, payload) => {
  setup();

  await userEvent.type(campo(nome), texto);
  expect(screen.getByText("1 alteração não salva")).toBeInTheDocument();
  await salvarEConfirmar();

  await waitFor(() => expect(saveSettings).toHaveBeenCalledWith(payload));
});

test("faixa 3 acima de 25 km é recusada", async () => {
  setup();

  await userEvent.type(campo("Faixa 3 — até"), "26");
  await userEvent.click(salvar());

  expect(
    await screen.findByText("A distância máxima é 25 km.")
  ).toBeInTheDocument();
  expect(saveSettings).not.toHaveBeenCalled();
});

test("ligar o frete grátis exige o valor; com ele, salva os dois", async () => {
  setup();

  await userEvent.click(screen.getByRole("checkbox", { name: "Frete grátis" }));
  await userEvent.click(salvar());

  expect(
    await screen.findByText("Informe o valor para ligar o frete grátis.")
  ).toBeInTheDocument();

  await userEvent.type(campo("Frete grátis acima de"), "400");
  await salvarEConfirmar();

  await waitFor(() =>
    expect(saveSettings).toHaveBeenCalledWith({
      freteGratisAtivo: true,
      freteGratisAcimaDe: 400,
    })
  );
});

test("desligar o frete grátis salva só isso e mostra antes → depois", async () => {
  setup({ ...COMPLETAS, freteGratisAtivo: true, freteGratisAcimaDe: 300 });

  await userEvent.click(screen.getByRole("checkbox", { name: "Frete grátis" }));
  await userEvent.click(salvar());

  const dialogo = (await screen.findByText("Confirmar alterações")).closest(
    "[role=dialog], .modal, div"
  ).parentElement;
  expect(within(dialogo).getByText("Desligado")).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole("button", { name: "Confirmar e salvar" })
  );

  await waitFor(() =>
    expect(saveSettings).toHaveBeenCalledWith({ freteGratisAtivo: false })
  );
});

test("apagar um valor já configurado não vira zero", async () => {
  setup(COMPLETAS);

  await userEvent.clear(campo("Faixa 1 — valor"));
  await userEvent.click(salvar());

  expect(await screen.findByText("Informe o valor.")).toBeInTheDocument();
  expect(saveSettings).not.toHaveBeenCalled();
});

test("resumo mostra as três faixas e o que é a combinar", () => {
  setup(COMPLETAS);

  expect(
    screen.getByText(
      /acima de 10 até 25 km: .*30,00 · acima de 25 km: a combinar/
    )
  ).toHaveTextContent("Frete grátis desligado.");
});

test("frete grátis ligado sem valor: o resumo mantém as faixas completas", async () => {
  setup(COMPLETAS);

  await userEvent.click(screen.getByRole("checkbox", { name: "Frete grátis" }));

  expect(screen.queryByText(/Complete as faixas/)).not.toBeInTheDocument();
  expect(screen.getByText(/acima de 25 km: a combinar/)).toHaveTextContent(
    "Frete grátis ligado: falta informar o valor mínimo."
  );

  await userEvent.type(campo("Frete grátis acima de"), "300");

  expect(screen.getByText(/acima de 25 km: a combinar/)).toHaveTextContent(
    /Frete grátis acima de .*300,00, até 25 km\./
  );
});

test("faixa vazia: o resumo pede para completar as faixas", async () => {
  setup(COMPLETAS);

  await userEvent.clear(campo("Faixa 2 — valor"));

  expect(screen.getByText(/Complete as faixas/)).toBeInTheDocument();
});

describe("settingsForm", () => {
  test("backend → formulário → sem diferenças (vazias e completas)", () => {
    expect(getAlteracoes(VAZIAS, toFormValues(VAZIAS))).toEqual([]);
    expect(getAlteracoes(COMPLETAS, toFormValues(COMPLETAS))).toEqual([]);
  });

  test.each([
    ["faixa1MaxKm", "10", "Deve ser menor que a distância da faixa 2."],
    ["faixa2MaxKm", "5", "Deve ser maior que a distância da faixa 1."],
    ["faixa3MaxKm", "10", "Deve ser maior que a distância da faixa 2."],
    ["faixa2Valor", "31", "Deve ser menor ou igual ao valor da faixa 3."],
    ["faixa3Valor", "19", "Deve ser maior ou igual ao valor da faixa 2."],
    ["faixa3Valor", "20", null],
    ["personalizacaoPreco", "1", null],
  ])("ordem das faixas: %s = %s → %s", (name, valor, esperado) => {
    const values = { ...toFormValues(COMPLETAS), [name]: valor };

    expect(erroOrdemFaixas(name, values)).toBe(esperado);
  });

  test("vizinhas ainda vazias não geram erro", () => {
    const values = { ...toFormValues(VAZIAS), faixa2MaxKm: "10" };

    expect(erroOrdemFaixas("faixa2MaxKm", values)).toBeNull();
  });
});
