import { useCallback, useEffect, useState } from "react";
import { toTeamPayload } from "../mappers/team.mapper";
import { getTeams, createTeam, updateTeam, deleteTeam } from "../api/teams";

export default function useTeams() {
  const [teams, setTeams] = useState([]);

  const [loading, setLoading] = useState(false);

  const loadTeams = useCallback(async () => {
    try {
      setLoading(true);

      const data = await getTeams();

      setTeams(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  async function saveTeam(team) {
    const payload = toTeamPayload(team);

    if (team.id) {
      await updateTeam(team.id, payload);
    } else {
      await createTeam(payload);
    }

    await loadTeams();
  }

  async function removeTeam(id) {
    await deleteTeam(id);

    await loadTeams();
  }

  return {
    teams,
    loading,
    saveTeam,
    removeTeam,
  };
}
