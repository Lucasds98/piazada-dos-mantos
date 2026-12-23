import { useNavigate } from "react-router-dom";

import { Button, EmptyState } from "../../components/Ui";

/** Rota desconhecida (path="*"), dentro do layout público. */
export default function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="container">
      <EmptyState
        title="Página não encontrada."
        description="O endereço que você acessou não existe ou foi alterado."
        action={<Button onClick={() => navigate("/")}>Ir para o início</Button>}
      />
    </div>
  );
}
