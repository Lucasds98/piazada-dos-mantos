import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

import "./ProductDetailGallery.css";

// Distância mínima (px) de um arraste horizontal para trocar de imagem
const SWIPE_THRESHOLD = 40;

const ZOOM_SCALE = 2;

function isCoarsePointer() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches
  );
}

// Troca para a imagem original se a miniatura não existir
function handleThumbError(event, fallback) {
  const img = event.currentTarget;

  if (fallback && img.dataset.fallback !== "1") {
    img.dataset.fallback = "1";
    img.src = fallback;
  }
}

function useSwipe(onPrev, onNext) {
  const start = useRef(null);

  return {
    onTouchStart: (event) => {
      const touch = event.touches[0];

      start.current = { x: touch.clientX, y: touch.clientY };
    },
    onTouchEnd: (event) => {
      if (!start.current) return;

      const touch = event.changedTouches[0];
      const dx = touch.clientX - start.current.x;
      const dy = touch.clientY - start.current.y;

      start.current = null;

      if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) < Math.abs(dy)) {
        return;
      }

      if (dx > 0) onPrev();
      else onNext();
    },
  };
}

/**
 * Galeria da página pública de produto.
 *
 * images: [{ src, thumb, alt }] — src é a imagem original (principal e
 * lightbox); thumb é a miniatura leve (cai para src se não existir).
 */
export default function ProductDetailGallery({ images = [], productName }) {
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoom, setZoom] = useState(null);

  const thumbsRef = useRef(null);
  const closeButtonRef = useRef(null);
  const lastFocusRef = useRef(null);

  const total = images.length;
  const current = images[Math.min(index, total - 1)] ?? null;
  const hasMany = total > 1;

  const goTo = useCallback(
    (next) => {
      if (!total) return;

      setIndex(((next % total) + total) % total);
      setZoom(null);
    },
    [total]
  );

  const prev = useCallback(() => goTo(index - 1), [goTo, index]);
  const next = useCallback(() => goTo(index + 1), [goTo, index]);

  const swipe = useSwipe(prev, next);

  // Nova lista de imagens (ex.: troca de versão) volta para a primeira
  useEffect(() => {
    setIndex(0);
    setZoom(null);
  }, [images]);

  // Mantém a miniatura ativa visível na faixa
  useEffect(() => {
    const active = thumbsRef.current?.querySelector(`[data-index="${index}"]`);

    active?.scrollIntoView?.({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
  }, [index]);

  function openLightbox() {
    if (!current) return;

    lastFocusRef.current = document.activeElement;
    setZoom(null);
    setLightboxOpen(true);
  }

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
    setZoom(null);
    lastFocusRef.current?.focus?.();
  }, []);

  // Teclado, bloqueio de rolagem e foco enquanto o lightbox está aberto
  useEffect(() => {
    if (!lightboxOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeLightbox();
      } else if (event.key === "ArrowLeft" && hasMany) {
        event.preventDefault();
        prev();
      } else if (event.key === "ArrowRight" && hasMany) {
        event.preventDefault();
        next();
      }
    }

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [lightboxOpen, hasMany, prev, next, closeLightbox]);

  function handleMainKeyDown(event) {
    if (!hasMany) return;

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      prev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      next();
    }
  }

  // Zoom simples: clique alterna a ampliação a partir do ponto clicado
  function toggleZoom(event) {
    event.stopPropagation();

    if (isCoarsePointer()) return;

    if (zoom) {
      setZoom(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;

    setZoom({
      x: Number.isFinite(x) ? x : 50,
      y: Number.isFinite(y) ? y : 50,
    });
  }

  if (!current) {
    return (
      <div className="pdg">
        <div className="pdg-main pdg-main-empty">
          <p>Imagem indisponível</p>
        </div>
      </div>
    );
  }

  const position = Math.min(index, total - 1);

  return (
    <div className="pdg">
      <div
        className="pdg-main"
        role="group"
        aria-roledescription="galeria"
        aria-label={`Imagens de ${productName}`}
        onKeyDown={handleMainKeyDown}
        {...swipe}
      >
        <button
          type="button"
          className="pdg-main-button"
          aria-label="Ampliar imagem"
          onClick={openLightbox}
        >
          <img
            key={current.src}
            className="pdg-main-image"
            src={current.src}
            alt={current.alt}
            decoding="async"
          />
        </button>

        {hasMany && (
          <>
            <button
              type="button"
              className="pdg-arrow pdg-arrow-prev"
              aria-label="Imagem anterior"
              onClick={prev}
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="pdg-arrow pdg-arrow-next"
              aria-label="Próxima imagem"
              onClick={next}
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>

            <span className="pdg-counter" aria-live="polite">
              {position + 1}/{total}
            </span>
          </>
        )}
      </div>

      {hasMany && (
        <div className="pdg-thumbs" ref={thumbsRef}>
          {images.map((image, i) => (
            <button
              key={image.src}
              type="button"
              data-index={i}
              className={`pdg-thumb ${i === position ? "ativa" : ""}`}
              aria-label={`Ver imagem ${i + 1} de ${total}`}
              aria-current={i === position ? "true" : undefined}
              onClick={() => goTo(i)}
            >
              <img
                src={image.thumb || image.src}
                alt=""
                loading="lazy"
                decoding="async"
                width="80"
                height="80"
                onError={(event) => handleThumbError(event, image.src)}
              />
            </button>
          ))}
        </div>
      )}

      {/* Portal: ancestrais com transform não podem prender o position: fixed */}
      {lightboxOpen &&
        createPortal(
          <div
            className="pdg-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={`Imagem ampliada de ${productName}`}
            onClick={closeLightbox}
          >
            <button
              ref={closeButtonRef}
              type="button"
              className="pdg-lightbox-close"
              aria-label="Fechar imagem ampliada"
              onClick={(event) => {
                event.stopPropagation();
                closeLightbox();
              }}
            >
              <X size={22} aria-hidden="true" />
            </button>

            <div
              className="pdg-lightbox-content"
              onClick={(event) => event.stopPropagation()}
              {...swipe}
            >
              <img
                key={current.src}
                className={`pdg-lightbox-image ${zoom ? "zoom" : ""}`}
                src={current.src}
                alt={current.alt}
                onClick={toggleZoom}
                style={
                  zoom
                    ? {
                        transform: `scale(${ZOOM_SCALE})`,
                        transformOrigin: `${zoom.x}% ${zoom.y}%`,
                      }
                    : undefined
                }
              />
            </div>

            {hasMany && (
              <>
                <button
                  type="button"
                  className="pdg-arrow pdg-lightbox-arrow pdg-arrow-prev"
                  aria-label="Imagem anterior"
                  onClick={(event) => {
                    event.stopPropagation();
                    prev();
                  }}
                >
                  <ChevronLeft size={24} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="pdg-arrow pdg-lightbox-arrow pdg-arrow-next"
                  aria-label="Próxima imagem"
                  onClick={(event) => {
                    event.stopPropagation();
                    next();
                  }}
                >
                  <ChevronRight size={24} aria-hidden="true" />
                </button>

                <span className="pdg-lightbox-counter">
                  {position + 1}/{total}
                </span>
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
