import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import * as authApi from "../api/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Token salvo que não pôde ser validado (API fora do ar ou sem conexão)
  const [sessionError, setSessionError] = useState(false);
  // Página em que o usuário saiu: o próximo login não volta para ela
  const [signedOutFrom, setSignedOutFrom] = useState(null);

  // Logout ainda em andamento no servidor (ver login)
  const logoutRef = useRef(null);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem("token");

    setSessionError(false);

    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const response = await authApi.me();

      // Saiu ou entrou de novo enquanto esperava: a resposta não vale mais
      if (localStorage.getItem("token") !== token) return;

      setUser(response.usuario ?? response.user ?? response);
    } catch (error) {
      console.error("Erro ao carregar usuário:", error);

      const tokenAtual = localStorage.getItem("token");

      if (tokenAtual && tokenAtual !== token) return;

      // Só o 401 encerra a sessão. Falha de rede, timeout, 404 ou 5xx não
      // dizem nada sobre o token: ele é mantido e a tela permite tentar de novo
      if (error?.response?.status === 401) {
        localStorage.removeItem("token");
        setUser(null);
      } else if (tokenAtual) {
        setSessionError(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  // Página restaurada pelo "voltar" do navegador ou saída feita em outra aba:
  // sem token salvo, a tela não pode continuar autenticada
  useEffect(() => {
    function conferirToken() {
      if (!localStorage.getItem("token")) setUser(null);
    }

    window.addEventListener("pageshow", conferirToken);
    window.addEventListener("storage", conferirToken);

    return () => {
      window.removeEventListener("pageshow", conferirToken);
      window.removeEventListener("storage", conferirToken);
    };
  }, []);

  async function retrySession() {
    setLoading(true);
    await loadUser();
  }

  async function login(email, password) {
    // O logout invalida todos os tokens do usuário. Se ele chegasse ao servidor
    // depois do login, derrubaria a sessão nova
    await logoutRef.current;

    const response = await authApi.login({
      email,
      senha: password,
    });

    localStorage.setItem("token", response.access_token);
    setSignedOutFrom(null);
    setSessionError(false);

    // A resposta do login já traz o usuário (o mesmo de /auth/me): entrar não
    // depende de uma segunda requisição
    if (response.usuario) {
      setUser(response.usuario);
      return;
    }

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
    setSessionError(false);
    setSignedOutFrom(window.location.pathname);

    if (token) {
      logoutRef.current = authApi.logout(token).catch((error) => {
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
    retrySession,
    sessionError,
    signedOutFrom,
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
