import { useState } from "react";

import useBrands from "../../../hooks/useBrands";

import BrandModal from "./BrandModal";

import { EntityDeleteModal, EntityPage } from "../../../components/Entity";

export default function Brands() {
  const { brands, loading, error, reload, saveBrand, removeBrand } =
    useBrands();

  const [search, setSearch] = useState("");

  const [openModal, setOpenModal] = useState(false);

  const [selectedBrand, setSelectedBrand] = useState(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [brandToDelete, setBrandToDelete] = useState(null);

  function handleCreate() {
    setSelectedBrand(null);
    setOpenModal(true);
  }

  function handleEdit(brand) {
    setSelectedBrand(brand);
    setOpenModal(true);
  }

  function handleDelete(brand) {
    setBrandToDelete(brand);
    setDeleteModalOpen(true);
  }

  async function handleSave(brand) {
    try {
      await saveBrand(brand);

      setOpenModal(false);
    } catch (error) {
      console.error(error);
    }
  }

  async function confirmDelete() {
    try {
      await removeBrand(brandToDelete.id);

      setDeleteModalOpen(false);
      setBrandToDelete(null);
    } catch (error) {
      console.error(error);
    }
  }

  const filteredBrands = brands.filter((brand) =>
    brand.nome.toLowerCase().includes(search.toLowerCase())
  );

  const columns = [
    {
      key: "nome",
      label: "Nome",
      width: "40%",
    },
    {
      key: "slug",
      label: "Slug",
      width: "30%",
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
        title="Marcas"
        subtitle="Gerencie as marcas cadastradas."
        buttonLabel="Nova Marca"
        search={search}
        setSearch={setSearch}
        searchPlaceholder="Pesquisar marca..."
        columns={columns}
        rows={filteredBrands}
        loading={loading && !brands.length}
        refreshing={loading && brands.length > 0}
        loadingLabel="Carregando marcas..."
        error={error}
        errorTitle="Não foi possível carregar as marcas."
        onRetry={reload}
        onCreate={handleCreate}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      <BrandModal
        open={openModal}
        brand={selectedBrand}
        onClose={() => setOpenModal(false)}
        onSave={handleSave}
      />

      <EntityDeleteModal
        open={deleteModalOpen}
        item={brandToDelete}
        title="Excluir Marca"
        message={`Tem certeza que deseja excluir a marca "${brandToDelete?.nome}"?`}
        onClose={() => {
          setDeleteModalOpen(false);
          setBrandToDelete(null);
        }}
        onConfirm={confirmDelete}
      />
    </>
  );
}
