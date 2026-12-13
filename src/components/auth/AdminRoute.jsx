import { Navigate } from "react-router-dom";

import { useAuthContext } from "../../contexts/AuthContext";

import PrivateRoute from "./PrivateRoute";

// Exige perfil ADMIN (o usuário vem do AuthContext, carregado por /auth/me)
function RequireAdmin({ children }) {
  const { user } = useAuthContext();

  if (user?.perfil !== "ADMIN") {
    return <Navigate to="/" replace />;
  }

  return children;
}

// Rotas administrativas: PrivateRoute cuida do carregamento e do
// redirecionamento para /login; aqui só é verificado o perfil.
export default function AdminRoute({ children }) {
  return (
    <PrivateRoute>
      <RequireAdmin>{children}</RequireAdmin>
    </PrivateRoute>
  );
}
