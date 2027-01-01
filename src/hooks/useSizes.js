import { useCallback, useEffect, useState } from "react";

import { getSizes } from "../api/sizes";
import { GRADE_ADULTO, gradeDoTamanho } from "../utils/sizeRules";

const porGradeEOrdem = (a, b) =>
  (gradeDoTamanho(a) !== GRADE_ADULTO) - (gradeDoTamanho(b) !== GRADE_ADULTO) ||
  a.ordem - b.ordem;

// Tamanhos ativos das duas grades (adulto e depois infantil), na ordem de
// exibição. A edição das grades fica em useSizeGrades.
export default function useSizes() {
  const [sizes, setSizes] = useState([]);

  // Começa carregando: sem isso a tela mostraria "nenhum tamanho" (ou ficaria
  // presa em "carregando") antes da resposta
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadSizes = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getSizes();

      setSizes(
        data.filter((size) => size.ativo !== false).sort(porGradeEOrdem)
      );
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSizes();
  }, [loadSizes]);

  return {
    sizes,
    loading,
    error,
    reload: loadSizes,
  };
}
