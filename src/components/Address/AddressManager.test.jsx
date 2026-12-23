import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";

import AddressManager from "./AddressManager";

import useAddresses from "../../hooks/useAddresses";

jest.mock("react-hot-toast", () => {
  const toast = jest.fn();
  toast.success = jest.fn();
  toast.error = jest.fn();

  return { __esModule: true, default: toast };
});

jest.mock("../../hooks/useAddresses", () => jest.fn());

// O formulário real não é o alvo: só dispara o envio
jest.mock("./AddressForm", () => ({ onSubmit }) => (
  <button type="button" onClick={() => onSubmit({})}>
    Enviar formulário
  </button>
));

const saveAddress = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});

  useAddresses.mockReturnValue({
    addresses: [],
    loading: false,
    error: null,
    reload: jest.fn(),
    saveAddress,
    removeAddress: jest.fn(),
    setPrincipal: jest.fn(),
  });
});

afterEach(() => {
  console.error.mockRestore();
});

function apiError(message) {
  return { response: { status: 400, data: { message } } };
}

async function enviarNovoEndereco() {
  render(<AddressManager />);

  userEvent.click(screen.getByRole("button", { name: "Cadastrar endereço" }));
  userEvent.click(screen.getByRole("button", { name: "Enviar formulário" }));

  await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));

  return toast.error.mock.calls[0][0];
}

test("lista de validação da API exibe as mensagens específicas", async () => {
  saveAddress.mockRejectedValue(apiError(["CPF inválido."]));

  expect(await enviarNovoEndereco()).toBe("CPF inválido.");
});

test("várias mensagens de validação são exibidas juntas", async () => {
  saveAddress.mockRejectedValue(
    apiError(["CPF inválido.", "CEP inválido. Informe 8 dígitos."])
  );

  expect(await enviarNovoEndereco()).toBe(
    "CPF inválido. CEP inválido. Informe 8 dígitos."
  );
});

test("mensagem em texto da API continua sendo exibida", async () => {
  saveAddress.mockRejectedValue(
    apiError(
      "Para trocar o endereço principal, marque outro endereço como principal."
    )
  );

  expect(await enviarNovoEndereco()).toBe(
    "Para trocar o endereço principal, marque outro endereço como principal."
  );
});

test("sem mensagem da API usa o texto genérico", async () => {
  saveAddress.mockRejectedValue(new Error("Network Error"));

  expect(await enviarNovoEndereco()).toBe(
    "Não foi possível cadastrar o endereço. Verifique os dados."
  );
});

test("lista vazia usa o texto genérico", async () => {
  saveAddress.mockRejectedValue(apiError([]));

  expect(await enviarNovoEndereco()).toBe(
    "Não foi possível cadastrar o endereço. Verifique os dados."
  );
});
