import { useCallback, useEffect, useState } from "react";

import {
  getProducts,
  createProduct,
  updateProduct,
  deleteProduct,
} from "../../api/products";

export default function useProducts() {
  const [products, setProducts] = useState([]);

  const [loading, setLoading] = useState(false);

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);

      const response = await getProducts();

      setProducts(response);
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

    loadProducts,

    create,

    update,

    remove,
  };
}
