import { Link } from "react-router-dom";

import useAdminSettings from "../../../hooks/useAdminSettings";
import { formatMoney } from "../../../utils/cartItem";
import { Skeleton, SkeletonRegion } from "../../../components/Ui";

const CAMPO = "tamanhoEspecialPreco";

/**
 * Valor atual do adicional de tamanho especial (TAMANHO_ESPECIAL_PRECO),
 * lido pela mesma API e pelo mesmo hook da tela de Configurações.
 * Somente leitura: o valor é alterado em Configurações.
 */
export default function SpecialSizePrice() {
  const { settings, loading, error, reload } = useAdminSettings();

  const linkConfiguracoes = (
    <Link to="/admin/settings" className="sizes-adicional__link">
      Configurações
    </Link>
  );

  if (loading) {
    return (
      <SkeletonRegion
        label="Consultando o adicional de tamanho especial..."
        className="sizes-adicional sizes-adicional--carregando"
      >
        <Skeleton width="60%" height={14} />
      </SkeletonRegion>
    );
  }

  if (error) {
    return (
      <div className="sizes-adicional sizes-adicional--erro" role="alert">
        <span>Não foi possível consultar o adicional de tamanho especial.</span>

        <button type="button" className="sizes-toggle" onClick={reload}>
          Tentar novamente
        </button>
      </div>
    );
  }

  const valor = settings?.valores?.[CAMPO];
  const ausente = settings?.ausentes?.includes(CAMPO);
  const invalido = settings?.invalidas?.includes(CAMPO);

  if (ausente || invalido || typeof valor !== "number") {
    return (
      <div className="sizes-adicional sizes-adicional--pendente" role="alert">
        <span>
          <strong>
            {invalido
              ? "Adicional de tamanho especial com valor inválido."
              : "Adicional de tamanho especial não configurado."}
          </strong>{" "}
          Sem ele, a loja não consegue calcular o preço de nenhum produto,
          inclusive nos tamanhos normais. Defina o valor em {linkConfiguracoes}.
        </span>
      </div>
    );
  }

  return (
    <div className="sizes-adicional">
      <span>
        Adicional atual por peça em tamanho especial:{" "}
        <strong data-testid="sizes-adicional-valor">
          {formatMoney(valor)}
        </strong>
        {valor === 0 && " (sem adicional)"}. Alterar em {linkConfiguracoes}.
      </span>
    </div>
  );
}
