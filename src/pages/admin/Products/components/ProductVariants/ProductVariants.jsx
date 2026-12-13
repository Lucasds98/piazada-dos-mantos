import { useState } from "react";
import { FiPlus } from "react-icons/fi";

import { Button, FormSection } from "../../../../../components/Ui";

import useProductVariants from "../../../../../hooks/product/useProductVariants";
import useSizes from "../../../../../hooks/useSizes";
import {
  SLEEVE_OPTIONS,
  suggestVariantModel,
} from "../../../../../mappers/productVariant.mapper";

import VariantCard from "./VariantCard";

import "./ProductVariants.css";

// Valores iniciais de uma nova versão: mesmo modelo da primeira versão e a
// primeira manga ainda não usada (manga curta → manga comprida → regata)
function nextVersionDefaults(variants, suggestedModel) {
  const used = new Set(
    variants.map((variant) => variant.modelo + variant.manga)
  );
  const modelo = variants[0]?.modelo ?? suggestedModel ?? "TORCEDOR";
  const manga =
    SLEEVE_OPTIONS.map((option) => option.value).find(
      (value) => !used.has(modelo + value)
    ) ?? "SHORT";

  return { modelo, manga };
}

export default function ProductVariants({ product }) {
  const variantsApi = useProductVariants(product.id);

  const { sizes } = useSizes();

  // Versões novas ainda não salvas (somente no navegador)
  const [drafts, setDrafts] = useState([]);

  const variants = [...variantsApi.variants].sort(
    (a, b) => a.ordem - b.ordem || a.id - b.id
  );

  // RETRO é exclusivo no backend: não permite outras versões
  const hasRetro = variants.some((variant) => variant.modelo === "RETRO");

  const suggestedModel = suggestVariantModel(product);

  // Imagens antigas do produto (ProductImage): não são mais administradas
  // aqui; a loja só as usa para versões ainda sem imagens próprias
  const legacyImages = product.images?.length ?? 0;

  function addDraft() {
    setDrafts((current) => [...current, Date.now()]);
  }

  function removeDraft(key) {
    setDrafts((current) => current.filter((item) => item !== key));
  }

  const loadingFirstTime = variantsApi.loading && !variants.length;

  return (
    <FormSection
      title="Versões do produto"
      description="Cada versão deste produto (ex.: Torcedor · Manga curta e Torcedor · Manga comprida) tem preço, SKU, prazo da encomenda, tamanhos, estoque físico e imagens próprios; cada tamanho é vendido como pronta entrega quando há estoque ou sob encomenda quando aceita encomenda. Quando houver manga curta, cadastre-a como primeira versão. Na loja, o cliente escolhe a versão."
    >
      <div className="product-variants">
        {legacyImages > 0 && (
          <p className="product-variants-legacy">
            Este produto tem {legacyImages}{" "}
            {legacyImages === 1 ? "imagem" : "imagens"} de um cadastro anterior.
            Elas só aparecem na loja para versões que ainda não têm imagens
            próprias.
          </p>
        )}

        {loadingFirstTime ? (
          <p className="product-variants-loading">Carregando...</p>
        ) : (
          <>
            {variants.map((variant) => (
              <VariantCard
                key={variant.id}
                variant={variant}
                sizes={sizes}
                api={variantsApi}
                legacyImages={legacyImages}
              />
            ))}

            {/* Primeira versão: sempre visível enquanto o produto não tem versões */}
            {!variants.length && (
              <VariantCard
                key="primeira-versao"
                variant={null}
                first
                defaults={{ modelo: suggestedModel, manga: "SHORT" }}
                sizes={sizes}
                api={variantsApi}
              />
            )}

            {drafts.map((key, index) => (
              <VariantCard
                key={`nova-${key}`}
                variant={null}
                defaults={nextVersionDefaults(variants, suggestedModel)}
                nextOrder={variants.length + index}
                sizes={sizes}
                api={variantsApi}
                onCreated={() => removeDraft(key)}
                onCancel={() => removeDraft(key)}
              />
            ))}
          </>
        )}

        {variants.length > 0 &&
          (hasRetro ? (
            <p className="product-variants-note">
              Este produto possui uma versão Retrô, que é exclusiva: não é
              possível adicionar outras versões.
            </p>
          ) : (
            <div>
              <Button
                variant="outlined"
                startIcon={<FiPlus />}
                onClick={addDraft}
              >
                Adicionar outra versão
              </Button>

              <p className="product-variants-note">
                A nova versão faz parte deste mesmo produto e tem preço, SKU,
                tamanhos, estoque e imagens próprios.
              </p>
            </div>
          ))}
      </div>
    </FormSection>
  );
}
