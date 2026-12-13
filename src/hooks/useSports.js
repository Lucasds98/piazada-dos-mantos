import { useCallback, useEffect, useState } from "react";

import {
  getSports,
  createSport,
  updateSport,
  deleteSport,
} from "../api/sports";

export default function useSports() {
  const [sports, setSports] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadSports = useCallback(async () => {
    try {
      setLoading(true);

      const data = await getSports();

      setSports(data);
    } catch (error) {
      console.error(error);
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
    saveSport,
    removeSport,
  };
}
