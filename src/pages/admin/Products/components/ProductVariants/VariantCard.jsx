import { useEffect, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { FiPower, FiSave, FiTrash2, FiX } from "react-icons/fi";
import toast from "react-hot-toast";

import { Badge, Button } from "../../../../../components/Ui";
import { EntityDeleteModal } from "../../../../../components/Entity";

import {
  SLEEVE_OPTIONS,
  VARIANT_MODEL_OPTIONS,
  labelOfOption,
  toVariantFormValues,
} from "../../../../../mappers/productVariant.mapper";
import getApiErrorMessage from "../../../../../utils/getApiErrorMessage";

import VariantInfo from "./VariantInfo";
import VariantSizes from "./VariantSizes";
import VariantGallery from "./VariantGallery";

import "./VariantCard.css";

function formatPrice(value) {
  if (value == null) return "sem preço";

  return Number(value).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

// Nome automático da versão a partir de modelo + manga
function buildAutoName(values) {
  const modelo = labelOfOption(VARIANT_MODEL_OPTIONS, values.modelo);

  if (values.modelo === "RETRO" || !values.manga) return modelo;

  return `${modelo} · ${labelOfOption(SLEEVE_OPTIONS, values.manga)}`;
}

/**
 * Versão do produto (ProductVariant), com preço, SKU, tamanhos, estoque e
 * imagens próprios. Sem nome informado, o nome é modelo + manga
 * (ex.: "Torcedor · Manga curta"; Retrô fica só "Retrô").
 *
 * first: primeira versão do produto (exibida enquanto ele não tem versões).
 * defaults: valores iniciais de uma versão nova (modelo, manga).
 */
export default function VariantCard({
  variant,
  sizes,
  sizesStatus,
  gradeTamanhos,
  api,
  first = false,
  defaults,
  legacyImages = 0,
  nextOrder = 0,
  onCreated,
  onCancel,
}) {
  const isNew = !variant;

  const methods = useForm({
    defaultValues: toVariantFormValues(
      variant ?? {
        ordem: nextOrder,
        ...(defaults?.modelo && { modelo: defaults.modelo }),
        ...(defaults?.manga && { manga: defaults.manga }),
      }
    ),
    mode: "onBlur",
  });

  // Sempre que a variante é recarregada da API, atualiza o formulário
  useEffect(() => {
    if (variant) methods.reset(toVariantFormValues(variant));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant]);

  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function onSubmit(values) {
    const payloadValues = values.nome?.trim()
      ? values
      : { ...values, nome: buildAutoName(values) };

    try {
      setSaving(true);

      await api.saveVariant(variant?.id, payloadValues);

      toast.success(
        isNew
          ? "Versão cadastrada com sucesso!"
          : "Versão atualizada com sucesso!"
      );

      if (isNew) onCreated?.();
    } catch (error) {
      console.error(error, error?.response?.data);

      toast.error(
        getApiErrorMessage(
          error,
          isNew
            ? "Não foi possível cadastrar a versão."
            : "Não foi possível atualizar a versão."
        )
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive() {
    const ativo = !variant.ativo;

    try {
      setToggling(true);

      await api.setVariantActive(variant.id, ativo);

      toast.success(ativo ? "Versão reativada." : "Versão desativada.");
    } catch (error) {
      console.error(error, error?.response?.data);

      toast.error(
        getApiErrorMessage(
          error,
          ativo
            ? "Não foi possível reativar a versão."
            : "Não foi possível desativar a versão."
        )
      );
    } finally {
      setToggling(false);
    }
  }

  async function handleDelete() {
    try {
      setDeleting(true);

      await api.removeVariant(variant.id);

      toast.success("Versão excluída.");
      setConfirmDelete(false);
    } catch (error) {
      console.error(error, error?.response?.data);

      toast.error(
        getApiErrorMessage(error, "Não foi possível excluir a versão.")
      );
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  const summary = variant && (
    <div className="variant-card-tags">
      <Badge color={variant.ativo ? "success" : "warning"} size="sm">
        {variant.ativo ? "Ativa" : "Inativa"}
      </Badge>

      <span>
        {labelOfOption(VARIANT_MODEL_OPTIONS, variant.modelo)} ·{" "}
        {labelOfOption(SLEEVE_OPTIONS, variant.manga)} ·{" "}
        {formatPrice(variant.preco)} ·{" "}
        {variant.prazoDias
          ? `Encomenda em ${variant.prazoDias} dias`
          : "Sem prazo de encomenda"}{" "}
        · SKU {variant.sku || "—"}
      </span>
    </div>
  );

  return (
    <div
      className={`variant-card ${variant?.ativo === false ? "inativa" : ""}`}
    >
      <div className="variant-card-header">
        <div>
          <h3>
            {isNew ? (first ? "Primeira versão" : "Nova versão") : variant.nome}
          </h3>

          {isNew ? (
            <p>
              {first
                ? "Quando houver manga curta, cadastre-a como primeira versão. "
                : ""}
              Preencha e salve a versão para liberar tamanhos, estoque e imagens
              desta versão.
            </p>
          ) : (
            summary
          )}
        </div>
      </div>

      <FormProvider {...methods}>
        <form
          className="variant-card-form"
          onSubmit={methods.handleSubmit(onSubmit)}
          noValidate
        >
          <VariantInfo />

          <div className="variant-card-actions">
            <Button type="submit" startIcon={<FiSave />} loading={saving}>
              {isNew ? "Salvar versão" : "Salvar alterações"}
            </Button>

            {isNew && !first && (
              <Button
                variant="outlined"
                color="secondary"
                startIcon={<FiX />}
                onClick={onCancel}
              >
                Cancelar
              </Button>
            )}

            {!isNew && (
              <>
                <Button
                  variant="outlined"
                  color="secondary"
                  startIcon={<FiPower />}
                  loading={toggling}
                  onClick={handleToggleActive}
                >
                  {variant.ativo ? "Desativar" : "Reativar"}
                </Button>

                <Button
                  variant="text"
                  color="secondary"
                  startIcon={<FiTrash2 />}
                  onClick={() => setConfirmDelete(true)}
                >
                  Excluir
                </Button>
              </>
            )}
          </div>
        </form>
      </FormProvider>

      {!isNew && (
        <>
          <VariantSizes
            variant={variant}
            sizes={sizes}
            sizesStatus={sizesStatus}
            gradeTamanhos={gradeTamanhos}
            api={api}
          />

          <VariantGallery
            variant={variant}
            api={api}
            legacyImages={legacyImages}
          />

          <EntityDeleteModal
            open={confirmDelete}
            item={variant}
            title="Excluir versão"
            message={`Excluir definitivamente a versão "${variant.nome}", com seus tamanhos, estoque e imagens? As outras versões do produto não são afetadas. Esta ação não pode ser desfeita. Se a versão já foi usada, prefira desativá-la.`}
            loading={deleting}
            onClose={() => setConfirmDelete(false)}
            onConfirm={handleDelete}
          />
        </>
      )}
    </div>
  );
}
