import { useCallback, useEffect, useState } from "react";

import {
  getProducts,
  createProduct,
  updateProduct,
  deleteProduct,
} from "../../api/products";

export default function useProducts() {
  const [products, setProducts] = useState([]);

  // Começa carregando: a 1ª pintura não mostra "lista vazia" antes da resposta
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await getProducts();

      setProducts(response);
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  async function create(data) {
    const product = await createProduct(data);

    setProducts((old) => [...old, product]);

    return product;
  }

  async function update(id, data) {
    const product = await updateProduct(id, data);

    setProducts((old) => old.map((item) => (item.id === id ? product : item)));

    return product;
  }

  async function remove(id) {
    await deleteProduct(id);

    setProducts((old) => old.filter((item) => item.id !== id));
  }

  return {
    products,
    loading,
    error,
    reload: loadProducts,

    loadProducts,

    create,

    update,

    remove,
  };
}
