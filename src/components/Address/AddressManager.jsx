import { useEffect, useState } from "react";
import toast from "react-hot-toast";

import { Button, EmptyState, Skeleton } from "../Ui";
import useAddresses from "../../hooks/useAddresses";
import getApiErrorMessage from "../../utils/getApiErrorMessage";

import AddressForm from "./AddressForm";
import AddressList from "./AddressList";

import "./AddressManager.css";

/**
 * Gestão de endereços do usuário: lista, cadastro, edição, exclusão e
 * endereço principal. Reutilizável no checkout (modo seleção, com
 * `selectedAddressId` + `onSelect`) e no perfil (sem seleção).
 */
export default function AddressManager({ selectedAddressId = null, onSelect }) {
  const {
    addresses,
    loading,
    error,
    reload,
    saveAddress,
    removeAddress,
    setPrincipal,
  } = useAddresses();

  // null = lista; { address: null } = novo; { address } = edição
  const [form, setForm] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const selectable = typeof onSelect === "function";

  // Seleção: se nada estiver selecionado (ou o selecionado sumiu),
  // seleciona o primeiro da lista (o principal). A cada recarga, reenvia a
  // versão atual do selecionado (ex.: CEP editado); sem endereços → null.
  useEffect(() => {
    if (!selectable || loading) return;

    if (!addresses.length) {
      if (selectedAddressId !== null) onSelect(null);
      return;
    }

    const current = addresses.find(
      (address) => address.id === selectedAddressId
    );

    onSelect(current ?? addresses[0]);
  }, [selectable, loading, addresses, selectedAddressId, onSelect]);

  async function handleSubmit(values) {
    const original = form?.address ?? null;

    try {
      setSubmitting(true);

      const saved = await saveAddress(values, original);

      toast.success(original ? "Endereço atualizado." : "Endereço cadastrado.");
      setForm(null);

      // No modo seleção, o endereço recém-cadastrado já fica selecionado
      if (selectable && !original && saved?.id) onSelect(saved);
    } catch (err) {
      console.error(err);

      // Erros de validação do DTO chegam em lista; aqui só há campos do
      // formulário, então as mensagens (CPF/CEP/telefone inválido) são
      // amigáveis — mesmo tratamento de MinhaConta/DadosPessoais
      const message = err?.response?.data?.message;

      toast.error(
        Array.isArray(message) && message.length
          ? message.join(" ")
          : getApiErrorMessage(
              err,
              original
                ? "Não foi possível atualizar o endereço."
                : "Não foi possível cadastrar o endereço. Verifique os dados."
            )
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function runAction(address, action, success, fallback) {
    try {
      setBusyId(address.id);

      await action();

      toast.success(success);
    } catch (err) {
      console.error(err);

      toast.error(getApiErrorMessage(err, fallback));
    } finally {
      setBusyId(null);
    }
  }

  function handleDelete(address) {
    return runAction(
      address,
      async () => {
        await removeAddress(address.id);
        setConfirmDeleteId(null);
      },
      "Endereço removido.",
      "Não foi possível remover o endereço."
    );
  }

  function handleSetPrincipal(address) {
    return runAction(
      address,
      () => setPrincipal(address.id),
      "Endereço principal atualizado.",
      "Não foi possível alterar o endereço principal."
    );
  }

  if (form) {
    return (
      <section className="address-manager" aria-label="Endereços">
        <h2 className="address-manager-title">
          {form.address ? "Editar endereço" : "Novo endereço"}
        </h2>

        <AddressForm
          address={form.address}
          submitting={submitting}
          onSubmit={handleSubmit}
          onCancel={() => setForm(null)}
        />
      </section>
    );
  }

  if (loading && !addresses.length) {
    return (
      <section className="address-manager" aria-label="Endereços" aria-busy>
        {[1, 2].map((item) => (
          <Skeleton key={item} variant="rect" height={110} radius={14} />
        ))}
      </section>
    );
  }

  if (error && !addresses.length) {
    return (
      <section className="address-manager" aria-label="Endereços">
        <EmptyState
          title="Não foi possível carregar seus endereços."
          description="Verifique sua conexão e tente novamente."
          action={<Button onClick={reload}>Tentar novamente</Button>}
        />
      </section>
    );
  }

  if (!addresses.length) {
    return (
      <section className="address-manager" aria-label="Endereços">
        <EmptyState
          title="Você ainda não tem endereços cadastrados."
          description="Cadastre um endereço para receber seus pedidos."
          action={
            <Button onClick={() => setForm({ address: null })}>
              Cadastrar endereço
            </Button>
          }
        />
      </section>
    );
  }

  return (
    <section className="address-manager" aria-label="Endereços">
      <AddressList
        addresses={addresses}
        selectedAddressId={selectedAddressId}
        onSelect={onSelect}
        onEdit={(address) => {
          setConfirmDeleteId(null);
          setForm({ address });
        }}
        onSetPrincipal={handleSetPrincipal}
        onDelete={handleDelete}
        confirmDeleteId={confirmDeleteId}
        onAskDelete={(address) => setConfirmDeleteId(address.id)}
        onCancelDelete={() => setConfirmDeleteId(null)}
        busyId={busyId}
      />

      <div className="address-manager-actions">
        <Button
          variant="outlined"
          onClick={() => {
            setConfirmDeleteId(null);
            setForm({ address: null });
          }}
        >
          Cadastrar novo endereço
        </Button>
      </div>
    </section>
  );
}
