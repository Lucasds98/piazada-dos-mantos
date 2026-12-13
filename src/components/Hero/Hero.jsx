import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Pause,
  Play,
} from "lucide-react";

import useLaunches from "../../hooks/useLaunches";
import useNavigation from "../../hooks/useNavigation";

import "./Hero.css";

const AUTOPLAY_MS = 6000;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function prefersReducedMotion() {
  return !!window.matchMedia?.(REDUCED_MOTION_QUERY)?.matches;
}

const COPY = {
  launches: {
    badge: "Lançamentos",
    label: "Lançamentos",
    description: "Acabou de chegar ao catálogo da Piazada dos Mantos.",
  },
  catalog: {
    badge: "Camisas do catálogo",
    label: "Camisas do catálogo",
    description: "Novos lançamentos em breve. Confira as camisas disponíveis.",
  },
};

export default function Hero() {
  const { items, mode, loading, error, reload } = useLaunches();
  const { getTeamPath } = useNavigation();

  const [current, setCurrent] = useState(0);

  // Pausa manual (botão) e pausa temporária (mouse ou foco dentro da vitrine)
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [hovering, setHovering] = useState(false);

  const total = items.length;

  const goTo = useCallback(
    (index) => setCurrent(((index % total) + total) % total),
    [total]
  );

  const next = useCallback(() => goTo(current + 1), [goTo, current]);
  const prev = useCallback(() => goTo(current - 1), [goTo, current]);

  // Lista recarregada: volta ao início se o índice deixou de existir
  useEffect(() => {
    if (current >= total) setCurrent(0);
  }, [current, total]);

  const autoplay = total > 1 && !paused && !hovering;

  useEffect(() => {
    if (!autoplay) return undefined;

    const timer = setTimeout(next, AUTOPLAY_MS);

    return () => clearTimeout(timer);
  }, [autoplay, next]);

  function handleKeyDown(event) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      next();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      prev();
    }
  }

  function handleBlur(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) setHovering(false);
  }

  if (loading) {
    return (
      <section className="pdm-hero pdm-hero-loading" aria-busy="true">
        <div className="pdm-hero-container">
          <div className="pdm-hero-left">
            <span className="pdm-hero-skeleton pdm-hero-skeleton-badge" />
            <span className="pdm-hero-skeleton pdm-hero-skeleton-title" />
            <span className="pdm-hero-skeleton pdm-hero-skeleton-text" />
          </div>

          <div className="pdm-hero-right">
            <span className="pdm-hero-skeleton pdm-hero-skeleton-shirt" />
          </div>
        </div>

        <span className="pdm-hero-sr-only" role="status">
          Carregando vitrine...
        </span>
      </section>
    );
  }

  if (error || !total) {
    return (
      <section className="pdm-hero pdm-hero-empty">
        <div className="pdm-hero-empty-content">
          <span className="pdm-hero-badge">Piazada dos Mantos</span>

          <h1 className="pdm-hero-title">
            {error
              ? "Não foi possível carregar a vitrine."
              : "Novas camisas chegando em breve."}
          </h1>

          <p className="pdm-hero-description">
            {error
              ? "Verifique sua conexão e tente novamente."
              : "Ainda não há camisas disponíveis na vitrine. Volte em breve para conferir os lançamentos."}
          </p>

          {error && (
            <div className="pdm-hero-buttons">
              <button
                type="button"
                className="pdm-hero-primary"
                onClick={reload}
              >
                Tentar novamente
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  const copy = COPY[mode];

  const index = Math.min(current, total - 1);
  const slide = items[index];
  const previous = total > 2 ? items[(index - 1 + total) % total] : null;
  const upcoming = total > 1 ? items[(index + 1) % total] : null;

  const teamPath = slide.teamId ? getTeamPath(slide.teamId) : null;

  const meta = [slide.teamNome, slide.temporada, slide.categoria].filter(
    Boolean
  );

  return (
    <section
      className="pdm-hero"
      aria-roledescription="carrossel"
      aria-label={copy.label}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    >
      <div className="pdm-hero-overlay" />

      <div className="pdm-hero-container">
        <div
          key={`text-${slide.id}`}
          className="pdm-hero-left pdm-hero-enter"
          aria-live={autoplay ? "off" : "polite"}
        >
          <span className="pdm-hero-badge">{copy.badge}</span>

          <h1 className="pdm-hero-title">{slide.nome}</h1>

          {meta.length > 0 && (
            <p className="pdm-hero-meta">{meta.join(" · ")}</p>
          )}

          <p className="pdm-hero-description">{copy.description}</p>

          <div className="pdm-hero-buttons">
            <Link to={`/produto/${slide.id}`} className="pdm-hero-primary">
              Explorar Camisas
            </Link>

            {teamPath && (
              <Link to={teamPath} className="pdm-hero-secondary">
                Ver Coleção
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>

        <div className="pdm-hero-right">
          <div className="pdm-hero-stage">
            <div className="pdm-hero-glow" aria-hidden="true" />

            {previous && (
              <button
                type="button"
                className="pdm-hero-side pdm-hero-side-left"
                onClick={prev}
                tabIndex={-1}
                aria-hidden="true"
              >
                <img src={previous.imagem} alt="" decoding="async" />
              </button>
            )}

            {upcoming && (
              <button
                type="button"
                className="pdm-hero-side pdm-hero-side-right"
                onClick={next}
                tabIndex={-1}
                aria-hidden="true"
              >
                <img src={upcoming.imagem} alt="" decoding="async" />
              </button>
            )}

            <Link
              key={`shirt-${slide.id}`}
              to={`/produto/${slide.id}`}
              className="pdm-hero-main pdm-hero-enter-shirt"
              aria-label={`Ver ${slide.nome}`}
            >
              <img
                src={slide.imagem}
                alt={slide.nome}
                width={600}
                height={600}
                decoding="async"
                fetchPriority="high"
              />
            </Link>
          </div>
        </div>
      </div>

      {total > 1 && (
        <div className="pdm-hero-bottom">
          <button
            type="button"
            className="pdm-hero-arrow"
            onClick={prev}
            aria-label="Camisa anterior"
          >
            <ChevronLeft size={22} />
          </button>

          <div className="pdm-hero-thumbs" role="group" aria-label="Camisas">
            {items.map((item, itemIndex) => (
              <button
                key={item.id}
                type="button"
                className={`pdm-hero-thumb ${
                  itemIndex === index ? "active" : ""
                }`}
                onClick={() => goTo(itemIndex)}
                aria-label={`${itemIndex + 1} de ${total}: ${item.nome}`}
                aria-current={itemIndex === index ? "true" : undefined}
              >
                <img src={item.imagem} alt="" loading="lazy" />
              </button>
            ))}
          </div>

          <button
            type="button"
            className="pdm-hero-arrow"
            onClick={next}
            aria-label="Próxima camisa"
          >
            <ChevronRight size={22} />
          </button>

          <button
            type="button"
            className="pdm-hero-arrow pdm-hero-toggle"
            onClick={() => setPaused((value) => !value)}
            aria-label={paused ? "Retomar rotação" : "Pausar rotação"}
            aria-pressed={paused}
          >
            {paused ? <Play size={18} /> : <Pause size={18} />}
          </button>

          {autoplay && (
            <span
              key={`progress-${slide.id}`}
              className="pdm-hero-progress"
              style={{ animationDuration: `${AUTOPLAY_MS}ms` }}
              aria-hidden="true"
            />
          )}
        </div>
      )}
    </section>
  );
}
