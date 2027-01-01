import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiInfo, FiSave } from "react-icons/fi";
import toast from "react-hot-toast";

import {
  Badge,
  Button,
  Checkbox,
  Skeleton,
  SkeletonRegion,
} from "../../../../../components/Ui";

import getApiErrorMessage from "../../../../../utils/getApiErrorMessage";
import {
  PRONTA_ENTREGA,
  SOB_ENCOMENDA,
  availableStock,
  getSizeSaleState,
} from "../../../../../utils/saleMode";

import {
  GRADE_ADULTO,
  GRADE_INFANTIL,
  gradeDoTamanho,
} from "../../../../../utils/sizeRules";

import "./VariantSizes.css";

/*
 * Informações separadas, como no backend:
 * - ProductVariantSize: tamanho que a versão oferece (marcado ou não);
 * - Stock: unidades físicas de cada tamanho oferecido;
 * - aceitaEncomenda: o fornecedor aceita encomenda do tamanho.
 * O modo de venda é calculado: com estoque → pronta entrega; sem estoque e
 * aceitando encomenda → sob encomenda (prazo da versão); senão → esgotado.
 */

async function runAction(action, successMessage, fallback) {
  try {
    await action();

    toast.success(successMessage);

    return true;
  } catch (error) {
    console.error(error, error?.response?.data);

    toast.error(getApiErrorMessage(error, fallback));

    return false;
  }
}

function SaleStateBadge({ variantSize }) {
  const estado = getSizeSaleState(variantSize);

  if (estado === PRONTA_ENTREGA) {
    return (
      <Badge color="success" size="sm">
        Pronta entrega ({availableStock(variantSize)})
      </Badge>
    );
  }

  if (estado === SOB_ENCOMENDA) {
    return (
      <Badge color="secondary" size="sm">
        Sob encomenda
      </Badge>
    );
  }

  return (
    <Badge color="warning" size="sm">
      Esgotado
    </Badge>
  );
}

function StockRow({ variantSize, temPrazo, variantId, api }) {
  const nome = variantSize.size?.nome ?? "";

  const initialSku = variantSize.sku ?? "";
  const initialQuantity = String(variantSize.estoque?.quantidade ?? 0);
  const initialAceita = !!variantSize.aceitaEncomenda;

  const [sku, setSku] = useState(initialSku);
  const [quantidade, setQuantidade] = useState(initialQuantity);
  const [aceitaEncomenda, setAceitaEncomenda] = useState(initialAceita);
  const [busy, setBusy] = useState(false);

  // Recarregou da API: sincroniza os campos da linha
  useEffect(() => {
    setSku(initialSku);
    setQuantidade(initialQuantity);
    setAceitaEncomenda(initialAceita);
  }, [initialSku, initialQuantity, initialAceita]);

  const quantityNumber = Number(quantidade);
  const quantityValid =
    quantidade !== "" &&
    Number.isInteger(quantityNumber) &&
    quantityNumber >= 0;

  const skuChanged = sku.trim() !== initialSku && sku.trim() !== "";
  const quantityChanged = String(quantityNumber) !== initialQuantity;
  const aceitaChanged = aceitaEncomenda !== initialAceita;

  async function handleSave() {
    if (!quantityValid) {
      toast.error("Informe um estoque inteiro a partir de 0.");
      return;
    }

    const payload = {};

    if (skuChanged) payload.sku = sku.trim();
    if (quantityChanged) payload.quantidade = quantityNumber;
    if (aceitaChanged) payload.aceitaEncomenda = aceitaEncomenda;

    setBusy(true);
    await runAction(
      () => api.updateSize(variantId, variantSize.id, payload),
      `Tamanho ${nome} atualizado.`,
      `Não foi possível atualizar o tamanho ${nome}.`
    );
    setBusy(false);
  }

  return (
    <tr>
      <td className="variant-sizes-name">
        <strong>{nome}</strong>
        {variantSize.size?.ativo === false && <small> (inativo)</small>}
      </td>

      <td>
        <input
          className="variant-sizes-input"
          value={sku}
          placeholder="SKU (opcional)"
          aria-label={`SKU do tamanho ${nome}`}
          onChange={(event) => setSku(event.target.value)}
        />
      </td>

      <td>
        <input
          className="variant-sizes-input variant-sizes-qty"
          type="number"
          min={0}
          value={quantidade}
          aria-label={`Estoque físico do tamanho ${nome}`}
          onChange={(event) => setQuantidade(event.target.value)}
        />
      </td>

      <td className="variant-sizes-reserved">
        {variantSize.estoque?.reservado ?? 0}
      </td>

      <td>
        {/* Sem prazo na versão não dá para aceitar encomenda (o backend
            também recusa); desmarcar é sempre permitido */}
        <Checkbox
          className="variant-sizes-aceita"
          label="Aceita encomenda"
          checked={aceitaEncomenda}
          disabled={!temPrazo && !aceitaEncomenda}
          title={
            !temPrazo && !aceitaEncomenda
              ? "Salve o prazo da encomenda na versão para aceitar encomenda."
              : undefined
          }
          aria-label={`Tamanho ${nome} aceita encomenda`}
          onChange={(event) => setAceitaEncomenda(event.target.checked)}
        />
      </td>

      <td>
        <SaleStateBadge variantSize={variantSize} />
      </td>

      <td className="variant-sizes-actions">
        <Button
          size="sm"
          startIcon={<FiSave />}
          loading={busy}
          disabled={!skuChanged && !quantityChanged && !aceitaChanged}
          onClick={handleSave}
        >
          Salvar
        </Button>
      </td>
    </tr>
  );
}

