import { useCallback, useEffect, useState } from "react";

import {
  getVariants,
  createVariant,
  updateVariant,
  deleteVariant,
  createVariantSize,
  updateVariantSize,
  deleteVariantSize,
  uploadVariantImages,
  setVariantPrincipalImage,
  deleteVariantImage,
} from "../../api/productVariants";

import { toVariantPayload } from "../../mappers/productVariant.mapper";

// Variantes de um produto (dados sempre recarregados da API após alterações)
export default function useProductVariants(productId) {
  const [variants, setVariants] = useState([]);

  // Com produto, começa carregando: a 1ª pintura não mostra o cartão de
  // "primeira versão" antes de saber se o produto já tem versões
  const [loading, setLoading] = useState(Boolean(productId));
  const [error, setError] = useState(null);

  const loadVariants = useCallback(async () => {
    if (!productId) return;

    try {
      setLoading(true);
      setError(null);

      const data = await getVariants(productId);

      setVariants(data);
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    loadVariants();
  }, [loadVariants]);

  // Executa a operação e recarrega as variantes em seguida
  async function run(operation) {
    const result = await operation();

    await loadVariants();

    return result;
  }

  // ---------------- Variante ----------------

  function saveVariant(variantId, values) {
    const payload = toVariantPayload(values);

    return run(() =>
      variantId
        ? updateVariant(productId, variantId, payload)
        : createVariant(productId, payload)
    );
  }

  function setVariantActive(variantId, ativo) {
    return run(() => updateVariant(productId, variantId, { ativo }));
  }

  function removeVariant(variantId) {
    return run(() => deleteVariant(productId, variantId));
  }

  // ---------------- Tamanhos e estoque ----------------

  function addSize(variantId, payload) {
    return run(() => createVariantSize(productId, variantId, payload));
  }

  function updateSize(variantId, variantSizeId, payload) {
    return run(() =>
      updateVariantSize(productId, variantId, variantSizeId, payload)
    );
  }

  function removeSize(variantId, variantSizeId) {
    return run(() => deleteVariantSize(productId, variantId, variantSizeId));
  }

  // ---------------- Imagens ----------------

  function uploadImages(variantId, files) {
    return run(() => uploadVariantImages(productId, variantId, files));
  }

  function setPrincipalImage(variantId, imageId) {
    return run(() => setVariantPrincipalImage(productId, variantId, imageId));
  }

  function removeImage(variantId, imageId) {
    return run(() => deleteVariantImage(productId, variantId, imageId));
  }

  return {
    variants,
    loading,
    error,
    reload: loadVariants,

    saveVariant,
    setVariantActive,
    removeVariant,

    addSize,
    updateSize,
    removeSize,

    uploadImages,
    setPrincipalImage,
    removeImage,
  };
}
