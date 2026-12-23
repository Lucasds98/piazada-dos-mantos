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

// Trata respostas de erro (token expirado, inválido, etc.)
http.interceptors.response.use(
  (response) => response,
  (error) => {
    // skipAuthRedirect: o logout trata o próprio 401 (token já invalidado);
    // não redireciona nem apaga um token de um login feito logo depois
    if (error.response?.status === 401 && !error.config?.skipAuthRedirect) {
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
