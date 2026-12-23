import http from "./http";

export async function login({ email, senha }) {
  const response = await http.post("/auth/login", {
    email,
    senha,
  });

  return response.data;
}

export async function register({ nome, email, senha }) {
  const response = await http.post("/auth/register", {
    nome,
    email,
    senha,
  });

  return response.data;
}

export async function me() {
  const response = await http.get("/auth/me");
  return response.data;
}

// Encerra todas as sessões do usuário no backend. O token é passado
// explicitamente porque o AuthContext já o removeu do localStorage.
// Corpo {}: com null o axios envia "null" e o parser JSON do backend responde 400.
// skipAuthRedirect: token já invalidado (401) não leva para /login; quem chamou
// decide a navegação.
export async function logout(token) {
  const { data } = await http.post(
    "/auth/logout",
    {},
    {
      headers: { Authorization: `Bearer ${token}` },
      skipAuthRedirect: true,
    }
  );

  return data;
}

export async function forgotPassword(email) {
  const { data } = await http.post("/auth/forgot-password", {
    email,
  });

  return data;
}

export async function resetPassword(token, password) {
  const { data } = await http.post("/auth/reset-password", {
    token,
    password,
  });

  return data;
}
