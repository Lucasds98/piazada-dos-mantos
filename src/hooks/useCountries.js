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
  const [loading, setLoading] = useState(false);

  const loadCountries = useCallback(async () => {
    try {
      setLoading(true);

      const data = await getCountries();

      setCountries(data);
    } catch (error) {
      console.error(error);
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

    loadCountries,

    saveCountry,

    removeCountry,
  };
}
