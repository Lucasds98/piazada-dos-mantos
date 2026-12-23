import { legacyProductImageUrl } from "../../../utils/imageUrl";

import "./ProductGallery.css";

// Imagens antigas do produto (ProductImage), só para consulta. O envio por
// produto (POST /products/:id/images) foi desativado (410): as imagens agora
// são enviadas por versão, na galeria de cada versão do produto.
export default function ProductGallery({ product }) {
  const images = (product?.images ?? [])
    .map((image) => ({
      id: image.id ?? image.fileName,
      src: legacyProductImageUrl(product, image.fileName),
    }))
    .filter((image) => image.src);

  return (
    <div className="mantos-product-gallery">
      <span className="mantos-product-gallery-label">Galeria do Produto</span>

      <p className="mantos-product-gallery-note">
        As imagens agora são enviadas em cada versão do produto.
      </p>

      {images.length ? (
        <div className="mantos-product-gallery-thumbs">
          {images.map((image, index) => (
            <div key={image.id} className="mantos-product-gallery-thumb">
              <img
                src={image.src}
                alt={`${product?.nome ?? "Produto"} ${index + 1}`}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="mantos-product-gallery-empty">
          Nenhuma imagem antiga neste produto.
        </div>
      )}
    </div>
  );
}
