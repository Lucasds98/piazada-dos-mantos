import { useState } from "react";

import useTeams from "../../../hooks/useTeams";

import TeamModal from "./TeamModal";

import { EntityDeleteModal, EntityPage } from "../../../components/Entity";

export default function Teams() {
  const { teams, loading, saveTeam, removeTeam } = useTeams();

  const [search, setSearch] = useState("");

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

  const filteredTeams = teams.filter((team) =>
    team.nome.toLowerCase().includes(search.toLowerCase())
  );

  const columns = [
    {
      key: "nome",
      label: "Nome",
      width: "28%",
    },
    {
      key: "league",
      label: "Liga",
      width: "22%",
      type: "custom",
      render: (row) => row.league?.nome,
    },
    {
      key: "country",
      label: "País",
      width: "22%",
      type: "custom",
      render: (row) => row.country?.nome,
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
        title="Times"
        subtitle="Gerencie os times cadastrados."
        buttonLabel="Novo Time"
        search={search}
        setSearch={setSearch}
        searchPlaceholder="Pesquisar time..."
        columns={columns}
        rows={filteredTeams}
        loading={loading}
        onCreate={handleCreate}
        onEdit={handleEdit}
        onDelete={handleDelete}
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
