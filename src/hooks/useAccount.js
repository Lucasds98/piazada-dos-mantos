import { useCallback, useEffect, useState } from "react";

import { changeMyPassword, getMyProfile, updateMyProfile } from "../api/users";
import { useAuthContext } from "../contexts/AuthContext";

/**
 * Perfil do usuário autenticado (Minha Conta). Depois de salvar os dados,
 * recarrega o usuário do AuthContext para o Header refletir o novo nome.
 */
export default function useAccount() {
  const { reloadUser } = useAuthContext();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      setProfile(await getMyProfile());
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function saveProfile(payload) {
    const updated = await updateMyProfile(payload);

    setProfile(updated);
    await reloadUser();

    return updated;
  }

  function changePassword(payload) {
    return changeMyPassword(payload);
  }

  return {
    profile,
    loading,
    error,
    reload: loadProfile,
    saveProfile,
    changePassword,
  };
}
