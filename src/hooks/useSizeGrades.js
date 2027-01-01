import { useCallback, useEffect, useState } from "react";

import { getSizeGrades, updateSizeGrade } from "../api/sizes";

/** Grades de tamanhos do painel: leitura, recarga e gravação. */
export default function useSizeGrades() {
  const [grades, setGrades] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadGrades = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      setGrades(await getSizeGrades());
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGrades();
  }, [loadGrades]);

  const trocar = (nova) =>
    setGrades((atuais) =>
      atuais.map((item) => (item.grade === nova.grade ? nova : item))
    );

  // A tela passa a refletir a resposta do backend (ids novos e versão)
  async function saveGrade(grade, payload) {
    trocar(await updateSizeGrade(grade, payload));
  }

  // Só uma grade: não descarta o que está sendo editado na outra
  async function reloadGrade(grade) {
    const atuais = await getSizeGrades();

    trocar(atuais.find((item) => item.grade === grade));
  }

  return {
    grades,
    loading,
    error,
    reload: loadGrades,
    saveGrade,
    reloadGrade,
  };
}
