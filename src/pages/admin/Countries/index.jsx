import { useState } from "react";

import useCountries from "../../../hooks/useCountries";

import CountryModal from "./CountryModal";

import "./country.css";
import { EntityDeleteModal, EntityPage } from "../../../components/Entity";

export default function Countries() {
  const { countries, loading, error, reload, saveCountry, removeCountry } =
    useCountries();

  const [search, setSearch] = useState("");

  const [openModal, setOpenModal] = useState(false);

  const [selectedCountry, setSelectedCountry] = useState(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [countryToDelete, setCountryToDelete] = useState(null);

  function handleCreate() {
    setSelectedCountry(null);

    setOpenModal(true);
  }

  function handleEdit(country) {
    setSelectedCountry(country);

    setOpenModal(true);
  }

  function handleDelete(country) {
    setCountryToDelete(country);

    setDeleteModalOpen(true);
  }

  async function handleSave(country) {
    try {
      await saveCountry(country);

      setOpenModal(false);
    } catch (error) {
      console.error(error);
    }
  }

  async function confirmDelete() {
    try {
      await removeCountry(countryToDelete.id);

      setDeleteModalOpen(false);

      setCountryToDelete(null);
    } catch (error) {
      console.error(error);
    }
  }

  const filteredCountries = countries.filter((country) =>
    country.nome.toLowerCase().includes(search.toLowerCase())
  );

  const columns = [
    {
      key: "nome",
      label: "Nome",
      width: "40%",
    },
    {
      key: "codigo",
      label: "Código",
      width: "15%",
      align: "center",
    },
    {
      key: "slug",
      label: "Slug",
      width: "25%",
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
        title="Países"
        subtitle="Gerencie os países cadastrados."
        buttonLabel="Novo País"
        search={search}
        setSearch={setSearch}
        searchPlaceholder="Pesquisar país..."
        columns={columns}
        rows={filteredCountries}
        loading={loading && !countries.length}
        refreshing={loading && countries.length > 0}
        loadingLabel="Carregando países..."
        error={error}
        errorTitle="Não foi possível carregar os países."
        onRetry={reload}
        onCreate={handleCreate}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      <CountryModal
        open={openModal}
        country={selectedCountry}
        onClose={() => setOpenModal(false)}
        onSave={handleSave}
      />

      <EntityDeleteModal
        open={deleteModalOpen}
        item={countryToDelete}
        title="Excluir País"
        message={`Tem certeza que deseja excluir o país "${countryToDelete?.nome}"?`}
        onClose={() => {
          setDeleteModalOpen(false);

          setCountryToDelete(null);
        }}
        onConfirm={confirmDelete}
      />
    </>
  );
}
