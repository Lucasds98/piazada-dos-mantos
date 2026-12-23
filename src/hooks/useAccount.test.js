import { act, renderHook, waitFor } from "@testing-library/react";

import useAccount from "./useAccount";

import { changeMyPassword, getMyProfile } from "../api/users";

jest.mock("../api/users", () => ({
  getMyProfile: jest.fn(),
  updateMyProfile: jest.fn(),
  changeMyPassword: jest.fn(),
}));
jest.mock("../contexts/AuthContext", () => ({
  useAuthContext: () => ({ reloadUser: jest.fn() }),
}));

const PAYLOAD = {
  senhaAtual: "Senha@123",
  novaSenha: "NovaSenha#2026",
  confirmacaoSenha: "NovaSenha#2026",
};

async function renderAccount() {
  const view = renderHook(() => useAccount());

  await waitFor(() => expect(view.result.current.loading).toBe(false));

  return view;
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("token", "token-antigo");
  getMyProfile.mockResolvedValue({ id: 7, nome: "Ana", provider: "LOCAL" });
});

test("troca de senha: guarda o token novo devolvido pelo backend", async () => {
  changeMyPassword.mockResolvedValue({
    message: "Senha alterada com sucesso.",
    access_token: "token-novo",
  });

  const { result } = await renderAccount();

  let resposta;

  await act(async () => {
    resposta = await result.current.changePassword(PAYLOAD);
  });

  expect(changeMyPassword).toHaveBeenCalledWith(PAYLOAD);
  expect(localStorage.getItem("token")).toBe("token-novo");
  expect(resposta).toEqual({
    message: "Senha alterada com sucesso.",
    access_token: "token-novo",
  });
});

test("resposta sem token: mantém o token atual", async () => {
  changeMyPassword.mockResolvedValue({
    message: "Senha alterada com sucesso.",
  });

  const { result } = await renderAccount();

  await act(async () => {
    await result.current.changePassword(PAYLOAD);
  });

  expect(localStorage.getItem("token")).toBe("token-antigo");
});

test("erro na troca: mantém o token atual e repassa o erro", async () => {
  const erro = new Error("A senha atual está incorreta.");

  changeMyPassword.mockRejectedValue(erro);

  const { result } = await renderAccount();

  await act(async () => {
    await expect(result.current.changePassword(PAYLOAD)).rejects.toBe(erro);
  });

  expect(localStorage.getItem("token")).toBe("token-antigo");
});
