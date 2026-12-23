import { useCallback, useEffect, useState } from "react";

import { getProduct } from "../../api/products";

// Id de produto válido: inteiro positivo (a API recusa "abc", "1.5", "-1")
export function isValidProductId(id) {
  return /^[1-9]\d*$/.test(String(id ?? ""));
}

export default function useProduct(id) {
  const [product, setProduct] = useState(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState(null);

  const loadProduct = useCallback(async () => {
    if (!id) return;

    // Id inválido: produto inexistente, sem chamar a API
    if (!isValidProductId(id)) {
      setProduct(null);
      setError(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const data = await getProduct(id);

      setProduct(data);
    } catch (err) {
      console.error(err);

      setProduct(null);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProduct();
  }, [loadProduct]);

  return {
    product,
    loading,
    error,
    reload: loadProduct,
  };
}
