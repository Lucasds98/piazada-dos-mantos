import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button, Skeleton } from "../Ui";
import CardCamisa from "../ProductCard/ProductCard";

import "./ProductSection.css";

// "error"/"onRetry" e "emptyMessage" são opcionais: sem "emptyMessage", a
// seção vazia não é exibida. "icone" (ex.: emoji) é decorativo: aparece antes
// do título, mas leitores de tela leem somente o "titulo"
export default function ProductSection({
  titulo,
  icone,
  camisas = [],
  loading = false,
  error = null,
  onRetry,
  emptyMessage,
  onCardClick,
  onVerTodas,
}) {
  const carouselRef = useRef(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  // Cada seta só aparece quando há o que rolar naquela direção (a tolerância
  // de 1px absorve arredondamentos de zoom/subpixel)
  const updateArrows = useCallback(() => {
    const el = carouselRef.current;

    if (!el) {
      setCanScrollPrev(false);
      setCanScrollNext(false);
      return;
    }

    setCanScrollPrev(el.scrollLeft > 1);
    setCanScrollNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  // Recalcula quando o carrossel aparece, quando a lista muda e quando a
  // largura disponível muda (ResizeObserver, com fallback para resize)
  useEffect(() => {
    updateArrows();

    const el = carouselRef.current;
    if (!el) return undefined;

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateArrows);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateArrows);
    return () => window.removeEventListener("resize", updateArrows);
  }, [updateArrows, camisas, loading, error]);

  const heading = (
    <h2>
      {icone && <span aria-hidden="true">{icone} </span>}
      {titulo}
    </h2>
  );

  function scroll(direction) {
    if (!carouselRef.current) return;

    carouselRef.current.scrollBy({
      left: direction === "right" ? 320 : -320,
      behavior: "smooth",
    });
  }

  if (loading) {
    return (
      <section className="product-section" aria-busy="true">
        <div className="section-header">{heading}</div>

        <div className="carousel product-section-skeleton">
          {[1, 2, 3, 4].map((item) => (
            <Skeleton key={item} variant="rect" height={360} radius={18} />
          ))}
        </div>

        <span className="product-section-sr-only" role="status">
          Carregando...
        </span>
      </section>
    );
  }

  if (error) {
    return (
      <section className="product-section">
        <div className="section-header">{heading}</div>

        <div className="product-section-message">
          <p>Não foi possível carregar as camisas.</p>

          {onRetry && <Button onClick={onRetry}>Tentar novamente</Button>}
        </div>
      </section>
    );
  }

  if (!camisas.length) {
    if (!emptyMessage) return null;

    return (
      <section className="product-section">
        <div className="section-header">{heading}</div>

        <div className="product-section-message">
          <p>{emptyMessage}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="product-section">
      <div className="section-header">
        {heading}

        {onVerTodas && (
          // O aria-label substitui o texto visível na leitura (inclusive a
          // seta) e identifica a seção
          <button
            className="ver-todas"
            onClick={onVerTodas}
            aria-label={`Ver todas: ${titulo}`}
          >
            Ver todas →
          </button>
        )}
      </div>

      <div className="carousel-wrapper">
        {canScrollPrev && (
          <button
            type="button"
            className="carousel-btn left"
            onClick={() => scroll("left")}
            aria-label="Anterior"
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
        )}

        <div ref={carouselRef} className="carousel" onScroll={updateArrows}>
          {camisas.map((camisa) => (
            <CardCamisa key={camisa.id} camisa={camisa} onClick={onCardClick} />
          ))}
        </div>

        {canScrollNext && (
          <button
            type="button"
            className="carousel-btn right"
            onClick={() => scroll("right")}
            aria-label="Próxima"
          >
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