export default function VariantSizes({
  variant,
  sizes,
  // Estado do catálogo de tamanhos ({ loading, error, reload }): separa
  // "carregando", "falhou" e "não há tamanhos cadastrados"
  sizesStatus = {},
  // Grade do tipo do produto; pendente = tipo alterado e ainda não salvo
  gradeTamanhos = { grade: GRADE_ADULTO, pendente: false },
  api,
}) {
  const { grade, pendente } = gradeTamanhos;
  const nomeGrade = grade === GRADE_INFANTIL ? "infantil" : "adulto";

  // Tamanhos da outra grade (o tipo do produto mudou): guardados com SKU e
  // pedidos, mas fora da loja
  const todosVinculados = variant.sizes ?? [];
  const linkedSizes = todosVinculados.filter(
    (item) => gradeDoTamanho(item.size) === grade
  );
  const guardados = todosVinculados.length - linkedSizes.length;

  const temPrazo = variant.prazoDias > 0;

  const [busySizeId, setBusySizeId] = useState(null);

  // Catálogo ativo (na ordem cadastrada) + tamanhos já oferecidos que tenham
  // sido desativados no catálogo, para não esconder o que já está vinculado
  const catalog = [
    ...sizes,
    ...linkedSizes
      .map((item) => item.size)
      .filter((size) => size && !sizes.some((item) => item.id === size.id)),
  ];

  const linkedOf = (size) =>
    linkedSizes.find((item) => item.sizeId === size.id);

  // Tamanhos oferecidos na ordem do catálogo
  const offered = catalog.map(linkedOf).filter(Boolean);

  // Marcar cria o ProductVariantSize (estoque nasce em 0); desmarcar remove.
  // O backend recusa remover tamanho com estoque ou reserva.
  async function handleToggle(size) {
    const linked = linkedOf(size);

    setBusySizeId(size.id);

    if (linked) {
      await runAction(
        () => api.removeSize(variant.id, linked.id),
        `Tamanho ${size.nome} deixou de ser oferecido nesta versão.`,
        `Não foi possível remover o tamanho ${size.nome}.`
      );
    } else {
      await runAction(
        () => api.addSize(variant.id, { sizeId: size.id }),
        `Tamanho ${size.nome} agora é oferecido nesta versão.`,
        `Não foi possível adicionar o tamanho ${size.nome}.`
      );
    }

    setBusySizeId(null);
  }

  return (
    <div className="variant-sizes">
      <div className="variant-section-title">
        <h4>Tamanhos oferecidos nesta versão</h4>
        <p>
          Marque somente os tamanhos que esta versão oferece. Tamanhos
          desmarcados não aparecem na loja. Estoque 0 não remove o tamanho.
        </p>
      </div>

      {pendente ? (
        <p className="variant-sizes-rule sem-prazo" role="status">
          <FiInfo />
          <span>
            O tipo do produto mudou: salve as alterações do produto para usar a
            grade {nomeGrade}.
          </span>
        </p>
      ) : (
        guardados > 0 && (
          <p className="variant-sizes-rule">
            <FiInfo />
            <span>
              {guardados === 1
                ? "1 tamanho da outra grade está guardado"
                : `${guardados} tamanhos da outra grade estão guardados`}{" "}
              (SKU e histórico) e não aparece na loja, porque o tipo do produto
              usa a grade {nomeGrade}.
            </span>
          </p>
        )
      )}

      {sizesStatus.loading && !catalog.length ? (
        <SkeletonRegion
          label="Carregando tamanhos..."
          className="variant-sizes-options"
        >
          {[1, 2, 3, 4, 5].map((item) => (
            <Skeleton key={item} width={64} height={38} radius={10} />
          ))}
        </SkeletonRegion>
      ) : sizesStatus.error && !catalog.length ? (
        <div className="variant-sizes-erro" role="alert">
          <p className="variant-sizes-empty">
            Não foi possível carregar os tamanhos.
          </p>

          <Button
            type="button"
            size="sm"
            variant="outlined"
            onClick={sizesStatus.reload}
          >
            Tentar novamente
          </Button>
        </div>
      ) : !catalog.length ? (
        <div>
          <p className="variant-sizes-empty">Nenhum tamanho cadastrado.</p>
          <p className="variant-sizes-empty">
            Monte a grade {nomeGrade} em{" "}
            <Link to="/admin/settings#grades-de-tamanhos">Configurações</Link>.
          </p>
        </div>
      ) : (
        <div
          className="variant-sizes-options"
          role="group"
          aria-label="Tamanhos oferecidos nesta versão"
        >
          {catalog.map((size) => (
            <Checkbox
              key={size.id}
              className="variant-sizes-option"
              label={
                size.ativo === false ? `${size.nome} (inativo)` : size.nome
              }
              checked={!!linkedOf(size)}
              disabled={pendente || busySizeId !== null}
              onChange={() => handleToggle(size)}
            />
          ))}
        </div>
      )}

      {/* Estoque da grade nova só depois de o tipo estar salvo */}
      {!pendente && (
        <>
          <div className="variant-section-title variant-sizes-stock-title">
            <h4>Estoque físico e encomenda</h4>
          </div>

          <p className="variant-sizes-rule">
            <FiInfo />
            <span>
              Com estoque físico disponível, o tamanho é vendido como pronta
              entrega. Sem estoque, ele é vendido sob encomenda
              {temPrazo ? ` (prazo de ${variant.prazoDias} dias)` : ""} se
              &quot;Aceita encomenda&quot; estiver marcado; caso contrário,
              aparece esgotado. Se o cliente pedir mais do que o estoque, o
              restante segue sob encomenda.
            </span>
          </p>

          {!temPrazo && (
            <p className="variant-sizes-rule sem-prazo">
              <FiInfo />
              <span>
                Esta versão ainda não tem prazo de encomenda salvo, por isso
                nenhum tamanho pode aceitar encomenda. Preencha &quot;Prazo da
                encomenda (dias)&quot; acima e clique em &quot;Salvar
                alterações&quot; da versão; depois marque &quot;Aceita
                encomenda&quot; nos tamanhos sem estoque que o fornecedor
                fabrica e salve a linha.
              </span>
            </p>
          )}

          {!offered.length ? (
            <p className="variant-sizes-empty">
              Nenhum tamanho oferecido. Marque acima os tamanhos desta versão;
              sem tamanhos ela não pode ser comprada.
            </p>
          ) : (
            <div className="variant-sizes-table-wrapper">
              <table className="variant-sizes-table">
                <thead>
                  <tr>
                    <th>Tamanho</th>
                    <th>SKU do tamanho</th>
                    <th>Estoque físico</th>
                    <th>Reservado</th>
                    <th>Encomenda</th>
                    <th>Na loja</th>
                    <th />
                  </tr>
                </thead>

                <tbody>
                  {offered.map((variantSize) => (
                    <StockRow
                      key={variantSize.id}
                      variantSize={variantSize}
                      temPrazo={temPrazo}
                      variantId={variant.id}
                      api={api}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
