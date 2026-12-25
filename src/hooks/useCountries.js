import { useCallback, useEffect, useState } from "react";

import { toCountryPayload } from "../mappers/country.mapper";

import {
  getCountries,
  createCountry,
  updateCountry,
  deleteCountry,
} from "../api/countries";

export default function useCountries() {
  const [countries, setCountries] = useState([]);
  // Começa carregando: a 1ª pintura não mostra "lista vazia" antes da resposta
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadCountries = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getCountries();

      setCountries(data);
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCountries();
  }, [loadCountries]);

  async function saveCountry(country) {
    const payload = toCountryPayload(country);

    if (country.id) {
      await updateCountry(country.id, payload);
    } else {
      await createCountry(payload);
    }

    await loadCountries();
  }

  async function removeCountry(id) {
    await deleteCountry(id);

    await loadCountries();
  }

  return {
    countries,
    loading,
    error,
    reload: loadCountries,

    loadCountries,

    saveCountry,

    removeCountry,
  };
}
