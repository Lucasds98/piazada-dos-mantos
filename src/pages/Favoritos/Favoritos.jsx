import { useNavigate } from "react-router-dom";

import { Button, EmptyState, Skeleton } from "../../components/Ui";
import ProductCard from "../../components/ProductCard/ProductCard";

import useFavorites from "../../hooks/useFavorites";

import "./Favoritos.css";

// Mesmo formato de card usado em Time.jsx
function buildProductImageUrl(product, fileName) {
  const league = product.team?.league;

  if (!league?.country?.slug) return null;

  return `/images/${league.country.slug}/${league.slug}/${product.team.slug}/${product.folder}/${fileName}`;
}

// Miniatura gerada em {folder}/thumbs/{nome}.webp
function buildThumbnailUrl(product, fileName) {
  const name = fileName.replace(/\.[^.]+$/, "");

  return buildProductImageUrl(product, `thumbs/${name}.webp`);
}

function toProductCard(product) {
  const firstImage = product.images?.[0];

  return {
    id: product.id,
    nome: product.nome,
    novo: product.lancamento ?? false,
    imagens: (product.images ?? [])
      .map((image) => buildProductImageUrl(product, image.fileName))
      .filter(Boolean),
    thumbnail: firstImage
      ? buildThumbnailUrl(product, firstImage.fileName)
      : null,
  };
}

export default function Favoritos() {
  const navigate = useNavigate();

  const { favorites, loading, error, reload } = useFavorites();

  // Itens otimistas (ainda sem dados do produto) aparecem quando a API responder
  const products = favorites
    .filter((favorite) => favorite.product)
    .map((favorite) => toProductCard(favorite.product));

  return (
    <div className="container favoritos">
      <h1 className="page-title">Meus favoritos</h1>

      {loading && !favorites.length ? (
        <div className="grid">
          {[1, 2, 3, 4].map((item) => (
            <Skeleton key={item} variant="rect" height={320} radius={12} />
          ))}
        </div>
      ) : error && !favorites.length ? (
        <EmptyState
          title="Não foi possível carregar seus favoritos."
          description="Verifique sua conexão e tente novamente."
          action={<Button onClick={reload}>Tentar novamente</Button>}
        />
      ) : products.length ? (
        <>
          <p className="favoritos-total">
            {products.length === 1
              ? "1 produto salvo"
              : `${products.length} produtos salvos`}
          </p>

          <div className="grid">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                camisa={product}
                onClick={() => navigate(`/produto/${product.id}`)}
              />
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          title="Você ainda não tem produtos favoritos."
          description="Toque no coração de uma camisa para guardá-la aqui."
          action={
            <Button onClick={() => navigate("/")}>Explorar camisas</Button>
          }
        />
      )}
    </div>
  );
}
