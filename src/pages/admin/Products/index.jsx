import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import useProducts from "../../../hooks/product/useProducts";

import { EntityPage } from "../../../components/Entity";

export default function Products() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");

  const { products, loading, error, reload, remove } = useProducts();

  const rows = useMemo(() => {
    return products.filter((product) =>
      product.nome?.toLowerCase().includes(search.toLowerCase())
    );
  }, [products, search]);

  const columns = [
    {
      key: "id",
      title: "ID",
      width: 70,
    },
    {
      key: "nome",
      title: "Produto",
    },
    {
      key: "brand.nome",
      title: "Marca",
    },
    {
      key: "category.nome",
      title: "Categoria",
    },
    {
      key: "team.nome",
      title: "Time",
    },
    {
      key: "ativo",
      title: "Status",
      render: (value) => (value ? "Ativo" : "Inativo"),
    },
  ];

  async function handleDelete(product) {
    if (!window.confirm(`Deseja remover "${product.nome}"?`)) {
      return;
    }

    try {
      await remove(product.id);
    } catch (error) {
      console.error(error);
    }
  }

  return (
    <EntityPage
      title="Produtos"
      subtitle="Gerencie todos os produtos cadastrados."
      buttonLabel="Novo Produto"
      search={search}
      setSearch={setSearch}
      searchPlaceholder="Pesquisar produto..."
      columns={columns}
      rows={rows}
      loading={loading && !products.length}
      refreshing={loading && products.length > 0}
      loadingLabel="Carregando produtos..."
      error={error}
      errorTitle="Não foi possível carregar os produtos."
      onRetry={reload}
      onCreate={() => navigate("/admin/products/new")}
      onEdit={(product) => navigate(`/admin/products/${product.id}`)}
      onDelete={handleDelete}
    />
  );
}
