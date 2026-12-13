import { useState } from "react";
import Skeleton from "../Skeleton/Skeleton";
import "./ProductImage.css";

export default function ProductImage({
  src,
  alt,
  width = "100%",
  height = 400,
  fit = "contain",
  radius = 12,
  className = "",
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  return (
    <div
      className={`mantos-product-image ${className}`}
      style={{
        width,
        height,
        borderRadius: radius,
      }}
    >
      {loading && (
        <Skeleton
          variant="rectangular"
          width="100%"
          height="100%"
          radius={radius}
        />
      )}

      {!error ? (
        <img
          src={src}
          alt={alt}
          className={`mantos-product-image-img ${
            loading ? "mantos-product-image-hidden" : ""
          }`}
          style={{
            objectFit: fit,
          }}
          onLoad={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setError(true);
          }}
        />
      ) : (
        <div className="mantos-product-image-error">Imagem indisponível</div>
      )}
    </div>
  );
}
