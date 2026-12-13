import { useState } from "react";

// Logo da marca (Brand.logo). Sem logo ou com falha ao carregar, não exibe
// nada: o nome da marca fica sempre visível ao lado
export default function BrandLogo({ brand, className = "" }) {
  const [failed, setFailed] = useState(false);

  if (!brand?.logo || failed) return null;

  return (
    <img
      src={brand.logo}
      alt=""
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
