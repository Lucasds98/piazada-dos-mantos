import { useCallback, useEffect, useState } from "react";
import { toLeaguePayload } from "../mappers/league.mapper";
import {
  getLeagues,
  createLeague,
  updateLeague,
  deleteLeague,
} from "../api/leagues";

export default function useLeagues() {
  const [leagues, setLeagues] = useState([]);
  // Começa carregando: a 1ª pintura não mostra "lista vazia" antes da resposta
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadLeagues = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getLeagues();

      setLeagues(data);
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeagues();
  }, [loadLeagues]);

  async function saveLeague(league) {
    const payload = toLeaguePayload(league);

    if (league.id) {
      await updateLeague(league.id, payload);
    } else {
      await createLeague(payload);
    }

    await loadLeagues();
  }

  async function removeLeague(id) {
    try {
      await deleteLeague(id);

      await loadLeagues();
    } catch (error) {
      console.error(error);
      throw error;
    }
  }

  return {
    leagues,
    loading,
    error,
    reload: loadLeagues,
    saveLeague,
    removeLeague,
    loadLeagues,
  };
}
