import { useParams, useNavigate } from "react-router-dom";

import { Button, EmptyState, Skeleton } from "../components/Ui";
import ProductCard from "../components/ProductCard/ProductCard";

import useCategoryProducts from "../hooks/useCategoryProducts";

import "./Categoria.css";

export default function Categoria() {
  const { slug } = useParams();

  const navigate = useNavigate();

  const { items, title, notFound, loading, error, reload } =
    useCategoryProducts(slug);

  if (loading) {
    return (
      <div className="categoria">
        <Skeleton width={280} height={32} style={{ marginBottom: 30 }} />

        <div className="categoria-grid">
          {[1, 2, 3, 4].map((item) => (
            <Skeleton key={item} variant="rect" height={320} radius={12} />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="categoria">
        <EmptyState
          title="Não foi possível carregar as camisas."
          description="Verifique sua conexão e tente novamente."
          action={<Button onClick={reload}>Tentar novamente</Button>}
        />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="categoria">
        <EmptyState
          title="Categoria não encontrada."
          description="A categoria que você procura não existe ou não está disponível."
          action={
            <Button onClick={() => navigate("/")}>Ir para o início</Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="categoria">
      <h1 className="categoria-title">{title}</h1>

      {items.length ? (
        <div className="categoria-grid">
          {items.map((product) => (
            <ProductCard
              key={product.id}
              camisa={product}
              onClick={() => navigate(`/produto/${product.id}`)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title="Nenhuma camisa disponível."
          description={`No momento não há camisas em ${title}. Volte em breve.`}
          action={
            <Button onClick={() => navigate("/")}>Ir para o início</Button>
          }
        />
      )}
    </div>
  );
}
