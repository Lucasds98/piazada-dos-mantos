import { useState } from "react";
import { FiPlus } from "react-icons/fi";

import {
  Button,
  EmptyState,
  FormSection,
  Skeleton,
  SkeletonRegion,
} from "../../../../../components/Ui";

import useProductVariants from "../../../../../hooks/product/useProductVariants";
import useSizes from "../../../../../hooks/useSizes";
import {
  SLEEVE_OPTIONS,
  suggestVariantModel,
} from "../../../../../mappers/productVariant.mapper";

import { gradeDoProduto, gradeDoTamanho } from "../../../../../utils/sizeRules";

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

// tipo: o escolhido no formulário; tipoSalvo: o que está gravado no produto
export default function ProductVariants({
  product,
  tipo = product.tipo,
  tipoSalvo = product.tipo,
}) {
  const variantsApi = useProductVariants(product.id);

  // Uma única busca do catálogo de tamanhos, compartilhada pelas versões
  const {
    sizes: todosTamanhos,
    loading: sizesLoading,
    error: sizesError,
    reload: reloadSizes,
  } = useSizes();
  const sizesStatus = {
    loading: sizesLoading,
    error: sizesError,
    reload: reloadSizes,
  };

  // A grade vem do tipo do produto, sem escolha manual. Com o tipo alterado e
  // ainda não salvo, mostra a grade nova sem permitir vincular (o backend
  // valida pelo tipo gravado)
  const grade = gradeDoProduto(tipo);
  const gradeTamanhos = {
    grade,
    pendente: grade !== gradeDoProduto(tipoSalvo),
  };
  const sizes = todosTamanhos.filter((size) => gradeDoTamanho(size) === grade);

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

  // Falha ao buscar as versões: não mostra o cartão de "primeira versão"
  // (o produto pode já ter versões e o admin criaria uma duplicada)
  const loadFailed =
    !variantsApi.loading && variantsApi.error && !variants.length;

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
          <SkeletonRegion
            label="Carregando versões do produto..."
            className="product-variants-skeleton"
          >
            {[1, 2].map((item) => (
              <div key={item} className="variant-card">
                <div className="variant-card-header">
                  <div className="product-variants-skeleton-title">
                    <Skeleton width="38%" height={20} />
                    <Skeleton width="58%" />
                  </div>
                  <Skeleton width={110} height={38} radius={10} />
                </div>

                <div className="product-variants-skeleton-fields">
                  {[1, 2, 3, 4].map((campo) => (
                    <Skeleton
                      key={campo}
                      variant="rect"
                      height={46}
                      radius={10}
                    />
                  ))}
                </div>
              </div>
            ))}
          </SkeletonRegion>
        ) : loadFailed ? (
          <EmptyState
            title="Não foi possível carregar as versões do produto."
            description="Verifique sua conexão e tente novamente."
            action={
              <Button onClick={variantsApi.reload}>Tentar novamente</Button>
            }
          />
        ) : (
          <>
            {variants.map((variant) => (
              <VariantCard
                key={variant.id}
                variant={variant}
                sizes={sizes}
                sizesStatus={sizesStatus}
                gradeTamanhos={gradeTamanhos}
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
                sizesStatus={sizesStatus}
                gradeTamanhos={gradeTamanhos}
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
                sizesStatus={sizesStatus}
                gradeTamanhos={gradeTamanhos}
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
