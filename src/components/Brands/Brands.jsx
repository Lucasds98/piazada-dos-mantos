import { Link } from "react-router-dom";

import { Button, Skeleton } from "../Ui";
import BrandLogo from "./BrandLogo";

import useStoreBrands from "../../hooks/useStoreBrands";

import "./Brands.css";

// Marcas ativas com produtos (useStoreBrands); cada uma abre /marca/:slug
// Título visível "Marcas" em todos os estados; a seção continua identificada
// como região "Marcas" (aria-labelledby aponta para o título)
const TITLE_ID = "brands-title";

function BrandsSection({ busy = false, children }) {
  return (
    <section
      className="brands-section"
      aria-labelledby={TITLE_ID}
      aria-busy={busy || undefined}
    >
      <h2 id={TITLE_ID} className="brands-title">
        Marcas
      </h2>

      {children}
    </section>
  );
}

export default function Brands() {
  const { items, loading, error, reload } = useStoreBrands();

  if (loading) {
    return (
      <BrandsSection busy>
        <div className="brands">
          {[1, 2, 3, 4, 5].map((item) => (
            <Skeleton
              key={item}
              variant="rect"
              width={130}
              height={48}
              radius={999}
            />
          ))}
        </div>

        <span className="brands-sr-only" role="status">
          Carregando marcas...
        </span>
      </BrandsSection>
    );
  }

  if (error) {
    return (
      <BrandsSection>
        <div className="brands brands-message">
          <p>Não foi possível carregar as marcas.</p>

          <Button onClick={reload}>Tentar novamente</Button>
        </div>
      </BrandsSection>
    );
  }

  if (!items.length) {
    return (
      <BrandsSection>
        <div className="brands brands-message">
          <p>Nenhuma marca disponível no momento.</p>
        </div>
      </BrandsSection>
    );
  }

  return (
    <BrandsSection>
      <div className="brands">
        {items.map((brand) => (
          <Link
            key={brand.id}
            to={`/marca/${brand.slug}`}
            className="brand-button"
          >
            <BrandLogo brand={brand} className="brand-button-logo" />

            <span>{brand.nome}</span>
          </Link>
        ))}
      </div>
    </BrandsSection>
  );
}
