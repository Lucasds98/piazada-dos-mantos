import { Navigate } from "react-router-dom";
import { useAuthContext } from "../../contexts/AuthContext";

export default function GuestRoute({ children }) {
  const { isAuthenticated, loading } = useAuthContext();

  // Aguarda carregar o usuário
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

  // Já está logado? Vai para Home
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return children;
}
