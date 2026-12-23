import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import * as authApi from "../api/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const response = await authApi.me();

      setUser(response.usuario ?? response.user ?? response);
    } catch (error) {
      console.error("Erro ao carregar usuário:", error);

      localStorage.removeItem("token");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  async function login(email, password) {
    const response = await authApi.login({
      email,
      senha: password,
    });

    localStorage.setItem("token", response.access_token);

    await loadUser();
  }

  async function register({ nome, email, senha }) {
    await authApi.register({
      nome,
      email,
      senha,
    });

    await login(email, senha);
  }

  // Sai na hora (token apagado mesmo que a API falhe) e avisa o backend,
  // que invalida todas as sessões do usuário
  function logout() {
    const token = localStorage.getItem("token");

    localStorage.removeItem("token");
    setUser(null);

    if (token) {
      authApi.logout(token).catch((error) => {
        console.error("Erro ao encerrar a sessão no servidor:", error);
      });
    }
  }

  const value = {
    user,
    loading,
    login,
    logout,
    register,
    reloadUser: loadUser,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuthContext deve ser usado dentro do AuthProvider.");
  }

  return context;
}
