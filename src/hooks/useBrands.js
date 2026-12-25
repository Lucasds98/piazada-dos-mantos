import { useCallback, useEffect, useState } from "react";

import { toBrandPayload } from "../mappers/brand.mapper";

import {
  getBrands,
  createBrand,
  updateBrand,
  deleteBrand,
} from "../api/brands";

export default function useBrands() {
  const [brands, setBrands] = useState([]);

  // Começa carregando: a 1ª pintura não mostra "lista vazia" antes da resposta
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadBrands = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getBrands();

      setBrands(data);
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBrands();
  }, [loadBrands]);

  async function saveBrand(brand) {
    const payload = toBrandPayload(brand);

    if (brand.id) {
      await updateBrand(brand.id, payload);
    } else {
      await createBrand(payload);
    }

    await loadBrands();
  }

  async function removeBrand(id) {
    await deleteBrand(id);

    await loadBrands();
  }

  return {
    brands,
    loading,
    error,
    reload: loadBrands,
    saveBrand,
    removeBrand,
  };
}
