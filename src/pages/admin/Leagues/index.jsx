import { useState } from "react";

import LeagueModal from "./LeagueModal";

import { EntityDeleteModal, EntityPage } from "../../../components/Entity";
import useLeagues from "../../../hooks/useLeague";

export default function Leagues() {
  const { leagues, loading, error, reload, saveLeague, removeLeague } =
    useLeagues();

  const [search, setSearch] = useState("");

  const [openModal, setOpenModal] = useState(false);

  const [selectedLeague, setSelectedLeague] = useState(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [leagueToDelete, setLeagueToDelete] = useState(null);

  function handleCreate() {
    setSelectedLeague(null);
    setOpenModal(true);
  }

  function handleEdit(league) {
    setSelectedLeague(league);
    setOpenModal(true);
  }

  function handleDelete(league) {
    setLeagueToDelete(league);
    setDeleteModalOpen(true);
  }

  async function handleSave(league) {
    try {
      await saveLeague(league);

      setOpenModal(false);
    } catch (error) {
      console.error(error);
    }
  }

  async function confirmDelete() {
    try {
      await removeLeague(leagueToDelete.id);

      setDeleteModalOpen(false);
      setLeagueToDelete(null);
    } catch (error) {
      console.error(error);
    }
  }

  const filteredLeagues = leagues.filter((league) =>
    league.nome.toLowerCase().includes(search.toLowerCase())
  );

  const columns = [
    {
      key: "nome",
      label: "Nome",
      width: "28%",
    },
    {
      key: "country",
      label: "País",
      width: "22%",
      type: "custom",
      render: (row) => row.country?.nome,
    },
    {
      key: "sport",
      label: "Esporte",
      width: "22%",
      type: "custom",
      render: (row) => row.sport?.nome,
    },
    {
      key: "ativo",
      label: "Status",
      width: "15%",
      align: "center",
      type: "status",
    },
  ];

  return (
    <>
      <EntityPage
        title="Ligas"
        subtitle="Gerencie as ligas cadastradas."
        buttonLabel="Nova Liga"
        search={search}
        setSearch={setSearch}
        searchPlaceholder="Pesquisar liga..."
        columns={columns}
        rows={filteredLeagues}
        loading={loading && !leagues.length}
        refreshing={loading && leagues.length > 0}
        loadingLabel="Carregando ligas..."
        error={error}
        errorTitle="Não foi possível carregar as ligas."
        onRetry={reload}
        onCreate={handleCreate}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      <LeagueModal
        open={openModal}
        league={selectedLeague}
        onClose={() => setOpenModal(false)}
        onSave={handleSave}
      />

      <EntityDeleteModal
        open={deleteModalOpen}
        item={leagueToDelete}
        title="Excluir Liga"
        message={`Tem certeza que deseja excluir a liga "${leagueToDelete?.nome}"?`}
        onClose={() => {
          setDeleteModalOpen(false);
          setLeagueToDelete(null);
        }}
        onConfirm={confirmDelete}
      />
    </>
  );
}
