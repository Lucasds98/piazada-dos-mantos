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

  const [loading, setLoading] = useState(false);

  const loadCategories = useCallback(async () => {
    try {
      setLoading(true);

      const data = await getCategories();

      setCategories(data);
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
    saveCategory,
    removeCategory,
  };
}
