import { useState } from "react";

import useSports from "../../../hooks/useSports";

import SportModal from "./SportModal";

import { EntityDeleteModal, EntityPage } from "../../../components/Entity";

export default function Sports() {
  const { sports, loading, error, reload, saveSport, removeSport } =
    useSports();

  const [search, setSearch] = useState("");

  const [openModal, setOpenModal] = useState(false);

  const [selectedSport, setSelectedSport] = useState(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [sportToDelete, setSportToDelete] = useState(null);

  function handleCreate() {
    setSelectedSport(null);

    setOpenModal(true);
  }

  function handleEdit(sport) {
    setSelectedSport(sport);

    setOpenModal(true);
  }

  function handleDelete(sport) {
    setSportToDelete(sport);

    setDeleteModalOpen(true);
  }

  async function handleSave(sport) {
    try {
      await saveSport(sport);

      setOpenModal(false);
    } catch (error) {
      console.error(error);
    }
  }

  async function confirmDelete() {
    try {
      await removeSport(sportToDelete.id);

      setDeleteModalOpen(false);

      setSportToDelete(null);
    } catch (error) {
      console.error(error);
    }
  }

  const filteredSports = sports.filter((sport) =>
    sport.nome.toLowerCase().includes(search.toLowerCase())
  );

  const columns = [
    {
      key: "nome",
      label: "Nome",
      width: "45%",
    },
    {
      key: "slug",
      label: "Slug",
      width: "35%",
    },
    {
      key: "ativo",
      label: "Status",
      width: "20%",
      align: "center",
      type: "status",
    },
  ];

  return (
    <>
      <EntityPage
        title="Esportes"
        subtitle="Gerencie os esportes cadastrados."
        buttonLabel="Novo Esporte"
        search={search}
        setSearch={setSearch}
        searchPlaceholder="Pesquisar esporte..."
        columns={columns}
        rows={filteredSports}
        loading={loading && !sports.length}
        refreshing={loading && sports.length > 0}
        loadingLabel="Carregando esportes..."
        error={error}
        errorTitle="Não foi possível carregar os esportes."
        onRetry={reload}
        onCreate={handleCreate}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      <SportModal
        open={openModal}
        sport={selectedSport}
        onClose={() => setOpenModal(false)}
        onSave={handleSave}
      />

      <EntityDeleteModal
        open={deleteModalOpen}
        item={sportToDelete}
        title="Excluir Esporte"
        message={`Tem certeza que deseja excluir o esporte "${sportToDelete?.nome}"?`}
        onClose={() => {
          setDeleteModalOpen(false);
          setSportToDelete(null);
        }}
        onConfirm={confirmDelete}
      />
    </>
  );
}
