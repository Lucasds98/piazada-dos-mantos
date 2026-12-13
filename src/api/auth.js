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
