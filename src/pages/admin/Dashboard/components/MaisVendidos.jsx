import { useState } from "react";

import { formatarNumero } from "../../../../utils/dashboard";
import { resolveImageUrl } from "../../../../utils/imageUrl";

/** Produtos por unidades vendidas; a barra compara com o primeiro. */
export default function MaisVendidos({ itens }) {
  return (
    <ol className="painel-ranking">
      {itens.map((item, indice) => (
        <li key={item.nome}>
          <Miniatura src={item.imagem} />

          <div>
            <p>
              <span>{item.nome}</span>
              <strong>{formatarNumero(item.unidades)} un.</strong>
            </p>

            <i
              aria-hidden="true"
              style={{
                width: `${(item.unidades / itens[0].unidades) * 100}%`,
                animationDelay: `${indice * 60}ms`,
              }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Miniatura({ src }) {
  const [falhou, setFalhou] = useState(false);
  const url = resolveImageUrl(src, null);

  if (!url || falhou) {
    return <span className="painel-ranking__foto" aria-hidden="true" />;
  }

  return (
    <img
      className="painel-ranking__foto"
      src={url}
      alt=""
      width="44"
      height="44"
      loading="lazy"
      onError={() => setFalhou(true)}
    />
  );
}
