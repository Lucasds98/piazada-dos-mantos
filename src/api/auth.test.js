import { AxiosError } from "axios";

import http from "./http";
import { logout } from "./auth";

// Captura a requisição que o axios realmente montaria (sem rede)
let enviada;

// Resposta que o "servidor" devolve (mudável no teste)
let resposta;

beforeEach(() => {
  enviada = null;
  resposta = { status: 200, data: { message: "Sessão encerrada." } };
  localStorage.clear();
  window.history.pushState({}, "", "/");
  http.defaults.adapter = async (config) => {
    enviada = config;

    const response = { ...resposta, statusText: "", headers: {}, config };

    // Como os adapters do axios: status de erro vira rejeição
    if (response.status >= 400) {
      throw new AxiosError("erro", "ERR_BAD_REQUEST", config, null, response);
    }

    return response;
  };
});

afterEach(() => {
  jest.restoreAllMocks();
});

test("logout: POST /auth/logout com o token informado e corpo JSON válido", async () => {
  const resposta = await logout("token-atual");

  expect(enviada.method).toBe("post");
  expect(enviada.url).toBe("/auth/logout");
  expect(enviada.headers.Authorization).toBe("Bearer token-atual");
  // "null" é recusado com 400 pelo parser JSON estrito do backend
  expect(enviada.data).toBe("{}");
  expect(resposta).toEqual({ message: "Sessão encerrada." });
});

test("logout com token já invalidado (401): não redireciona nem apaga o token de um login novo", async () => {
  resposta = { status: 401, data: { message: "Unauthorized" } };
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

  // O usuário já entrou de novo antes de o 401 do logout antigo chegar
  localStorage.setItem("token", "token-do-login-novo");

  await expect(logout("token-antigo")).rejects.toMatchObject({
    response: { status: 401 },
  });

  expect(enviada.skipAuthRedirect).toBe(true);
  expect(localStorage.getItem("token")).toBe("token-do-login-novo");
  expect(window.location.pathname).toBe("/");
  expect(warn).not.toHaveBeenCalled();
});

test("outras requisições com 401 continuam com o tratamento padrão", async () => {
  resposta = { status: 401, data: { message: "Unauthorized" } };
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

  // jsdom não navega; só registra a tentativa no console
  jest.spyOn(console, "error").mockImplementation(() => {});
  localStorage.setItem("token", "token-expirado");

  await expect(http.get("/users/me")).rejects.toMatchObject({
    response: { status: 401 },
  });

  expect(localStorage.getItem("token")).toBeNull();
  expect(warn).toHaveBeenCalledWith(
    "Sessão expirada. Redirecionando para login..."
  );
});
