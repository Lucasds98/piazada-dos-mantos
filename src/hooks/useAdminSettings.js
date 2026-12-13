import { useCallback, useEffect, useState } from "react";

import { getAdminSettings, updateAdminSettings } from "../api/adminSettings";

/** Configurações comerciais do admin: leitura, recarga e gravação. */
export default function useAdminSettings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      setSettings(await getAdminSettings());
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  // A tela passa a refletir a resposta do backend (inclui a nova versão)
  async function saveSettings(changes) {
    const updated = await updateAdminSettings({
      ...changes,
      versao: settings.versao,
    });

    setSettings(updated);

    return updated;
  }

  return {
    settings,
    loading,
    error,
    reload: loadSettings,
    saveSettings,
  };
}
