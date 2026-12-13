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
  const [loading, setLoading] = useState(false);

  const loadLeagues = useCallback(async () => {
    try {
      setLoading(true);

      const data = await getLeagues();

      setLeagues(data);
    } catch (error) {
      console.error(error);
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
    saveLeague,
    removeLeague,
    loadLeagues,
  };
}
