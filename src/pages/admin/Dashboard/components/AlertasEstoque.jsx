import { useState } from "react";
import { Link } from "react-router-dom";

import {
  LIMITE_ESTOQUE_BAIXO,
  formatarNumero,
} from "../../../../utils/dashboard";
import { rotuloTamanho } from "../../../../utils/sizeRules";

const MAX_LINHAS = 6;

const GRUPOS = [
  {
    chave: "esgotados",
    rotulo: "Esgotados",
    detalhe: "zerados, sem venda",
    vazio: "Nenhum tamanho esgotado.",
  },
  {
    chave: "baixos",
    rotulo: "Estoque baixo",
    detalhe: `1 a ${LIMITE_ESTOQUE_BAIXO} unidades`,
    vazio: "Nenhum tamanho com estoque baixo.",
  },
  {
    chave: "encomenda",
    rotulo: "Sob encomenda",
    detalhe: "zerados, ainda à venda",
    vazio: "Nenhum tamanho zerado aceita encomenda.",
  },
];

/** Tamanhos que pedem atenção: três contagens que escolhem a lista. */
export default function AlertasEstoque({ resumo }) {
  const [escolhido, setEscolhido] = useState(null);

  // Sem escolha, abre no primeiro grupo que tem algo a mostrar
  const grupo =
    GRUPOS.find((item) => item.chave === escolhido) ??
    GRUPOS.find((item) => resumo[item.chave].length) ??
    GRUPOS[0];
  const linhas = resumo[grupo.chave];
  const restantes = linhas.length - MAX_LINHAS;

  return (
    <>
      <div
        className="painel-estoque__grupos"
        role="group"
        aria-label="Situação"
      >
        {GRUPOS.map(({ chave, rotulo, detalhe }) => (
          <button
            key={chave}
            type="button"
            className={`painel-estoque__grupo--${chave}`}
            aria-pressed={chave === grupo.chave}
            onClick={() => setEscolhido(chave)}
          >
            <strong>{formatarNumero(resumo[chave].length)}</strong>
            <span>{rotulo}</span>
            <small>{detalhe}</small>
          </button>
        ))}
      </div>

      {linhas.length ? (
        <ul className="painel-estoque__lista">
          {linhas.slice(0, MAX_LINHAS).map((item) => (
            <li key={item.variantSizeId}>
              <p>
                {item.produto?.nome}
                <small>{item.variante?.nome}</small>
              </p>
              <span>Tam. {rotuloTamanho(item.tamanho)}</span>
              <strong>{formatarNumero(item.disponivel)} un.</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="painel-vazio">{grupo.vazio}</p>
      )}

      <Link className="painel-link" to="/admin/stock">
        {restantes > 0
          ? `Ver mais ${formatarNumero(restantes)} no estoque`
          : "Abrir o estoque"}
      </Link>
    </>
  );
}
