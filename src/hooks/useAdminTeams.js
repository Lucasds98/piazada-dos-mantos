import { useCallback, useEffect, useRef, useState } from "react";

import { toTeamPayload } from "../mappers/team.mapper";
import {
  createTeam,
  deleteTeam,
  getAdminTeams,
  updateTeam,
} from "../api/teams";

/**
 * Página de times do admin (paginação, busca e filtros no backend).
 * Recarrega sempre que os filtros mudam; respostas fora de ordem (ex.:
 * digitação rápida na busca) são descartadas. Salvar e excluir recarregam a
 * página atual. O useTeams (lista completa) continua para loja e produtos.
 */
export default function useAdminTeams({
  page,
  limit,
  search,
  countryId,
  sportId,
  leagueId,
}) {
  const [teams, setTeams] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const ultimaRequisicao = useRef(0);

  // Parâmetros dos dados que estão na tela: recarregar os mesmos (após salvar
  // ou excluir) é "refreshing"; parâmetros novos (página/filtro) não são.
  const chave = JSON.stringify([
    page,
    limit,
    search,
    countryId,
    sportId,
    leagueId,
  ]);
  const [chaveCarregada, setChaveCarregada] = useState(null);

  const loadTeams = useCallback(async () => {
    const requisicao = ++ultimaRequisicao.current;

    try {
      setLoading(true);
      setError(null);

      const data = await getAdminTeams({
        page,
        limit,
        search,
        countryId,
        sportId,
        leagueId,
      });

      if (requisicao !== ultimaRequisicao.current) return;

      setTeams(Array.isArray(data?.items) ? data.items : []);
      setTotal(data?.total ?? 0);
      setTotalPages(data?.totalPages ?? 1);
      setChaveCarregada(chave);
    } catch (err) {
      if (requisicao !== ultimaRequisicao.current) return;

      console.error(err);

      setError(err);
    } finally {
      if (requisicao === ultimaRequisicao.current) setLoading(false);
    }
  }, [page, limit, search, countryId, sportId, leagueId, chave]);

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
    total,
    totalPages,
    loading,
    refreshing: loading && chaveCarregada === chave,
    error,
    reload: loadTeams,
    saveTeam,
    removeTeam,
  };
}
