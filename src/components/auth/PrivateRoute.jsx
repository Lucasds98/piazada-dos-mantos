import { Navigate, useLocation } from "react-router-dom";
import { useAuthContext } from "../../contexts/AuthContext";
import { Button, EmptyState } from "../Ui";

export default function PrivateRoute({ children }) {
  const {
    isAuthenticated,
    loading,
    sessionError,
    signedOutFrom,
    retrySession,
  } = useAuthContext();
  const location = useLocation();

  // Aguarda a validação do usuário
  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontSize: "18px",
          fontWeight: "600",
        }}
      >
        Carregando...
      </div>
    );
  }

  // Há uma sessão salva, mas o servidor não respondeu: não é falta de login
  if (!isAuthenticated && sessionError) {
    return (
      <EmptyState
        title="Não foi possível conectar ao servidor."
        description="Sua sessão continua salva. Verifique sua conexão e tente novamente."
        action={<Button onClick={retrySession}>Tentar novamente</Button>}
      />
    );
  }

  // Não autenticado
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={
          signedOutFrom === location.pathname ? undefined : { from: location }
        }
      />
    );
  }

  return children;
}
