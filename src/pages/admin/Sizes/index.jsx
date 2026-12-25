import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { FiInfo } from "react-icons/fi";

import useSizes from "../../../hooks/useSizes";
import getApiErrorMessage from "../../../utils/getApiErrorMessage";
import { ORDEM_MAXIMA_NORMAL, isSpecialSize } from "../../../utils/sizeRules";

import SizeModal from "./SizeModal";
import SpecialSizePrice from "./SpecialSizePrice";

import {
  EntityDeleteModal,
  EntityPage,
  EntityStatus,
  EntityTable,
} from "../../../components/Entity";
import { Badge, EmptyState } from "../../../components/Ui";

import "./Sizes.css";

function SizeRuleNotice() {
  return (
    <div className="sizes-regra" role="note">
      <FiInfo aria-hidden="true" />

      <div className="sizes-regra__texto">
        <p>
          A <strong>posição na grade (ordem)</strong> define a sequência dos
          tamanhos e o preço; ela não é a numeração do tamanho. Até a posição{" "}
          {ORDEM_MAXIMA_NORMAL} o tamanho é <strong>normal</strong>. Acima de{" "}
          {ORDEM_MAXIMA_NORMAL} ele é <strong>especial</strong> e recebe o
          adicional de &quot;Tamanho especial&quot;, definido em{" "}
          <Link to="/admin/settings">Configurações</Link>.
        </p>

        <SpecialSizePrice />
      </div>
    </div>
  );
}

export default function Sizes() {
  const { sizes, loading, error, reload, saveSize, setSizeActive, removeSize } =
    useSizes({ incluirInativos: true });

  const [search, setSearch] = useState("");

  const [openModal, setOpenModal] = useState(false);
  const [selectedSize, setSelectedSize] = useState(null);

  const [sizeToDelete, setSizeToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [togglingId, setTogglingId] = useState(null);

  function handleCreate() {
    setSelectedSize(null);
    setOpenModal(true);
  }

  function handleEdit(size) {
    setSelectedSize(size);
    setOpenModal(true);
  }

  // Falha mantém o modal aberto com o que foi digitado
  async function handleSave(size) {
    try {
      await saveSize(size);

      setOpenModal(false);
      toast.success(
        size.id
          ? `Tamanho ${size.nome} atualizado.`
          : `Tamanho ${size.nome} cadastrado.`
      );
    } catch (err) {
      console.error(err);

      toast.error(
        getApiErrorMessage(err, "Não foi possível salvar o tamanho.")
      );
    }
  }

  async function handleToggle(size) {
    const ativo = size.ativo === false;

    setTogglingId(size.id);

    try {
      await setSizeActive(size.id, ativo);

      toast.success(
        ativo
          ? `Tamanho ${size.nome} ativado.`
          : `Tamanho ${size.nome} desativado.`
      );
    } catch (err) {
      console.error(err);

      toast.error(
        getApiErrorMessage(
          err,
          ativo
            ? "Não foi possível ativar o tamanho."
            : "Não foi possível desativar o tamanho."
        )
      );
    } finally {
      setTogglingId(null);
    }
  }

  function closeDelete() {
    setSizeToDelete(null);
  }

  // Tamanho usado em alguma versão de produto: o backend recusa (409)
  async function confirmDelete() {
    const size = sizeToDelete;

    setDeleting(true);

    try {
      await removeSize(size.id);

      toast.success(`Tamanho ${size.nome} excluído.`);
    } catch (err) {
      console.error(err);

      const mensagem = getApiErrorMessage(
        err,
        "Não foi possível excluir o tamanho."
      );

      toast.error(
        err?.response?.status === 409
          ? `${mensagem} Desative-o para deixar de oferecê-lo.`
          : mensagem
      );
    } finally {
      setDeleting(false);
      closeDelete();
    }
  }

  const termo = search.trim().toLowerCase();

  const filteredSizes = sizes.filter((size) =>
    [size.nome, size.slug, size.codigoFornecedor].some((value) =>
      String(value ?? "")
        .toLowerCase()
        .includes(termo)
    )
  );

  const columns = [
    {
      key: "nome",
      label: "Tamanho",
      width: "16%",
      type: "custom",
      render: (size) => <strong className="sizes-nome">{size.nome}</strong>,
    },
    {
      key: "ordem",
      label: "Posição (ordem)",
      width: "14%",
      align: "center",
    },
    {
      key: "tipo",
      label: "Tipo",
      width: "26%",
      type: "custom",
      render: (size) =>
        isSpecialSize(size) ? (
          <span className="sizes-tipo">
            <Badge color="warning" size="sm">
              Especial
            </Badge>
            <small>com adicional</small>
          </span>
        ) : (
          <span className="sizes-tipo">
            <Badge color="secondary" size="sm">
              Normal
            </Badge>
          </span>
        ),
    },
    {
      key: "codigoFornecedor",
      label: "Cód. fornecedor",
      width: "16%",
      type: "custom",
      render: (size) => size.codigoFornecedor || "-",
    },
    {
      key: "ativo",
      label: "Status",
      width: "20%",
      align: "center",
      type: "custom",
      render: (size) => (
        <span className="sizes-status">
          <EntityStatus active={size.ativo !== false} />

          <button
            type="button"
            className="sizes-toggle"
            disabled={togglingId === size.id}
            aria-label={
              size.ativo === false
                ? `Ativar o tamanho ${size.nome}`
                : `Desativar o tamanho ${size.nome}`
            }
            onClick={() => handleToggle(size)}
          >
            {size.ativo === false ? "Ativar" : "Desativar"}
          </button>
        </span>
      ),
    },
  ];

  const primeiraCarga = loading && !sizes.length;

  const vazio = !loading && !sizes.length;

  return (
    <>
      <EntityPage
        title="Tamanhos"
        subtitle="Gerencie a grade de tamanhos oferecida nos produtos."
        buttonLabel="Novo Tamanho"
        search={search}
        setSearch={setSearch}
        searchPlaceholder="Pesquisar tamanho..."
        error={error}
        errorTitle="Não foi possível carregar os tamanhos."
        onRetry={reload}
        onCreate={handleCreate}
        content={
          <>
            <SizeRuleNotice />

            {vazio ? (
              <EmptyState
                title="Nenhum tamanho cadastrado."
                description="Cadastre a grade da loja (ex.: P, M, G, GG, 2XL, 3XL, 4XL) para oferecer tamanhos nos produtos."
              />
            ) : (
              <EntityTable
                columns={columns}
                rows={filteredSizes}
                loading={primeiraCarga}
                refreshing={loading && sizes.length > 0}
                loadingLabel="Carregando tamanhos..."
                onEdit={handleEdit}
                onDelete={setSizeToDelete}
              />
            )}
          </>
        }
      />

      <SizeModal
        open={openModal}
        size={selectedSize}
        sizes={sizes}
        onClose={() => setOpenModal(false)}
        onSave={handleSave}
      />

      <EntityDeleteModal
        open={Boolean(sizeToDelete)}
        item={sizeToDelete}
        title="Excluir Tamanho"
        message={`Tem certeza que deseja excluir o tamanho "${sizeToDelete?.nome}"? Tamanhos já usados em produtos não podem ser excluídos; nesse caso, desative-os.`}
        loading={deleting}
        onClose={closeDelete}
        onConfirm={confirmDelete}
      />
    </>
  );
}
