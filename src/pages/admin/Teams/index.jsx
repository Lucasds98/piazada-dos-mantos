import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import useAdminTeams from "../../../hooks/useAdminTeams";
import useCountries from "../../../hooks/useCountries";
import useLeagues from "../../../hooks/useLeague";
import useSports from "../../../hooks/useSports";

import TeamModal from "./TeamModal";

import {
  EntityDeleteModal,
  EntityPage,
  EntityPagination,
  EntityTable,
} from "../../../components/Entity";
import { ENTITY_PAGE_SIZES } from "../../../components/Entity/EntityPagination";
import { Button, EmptyState, Select } from "../../../components/Ui";

const DEFAULT_LIMIT = 10;
const BUSCA_DEBOUNCE_MS = 400;

// Parâmetros da URL: valores inválidos (ex.: digitados à mão) viram o padrão,
// para não gerar 400 no backend.
function positiveInt(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 ? number : null;
}

function idParam(value) {
  const id = positiveInt(value);
  return id ? String(id) : "";
}

export default function Teams() {
  const [params, setParams] = useSearchParams();

  const page = positiveInt(params.get("page")) ?? 1;
  const limitParam = Number(params.get("limit"));
  const limit = ENTITY_PAGE_SIZES.includes(limitParam)
    ? limitParam
    : DEFAULT_LIMIT;
  const search = (params.get("search") ?? "").trim();
  const countryId = idParam(params.get("countryId"));
  const sportId = idParam(params.get("sportId"));
  const leagueId = idParam(params.get("leagueId"));

  const {
    teams,
    total,
    totalPages,
    loading,
    error,
    reload,
    saveTeam,
    removeTeam,
  } = useAdminTeams({ page, limit, search, countryId, sportId, leagueId });

  const { countries } = useCountries();
  const { sports } = useSports();
  const { leagues } = useLeagues();

  // Atualiza a URL; padrões (página 1, 10 por página, vazio) saem dela
  const update = useCallback(
    (changes, { replace = false } = {}) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);

          Object.entries(changes).forEach(([key, value]) => {
            const padrao =
              (key === "page" && value === 1) ||
              (key === "limit" && value === DEFAULT_LIMIT);

            if (
              value !== undefined &&
              value !== null &&
              value !== "" &&
              !padrao
            ) {
              next.set(key, String(value));
            } else {
              next.delete(key);
            }
          });

          return next;
        },
        { replace }
      );
    },
    [setParams]
  );

  // Campo de busca com debounce (a URL só muda depois da pausa)
  const [termo, setTermo] = useState(search);

  useEffect(() => {
    setTermo((atual) => (atual.trim() === search ? atual : search));
  }, [search]);

  useEffect(() => {
    if (termo.trim() === search) return undefined;

    const timer = setTimeout(
      () => update({ search: termo.trim(), page: 1 }, { replace: true }),
      BUSCA_DEBOUNCE_MS
    );

    return () => clearTimeout(timer);
  }, [termo, search, update]);

  // Página além do fim (filtro reduziu o total ou a exclusão esvaziou a
  // última página) → última página válida
  useEffect(() => {
    if (!loading && !error && page > totalPages) {
      update({ page: totalPages }, { replace: true });
    }
  }, [loading, error, page, totalPages, update]);

  // Ligas coerentes com o país e o esporte escolhidos
  const leagueOptions = useMemo(
    () =>
      leagues
        .filter(
          (league) =>
            (!countryId || String(league.countryId) === countryId) &&
            (!sportId || String(league.sportId) === sportId)
        )
        .map((league) => ({ value: String(league.id), label: league.nome })),
    [leagues, countryId, sportId]
  );

  // País/esporte mudou e a liga escolhida não pertence mais a eles → limpa
  function changeParent(changes) {
    const next = { countryId, sportId, ...changes };
    const league = leagues.find((item) => String(item.id) === leagueId);
    const leagueValida =
      !league ||
      ((!next.countryId || String(league.countryId) === next.countryId) &&
        (!next.sportId || String(league.sportId) === next.sportId));

    update({
      ...changes,
      ...(leagueValida ? {} : { leagueId: "" }),
      page: 1,
    });
  }

  const temFiltro = Boolean(search || countryId || sportId || leagueId);

  function limparFiltros() {
    setTermo("");
    update({ search: "", countryId: "", sportId: "", leagueId: "", page: 1 });
  }

  const [openModal, setOpenModal] = useState(false);

  const [selectedTeam, setSelectedTeam] = useState(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [teamToDelete, setTeamToDelete] = useState(null);

  function handleCreate() {
    setSelectedTeam(null);

    setOpenModal(true);
  }

  function handleEdit(team) {
    setSelectedTeam(team);

    setOpenModal(true);
  }

  function handleDelete(team) {
    setTeamToDelete(team);

    setDeleteModalOpen(true);
  }

  async function handleSave(team) {
    try {
      await saveTeam(team);

      setOpenModal(false);
    } catch (error) {
      console.error(error);
    }
  }

  async function confirmDelete() {
    try {
      await removeTeam(teamToDelete.id);

      setDeleteModalOpen(false);

      setTeamToDelete(null);
    } catch (error) {
      console.error(error);
    }
  }

  const columns = [
    {
      key: "nome",
      label: "Nome",
      width: "24%",
    },
    {
      key: "league",
      label: "Liga",
      width: "20%",
      type: "custom",
      render: (row) => row.league?.nome,
    },
    {
      key: "sport",
      label: "Esporte",
      width: "14%",
      type: "custom",
      render: (row) => row.league?.sport?.nome,
    },
    {
      key: "country",
      label: "País",
      width: "15%",
      type: "custom",
      render: (row) => row.country?.nome,
    },
    {
      key: "ativo",
      label: "Status",
      width: "12%",
      align: "center",
      type: "status",
    },
  ];

  const filters = (
    <>
      <Select
        aria-label="Filtrar por país"
        placeholder="Todos os países"
        options={countries.map((country) => ({
          value: String(country.id),
          label: country.nome,
        }))}
        value={countryId}
        onChange={(event) => changeParent({ countryId: event.target.value })}
      />

      <Select
        aria-label="Filtrar por esporte"
        placeholder="Todos os esportes"
        options={sports.map((sport) => ({
          value: String(sport.id),
          label: sport.nome,
        }))}
        value={sportId}
        onChange={(event) => changeParent({ sportId: event.target.value })}
      />

      <Select
        aria-label="Filtrar por liga"
        placeholder="Todas as ligas"
        options={leagueOptions}
        value={leagueId}
        onChange={(event) => update({ leagueId: event.target.value, page: 1 })}
      />
    </>
  );

  // Enquanto volta para a última página válida, não pisca "lista vazia"
  const corrigindoPagina = !error && page > totalPages;

  // Sem conteúdo próprio → EntityPage mostra a tabela (ou "Carregando...")
  let content;

  if (error) {
    content = (
      <EmptyState
        title="Não foi possível carregar os times."
        description="Verifique sua conexão e tente novamente."
        action={<Button onClick={reload}>Tentar novamente</Button>}
      />
    );
  } else if (!loading && !corrigindoPagina && !teams.length) {
    content = temFiltro ? (
      <EmptyState
        title="Nenhum time encontrado com esses filtros."
        description="Confira a busca e os filtros de país, esporte e liga."
        action={<Button onClick={limparFiltros}>Limpar filtros</Button>}
      />
    ) : (
      <EmptyState
        title="Nenhum time cadastrado."
        description='Use "Novo Time" para cadastrar o primeiro.'
      />
    );
  } else if (loading && teams.length) {
    // Recarga (página, filtro, salvar/excluir): mantém a tabela na tela
    content = (
      <div className="entity-resultado--carregando" aria-busy="true">
        <EntityTable
          columns={columns}
          rows={teams}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      </div>
    );
  }

  return (
    <>
      <EntityPage
        title="Times"
        subtitle="Gerencie os times cadastrados."
        buttonLabel="Novo Time"
        search={termo}
        setSearch={setTermo}
        searchPlaceholder="Pesquisar time..."
        filters={filters}
        columns={columns}
        rows={teams}
        loading={loading || corrigindoPagina}
        content={content}
        onCreate={handleCreate}
        onEdit={handleEdit}
        onDelete={handleDelete}
        footer={
          !error && teams.length > 0 ? (
            <EntityPagination
              page={page}
              totalPages={totalPages}
              total={total}
              limit={limit}
              itemLabel={{ singular: "time", plural: "times" }}
              onPageChange={(next) => update({ page: next })}
              onLimitChange={(next) => update({ limit: next, page: 1 })}
            />
          ) : null
        }
      />

      <TeamModal
        open={openModal}
        team={selectedTeam}
        onClose={() => setOpenModal(false)}
        onSave={handleSave}
      />

      <EntityDeleteModal
        open={deleteModalOpen}
        item={teamToDelete}
        title="Excluir Time"
        message={`Tem certeza que deseja excluir o time "${teamToDelete?.nome}"?`}
        onClose={() => {
          setDeleteModalOpen(false);
          setTeamToDelete(null);
        }}
        onConfirm={confirmDelete}
      />
    </>
  );
}
