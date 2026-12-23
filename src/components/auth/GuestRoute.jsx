import { Navigate, useLocation } from "react-router-dom";
import { useAuthContext } from "../../contexts/AuthContext";
import { getSafeRedirect } from "../../utils/authRedirect";
import { DESTINO_APOS_LOGIN } from "../../config/maintenance";

export default function GuestRoute({ children }) {
  const { isAuthenticated, loading } = useAuthContext();
  const location = useLocation();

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

  // Já está logado? Vai para a página de origem (ou para o início)
  if (isAuthenticated) {
    return (
      <Navigate
        to={getSafeRedirect(location.state, DESTINO_APOS_LOGIN)}
        replace
      />
    );
  }

  return children;
}
