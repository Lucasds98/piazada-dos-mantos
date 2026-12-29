import { FiArrowDownRight, FiArrowUpRight, FiMinus } from "react-icons/fi";

import useCountUp from "../../../../hooks/useCountUp";
import { variacao } from "../../../../utils/dashboard";

/** Cartão de um número. `valor` null = não há dado para mostrar. */
export default function Indicador({
  titulo,
  valor,
  formatar,
  anterior,
  comparacao,
  destaque = false,
  children,
}) {
  return (
    <section
      className={`painel-cartao painel-indicador ${
        destaque ? "painel-indicador--destaque" : ""
      }`}
    >
      <h2>{titulo}</h2>

      {valor === null ? (
        <p className="painel-indicador__valor painel-indicador__valor--vazio">
          Sem vendas
        </p>
      ) : (
        <Numero valor={valor} formatar={formatar} />
      )}

      {comparacao && (
        <Comparacao valor={valor} anterior={anterior} texto={comparacao} />
      )}

      {children}
    </section>
  );
}

function Numero({ valor, formatar }) {
  const exibido = useCountUp(valor);

  return (
    <p className="painel-indicador__valor">
      {/* Leitores de tela recebem só o valor final, sem a contagem */}
      <span className="painel-sr">{formatar(valor)}</span>
      <span aria-hidden="true">{formatar(exibido)}</span>
    </p>
  );
}

function Comparacao({ valor, anterior, texto }) {
  const percentual = variacao(valor, anterior);

  if (percentual === null) {
    return (
      <p className="painel-comparacao">
        Sem comparação: o período anterior está zerado
      </p>
    );
  }

  const arredondado = Math.round(percentual);
  const tipo = arredondado > 0 ? "subiu" : arredondado < 0 ? "caiu" : "estavel";
  const Icone = {
    subiu: FiArrowUpRight,
    caiu: FiArrowDownRight,
    estavel: FiMinus,
  }[tipo];

  return (
    <p className={`painel-comparacao painel-comparacao--${tipo}`}>
      <Icone aria-hidden="true" />
      <strong>
        {arredondado > 0 ? "+" : ""}
        {arredondado.toLocaleString("pt-BR")}%
      </strong>{" "}
      sobre {texto}
    </p>
  );
}
