import { useNavigate, useParams } from "react-router-dom";

import { Button, EmptyState, Skeleton } from "../components/Ui";
import ProductCard from "../components/ProductCard/ProductCard";
import BrandLogo from "../components/Brands/BrandLogo";

import useBrandProducts from "../hooks/useBrandProducts";

import "./Marca.css";

// Listagem dos produtos de uma marca (/marca/:slug)
export default function Marca() {
  const { slug } = useParams();

  const navigate = useNavigate();

  const { items, brand, notFound, loading, error, reload } =
    useBrandProducts(slug);

  if (loading) {
    return (
      <div className="container">
        <Skeleton width={280} height={32} style={{ marginBottom: 30 }} />

        <div className="grid">
          {[1, 2, 3, 4].map((item) => (
            <Skeleton key={item} variant="rect" height={320} radius={12} />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container">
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
      <div className="container">
        <EmptyState
          title="Marca não encontrada."
          description="A marca que você procura não existe ou não está disponível."
          action={
            <Button onClick={() => navigate("/")}>Ir para o início</Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="container">
      <h1 className="page-title marca-title">
        <BrandLogo brand={brand} className="marca-logo" />

        <span>{brand.nome}</span>
      </h1>

      {items.length ? (
        <div className="grid">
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
          description={`No momento não há camisas da ${brand.nome}. Volte em breve.`}
          action={
            <Button onClick={() => navigate("/")}>Ir para o início</Button>
          }
        />
      )}
    </div>
  );
}
