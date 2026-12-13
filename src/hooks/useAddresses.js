import { useCallback, useEffect, useState } from "react";

import {
  createAddress,
  deleteAddress,
  getAddresses,
  updateAddress,
} from "../api/addresses";
import { toAddressPayload } from "../mappers/address.mapper";

/**
 * Endereços do usuário autenticado. Toda alteração recarrega a lista:
 * o backend pode mudar o principal de outros endereços.
 * Erros de gravação são lançados para quem chamou (toast na tela).
 */
export default function useAddresses() {
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAddresses = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getAddresses();

      setAddresses(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  // Cria (sem `original`) ou atualiza (com o endereço original)
  async function saveAddress(values, original = null) {
    const payload = toAddressPayload(values, original);

    const saved = original
      ? await updateAddress(original.id, payload)
      : await createAddress(payload);

    await loadAddresses();

    return saved;
  }

  async function removeAddress(id) {
    await deleteAddress(id);

    await loadAddresses();
  }

  async function setPrincipal(id) {
    await updateAddress(id, { principal: true });

    await loadAddresses();
  }

  return {
    addresses,
    loading,
    error,
    reload: loadAddresses,
    saveAddress,
    removeAddress,
    setPrincipal,
  };
}
