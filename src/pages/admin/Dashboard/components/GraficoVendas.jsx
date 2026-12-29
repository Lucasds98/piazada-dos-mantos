import { useState } from "react";

import { formatMoney } from "../../../../utils/cartItem";
import {
  formatarEixo,
  formatarNumero,
  topoDoEixo,
} from "../../../../utils/dashboard";

const DIVISOES = [4, 3, 2, 1, 0];
const MAX_ROTULOS = 6;

const contarVendas = (total) =>
  `${formatarNumero(total)} ${total === 1 ? "venda" : "vendas"}`;

/**
 * Faturamento por faixa de tempo, em colunas que sobem do gramado. Mouse,
 * toque ou setas do teclado mostram cada faixa; a tabela traz todos os valores.
 */
export default function GraficoVendas({ pontos, unidade }) {
  const [ativo, setAtivo] = useState(null);

  const topo = topoDoEixo(Math.max(...pontos.map((item) => item.faturamento)));
  const saltoRotulo = Math.ceil(pontos.length / MAX_ROTULOS);
  const ponto = pontos[ativo];
  const centro = (indice) => ((indice + 0.5) / pontos.length) * 100;

  function navegar(event) {
    const ultimo = pontos.length - 1;
    const destino = {
      ArrowRight: Math.min(ultimo, (ativo ?? -1) + 1),
      ArrowLeft: Math.max(0, (ativo ?? pontos.length) - 1),
      Home: 0,
      End: ultimo,
      Escape: null,
    }[event.key];

    if (destino === undefined) return;

    event.preventDefault();
    setAtivo(destino);
  }

  return (
    <>
      <div className="painel-grafico">
        <div className="painel-grafico__eixo" aria-hidden="true">
          {DIVISOES.map((divisao) => (
            <span key={divisao}>{formatarEixo((topo / 4) * divisao)}</span>
          ))}
        </div>

        {/* role="application": as setas chegam aqui com leitor de tela ligado */}
        <div
          className="painel-grafico__area"
          role="application"
          tabIndex={0}
          aria-label={`Gráfico de faturamento por ${unidade}. Use as setas para percorrer os valores.`}
          onKeyDown={navegar}
          onBlur={() => setAtivo(null)}
          onPointerLeave={() => setAtivo(null)}
        >
          {pontos.map((item, indice) => (
            <div
              key={item.chave}
              className={`painel-coluna ${
                indice === ativo ? "painel-coluna--ativa" : ""
              }`}
              onPointerEnter={() => setAtivo(indice)}
              onPointerDown={() => setAtivo(indice)}
            >
              {item.faturamento > 0 && (
                <i
                  style={{
                    height: `${(item.faturamento / topo) * 100}%`,
                    animationDelay: `${(indice / pontos.length) * 320}ms`,
                  }}
                />
              )}
            </div>
          ))}

          {ponto && (
            <div
              className="painel-dica"
              style={{
                left: `${centro(ativo)}%`,
                transform: `translateX(-${centro(ativo)}%)`,
              }}
            >
              <strong>{formatMoney(ponto.faturamento)}</strong>
              <span>{contarVendas(ponto.vendas)}</span>
              <span>{ponto.titulo}</span>
            </div>
          )}

          <span className="painel-sr" aria-live="polite">
            {ponto &&
              `${ponto.titulo}: ${formatMoney(ponto.faturamento)}, ${contarVendas(ponto.vendas)}`}
          </span>
        </div>

        <div className="painel-grafico__rotulos" aria-hidden="true">
          {pontos.map(
            (item, indice) =>
              indice % saltoRotulo === 0 && (
                <span key={item.chave} style={{ left: `${centro(indice)}%` }}>
                  {item.rotulo}
                </span>
              )
          )}
        </div>
      </div>

      <details className="painel-tabela">
        <summary>Ver os valores em tabela</summary>

        <div>
          <table>
            <thead>
              <tr>
                <th scope="col">Período</th>
                <th scope="col">Vendas</th>
                <th scope="col">Faturamento</th>
              </tr>
            </thead>
            <tbody>
              {pontos.map((item) => (
                <tr key={item.chave}>
                  <th scope="row">{item.titulo}</th>
                  <td>{formatarNumero(item.vendas)}</td>
                  <td>{formatMoney(item.faturamento)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
