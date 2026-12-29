import { useEffect, useRef } from "react";

import SoccerBall from "./SoccerBall";

import "./StadiumScene.css";

const REFLETORES = ["esq", "dir"];

/**
 * Fundo cinematográfico (estádio à noite), decorativo e só com CSS/SVG.
 * Identidade da página de manutenção, com classes próprias: alterar aqui não
 * muda aquela página. O pai precisa ter position: relative.
 *
 * Com mouse, as camadas acompanham o ponteiro de leve (profundidade). Sem
 * mouse ou com movimento reduzido, a cena fica parada.
 */
export default function StadiumScene() {
  const cenaRef = useRef(null);

  useEffect(() => {
    const permitido = window.matchMedia?.(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
    )?.matches;

    if (!permitido) return undefined;

    let quadro = 0;

    // Uma atualização por quadro, direto no CSS (sem renderizar o React)
    const onMove = (event) => {
      if (quadro) return;

      quadro = requestAnimationFrame(() => {
        quadro = 0;
        const x = event.clientX / window.innerWidth - 0.5;
        const y = event.clientY / window.innerHeight - 0.5;

        cenaRef.current?.style.setProperty("--cena-x", x.toFixed(3));
        cenaRef.current?.style.setProperty("--cena-y", y.toFixed(3));
      });
    };

    window.addEventListener("pointermove", onMove, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(quadro);
    };
  }, []);

  return (
    <div ref={cenaRef} className="cena" aria-hidden="true">
      <div className="cena-arquibancada" />

      <div className="cena-gramado">
        <div className="cena-campo" />
      </div>

      {REFLETORES.map((lado) => (
        <div key={lado} className={`cena-refletor cena-refletor--${lado}`}>
          <div className="cena-feixe" />
          <div className="cena-luzes">
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} />
            ))}
          </div>
        </div>
      ))}

      <div className="cena-particulas">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} />
        ))}
      </div>

      <div className="cena-bola">
        <div className="cena-bola-quique">
          <SoccerBall className="cena-bola-giro" />
        </div>
        <span className="cena-bola-sombra" />
      </div>

      <div className="cena-vinheta" />
    </div>
  );
}
