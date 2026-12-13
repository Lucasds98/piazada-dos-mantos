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

  const [loading, setLoading] = useState(false);

  const loadBrands = useCallback(async () => {
    try {
      setLoading(true);

      const data = await getBrands();

      setBrands(data);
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
    saveBrand,
    removeBrand,
  };
}
