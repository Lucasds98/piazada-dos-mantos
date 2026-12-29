import { useEffect, useRef, useState } from "react";

const DURACAO_MS = 700;

function semMovimento() {
  return (
    typeof window.matchMedia !== "function" ||
    window.matchMedia("(prefers-reduced-motion: reduce)")?.matches !== false
  );
}

/**
 * Número que corre do valor anterior até o novo, como num placar. Com
 * movimento reduzido, mostra o valor final direto.
 */
export default function useCountUp(valor) {
  const [exibido, setExibido] = useState(() => (semMovimento() ? valor : 0));
  const exibidoRef = useRef(exibido);

  useEffect(() => {
    const mostrar = (novo) => {
      exibidoRef.current = novo;
      setExibido(novo);
    };

    if (semMovimento()) {
      mostrar(valor);
      return undefined;
    }

    const de = exibidoRef.current;
    let inicio = null;
    let quadro = requestAnimationFrame(function passo(agora) {
      inicio = inicio ?? agora;

      const fracao = Math.min(1, (agora - inicio) / DURACAO_MS);

      if (fracao === 1) {
        mostrar(valor);
        return;
      }

      mostrar(de + (valor - de) * (1 - (1 - fracao) ** 3));
      quadro = requestAnimationFrame(passo);
    });

    return () => cancelAnimationFrame(quadro);
  }, [valor]);

  return exibido;
}
