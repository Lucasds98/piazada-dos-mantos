import { useCallback, useEffect, useState } from "react";

import { getAdminUser, updateAdminUser } from "../api/adminUsers";

/** Detalhe de um usuário no admin + edição dos dados pessoais. */
export default function useAdminUser(id) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadUser = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      setUser(await getAdminUser(id));
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  // A tela passa a refletir a resposta do backend (inclui a nova versão)
  async function saveUser(changes) {
    const updated = await updateAdminUser(id, {
      ...changes,
      updatedAt: user.updatedAt,
    });

    setUser(updated);

    return updated;
  }

  return { user, loading, error, reload: loadUser, saveUser };
}
