import { useCallback, useEffect, useState } from "react";

import {
  getSports,
  createSport,
  updateSport,
  deleteSport,
} from "../api/sports";

export default function useSports() {
  const [sports, setSports] = useState([]);
  // Começa carregando: a 1ª pintura não mostra "lista vazia" antes da resposta
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadSports = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getSports();

      setSports(data);
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSports();
  }, [loadSports]);

  async function saveSport(sport) {
    if (sport.id) {
      await updateSport(sport.id, sport);
    } else {
      await createSport(sport);
    }

    await loadSports();
  }

  async function removeSport(id) {
    await deleteSport(id);

    await loadSports();
  }

  return {
    sports,
    loading,
    error,
    reload: loadSports,
    saveSport,
    removeSport,
  };
}
