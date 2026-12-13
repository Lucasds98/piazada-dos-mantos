import { useNavigate, useSearchParams } from "react-router-dom";

import { Button, EmptyState, Skeleton } from "../components/Ui";
import ProductCard from "../components/ProductCard/ProductCard";

import useProductSearch from "../hooks/useProductSearch";

export default function Busca() {
  const [params] = useSearchParams();

  const navigate = useNavigate();

  const termo = (params.get("q") || "").trim();

  const { results, loading, error, reload } = useProductSearch(termo);

  if (!termo) {
    return (
      <div className="container">
        <EmptyState
          title="O que você está procurando?"
          description="Use a busca no topo da página para encontrar times, ligas ou camisas."
        />
      </div>
    );
  }

  return (
    <div className="container">
      <h1 className="page-title">
        Resultado da busca para:{" "}
        <span style={{ color: "#22c55e" }}>{termo}</span>
      </h1>

      {loading && (
        <div className="grid">
          {[1, 2, 3, 4].map((item) => (
            <Skeleton key={item} variant="rect" height={320} radius={12} />
          ))}
        </div>
      )}

      {!loading && error && (
        <EmptyState
          title="Não foi possível buscar as camisas."
          description="Verifique sua conexão e tente novamente."
          action={<Button onClick={reload}>Tentar novamente</Button>}
        />
      )}

      {!loading && !error && results.length === 0 && (
        <EmptyState
          title="Nenhuma camisa encontrada."
          description="Tente outro nome de time, liga, temporada ou categoria."
          action={
            <Button onClick={() => navigate("/")}>Ir para o início</Button>
          }
        />
      )}

      {!loading && !error && results.length > 0 && (
        <div className="grid">
          {results.map((product) => (
            <ProductCard
              key={product.id}
              camisa={product}
              onClick={() => navigate(`/produto/${product.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
