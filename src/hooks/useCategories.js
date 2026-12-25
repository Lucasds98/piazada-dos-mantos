import { useCallback, useEffect, useState } from "react";
import { toCategoryPayload } from "../mappers/category.mapper";
import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from "../api/categories";

export default function useCategories() {
  const [categories, setCategories] = useState([]);

  // Começa carregando: a 1ª pintura não mostra "lista vazia" antes da resposta
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadCategories = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getCategories();

      setCategories(data);
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  async function saveCategory(category) {
    const payload = toCategoryPayload(category);

    if (category.id) {
      await updateCategory(category.id, payload);
    } else {
      await createCategory(payload);
    }

    await loadCategories();
  }

  async function removeCategory(id) {
    await deleteCategory(id);

    await loadCategories();
  }

  return {
    categories,
    loading,
    error,
    reload: loadCategories,
    saveCategory,
    removeCategory,
  };
}
