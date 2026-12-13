import { useEffect, useState } from "react";

import { getHome } from "../api/home";

import productMapper from "../utils/productMapper";
export default function useHome() {
  const [sections, setSections] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState(null);

  useEffect(() => {
    loadHome();
  }, []);

  async function loadHome() {
    try {
      setLoading(true);

      const data = await getHome();

      setSections(
        (data.sections ?? []).map((section) => ({
          ...section,

          camisas: (section.camisas ?? []).map(productMapper),
        }))
      );
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }

  return {
    sections,
    loading,
    error,
    reload: loadHome,
  };
}
