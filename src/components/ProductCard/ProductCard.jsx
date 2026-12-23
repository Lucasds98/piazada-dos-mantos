import { useState } from "react";

import { FavoriteButton, Price } from "../Ui";
import useFavorites from "../../hooks/useFavorites";
import { resolveImageUrl } from "../../utils/imageUrl";

import "./ProductCard.css";

// favoritavel=false oculta o coração (ex.: páginas com IDs estáticos)
export default function ProductCard({ camisa, onClick, favoritavel = true }) {
  const [loaded, setLoaded] = useState(false);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);

  const { isFavorite, toggleFavorite } = useFavorites();

  if (!camisa) return null;

  const imagem = resolveImageUrl(camisa.imagens?.[0] ?? camisa.imagem);

  // Usa a miniatura quando existir; se falhar ao carregar, volta ao original
  const src = camisa.thumbnail && !thumbnailFailed ? camisa.thumbnail : imagem;

  function handleImageError() {
    if (camisa.thumbnail && !thumbnailFailed) {
      setThumbnailFailed(true);
    }
  }

  function handleClick() {
    onClick?.(camisa);
  }

  function handleFavorite(e) {
    e.stopPropagation();

    toggleFavorite(camisa.id);
  }

  return (
    <article className="product-card" onClick={handleClick}>
      <div className="product-card-image">
        {favoritavel && (
          <FavoriteButton
            className="favorite-button"
            active={isFavorite(camisa.id)}
            onClick={handleFavorite}
          />
        )}

        {camisa.novo && <span className="product-card-badge">NOVO</span>}

        <img
          src={src}
          alt={camisa.nome}
          width={600}
          height={600}
          loading="lazy"
          decoding="async"
          className={`product-card-img ${loaded ? "loaded" : "loading"}`}
          onLoad={() => setLoaded(true)}
          onError={handleImageError}
        />
      </div>

      <div className="product-card-body">
        <h3 title={camisa.nome}>{camisa.nome}</h3>

        {camisa.preco != null && (
          <div className="product-card-price">
            {camisa.precoAPartirDe && (
              <span className="product-card-price-label">A partir de</span>
            )}

            <Price price={camisa.preco} />
          </div>
        )}

        <button className="product-card-button" type="button">
          Ver detalhes
        </button>
      </div>
    </article>
  );
}
