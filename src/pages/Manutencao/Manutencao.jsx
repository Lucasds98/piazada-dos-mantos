import { useEffect } from "react";

import "./Manutencao.css";

const TITULO_DOCUMENTO = "Piazada dos Mantos — Em breve";

/** Bola de futebol (decorativa). Mesmo desenho de public/404.html. */
function Bola() {
  return (
    <svg viewBox="0 0 100 100" focusable="false" aria-hidden="true">
      <defs>
        <radialGradient id="manut-bola-luz" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.65" stopColor="#e5e7eb" />
          <stop offset="1" stopColor="#9aa3b2" />
        </radialGradient>
        <clipPath id="manut-bola-corte">
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="46" fill="url(#manut-bola-luz)" />
      <g clipPath="url(#manut-bola-corte)">
        <g fill="#111827">
          <polygon points="50,35 64.3,45.4 58.8,62.1 41.2,62.1 35.7,45.4" />
          <polygon points="50,19 37.6,10 42.4,-4.5 57.6,-4.5 62.4,10" />
          <polygon points="79.5,40.4 84.2,25.9 99.5,25.9 104.2,40.4 91.8,49.4" />
          <polygon points="68.2,75.1 83.5,75.1 88.2,89.6 75.9,98.6 63.5,89.6" />
          <polygon points="31.8,75.1 36.5,89.6 24.1,98.6 11.8,89.6 16.5,75.1" />
          <polygon points="20.5,40.4 8.2,49.4 -4.2,40.4 0.5,25.9 15.8,25.9" />
        </g>
        <path
          d="M50 35L50 19M64.3 45.4L79.5 40.4M58.8 62.1L68.2 75.1M41.2 62.1L31.8 75.1M35.7 45.4L20.5 40.4M62.4 10L84.2 25.9M91.8 49.4L83.5 75.1M63.5 89.6L36.5 89.6M16.5 75.1L8.2 49.4M15.8 25.9L37.6 10"
          fill="none"
          stroke="#111827"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
      <circle
        cx="50"
        cy="50"
        r="46"
        fill="none"
        stroke="#0b0f19"
        strokeWidth="2.5"
      />
    </svg>
  );
}

/**
 * Página temporária exibida no lugar da loja durante a implantação.
 * Não faz chamadas à API e não tem links para a loja ou para o painel.
 */
export default function Manutencao() {
  useEffect(() => {
    const tituloAnterior = document.title;
    document.title = TITULO_DOCUMENTO;

    // Não indexar a página temporária
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.appendChild(robots);

    return () => {
      document.title = tituloAnterior;
      robots.remove();
    };
  }, []);

  return (
    <main className="manut" data-testid="manutencao">
      <div className="manut-refletor manut-refletor--esq" aria-hidden="true">
        <div className="manut-feixe" />
        <div className="manut-luzes">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
      </div>

      <div className="manut-refletor manut-refletor--dir" aria-hidden="true">
        <div className="manut-feixe" />
        <div className="manut-luzes">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
      </div>

      <div className="manut-gramado" aria-hidden="true">
        <div className="manut-campo" />
      </div>

      <div className="manut-particulas" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} />
        ))}
      </div>

      <div className="manut-conteudo">
        <div className="manut-marca">
          <img
            className="manut-logo"
            src={`${process.env.PUBLIC_URL}/images/logo.png`}
            alt="Piazada dos Mantos"
            width="104"
            height="104"
          />
          <p className="manut-nome">Piazada dos Mantos</p>
        </div>

        <p className="manut-selo">Em breve</p>

        <p className="manut-sr">Erro 404: página indisponível no momento.</p>
        <div className="manut-codigo" aria-hidden="true">
          <span>4</span>
          <span className="manut-bola">
            <span className="manut-bola-quique">
              <Bola />
            </span>
            <span className="manut-bola-sombra" />
          </span>
          <span>4</span>
        </div>

        <h1 className="manut-titulo">
          Estamos preparando um{" "}
          <span className="manut-destaque">novo manto</span> para você!
        </h1>

        <p className="manut-mensagem">
          Nossa loja está passando por uma reformulação. Em breve estaremos de
          volta!
        </p>

        <div className="manut-faixas" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>

      <p className="manut-rodape">Piazada dos Mantos · Camisas de futebol</p>
    </main>
  );
}
