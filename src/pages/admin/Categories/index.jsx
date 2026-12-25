import { useState } from "react";

import useCategories from "../../../hooks/useCategories";

import CategoryModal from "./CategoryModal";

import { EntityDeleteModal, EntityPage } from "../../../components/Entity";

export default function Categories() {
  const { categories, loading, error, reload, saveCategory, removeCategory } =
    useCategories();

  const [search, setSearch] = useState("");

  const [openModal, setOpenModal] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [categoryToDelete, setCategoryToDelete] = useState(null);

  function handleCreate() {
    setSelectedCategory(null);
    setOpenModal(true);
  }

  function handleEdit(category) {
    setSelectedCategory(category);
    setOpenModal(true);
  }

  function handleDelete(category) {
    setCategoryToDelete(category);
    setDeleteModalOpen(true);
  }

  async function handleSave(category) {
    try {
      await saveCategory(category);

      setOpenModal(false);
    } catch (error) {
      console.error(error);
    }
  }

  async function confirmDelete() {
    try {
      await removeCategory(categoryToDelete.id);

      setDeleteModalOpen(false);
      setCategoryToDelete(null);
    } catch (error) {
      console.error(error);
    }
  }

  const filteredCategories = categories.filter((category) =>
    category.nome.toLowerCase().includes(search.toLowerCase())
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
        title="Categorias"
        subtitle="Gerencie as categorias cadastradas."
        buttonLabel="Nova Categoria"
        search={search}
        setSearch={setSearch}
        searchPlaceholder="Pesquisar categoria..."
        columns={columns}
        rows={filteredCategories}
        loading={loading && !categories.length}
        refreshing={loading && categories.length > 0}
        loadingLabel="Carregando categorias..."
        error={error}
        errorTitle="Não foi possível carregar as categorias."
        onRetry={reload}
        onCreate={handleCreate}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      <CategoryModal
        open={openModal}
        category={selectedCategory}
        onClose={() => setOpenModal(false)}
        onSave={handleSave}
      />

      <EntityDeleteModal
        open={deleteModalOpen}
        item={categoryToDelete}
        title="Excluir Categoria"
        message={`Tem certeza que deseja excluir a categoria "${categoryToDelete?.nome}"?`}
        onClose={() => {
          setDeleteModalOpen(false);
          setCategoryToDelete(null);
        }}
        onConfirm={confirmDelete}
      />
    </>
  );
}
