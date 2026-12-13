import { useCallback, useEffect, useState } from "react";

import { getProduct } from "../../api/products";

export default function useProduct(id) {
  const [product, setProduct] = useState(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState(null);

  const loadProduct = useCallback(async () => {
    if (!id) return;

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
