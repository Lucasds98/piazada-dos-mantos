import axios from "axios";

const http = axios.create({
  baseURL: process.env.REACT_APP_API_URL?.replace(/\/$/, ""),
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Adiciona o token automaticamente em todas as requisições
http.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// A requisição usou o token que está salvo agora (ou nenhum dos dois existe)
function isCurrentSession(config) {
  const token = localStorage.getItem("token");
  const enviado = config?.headers?.Authorization;

  return token ? enviado === `Bearer ${token}` : !enviado;
}

// Trata respostas de erro (token expirado, inválido, etc.)
http.interceptors.response.use(
  (response) => response,
  (error) => {
    // skipAuthRedirect: o logout trata o próprio 401 (token já invalidado);
    // não redireciona nem apaga um token de um login feito logo depois
    // Só a sessão atual é encerrada: um 401 atrasado de uma sessão anterior
    // não pode apagar o token de um login feito depois
    if (
      error.response?.status === 401 &&
      !error.config?.skipAuthRedirect &&
      isCurrentSession(error.config)
    ) {
      console.warn("Sessão expirada. Redirecionando para login...");

      localStorage.removeItem("token");

      // Evita loop infinito quando já estiver no login
      if (
        window.location.pathname !== "/login" &&
        window.location.pathname !== "/register"
      ) {
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  }
);

export default http;
