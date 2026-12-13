import { useMemo } from "react";

import useBrands from "../useBrands";
import useCategories from "../useCategories";
import useCountries from "../useCountries";
import useSports from "../useSports";
import useTeams from "../useTeams";
import useLeagues from "../useLeague";

export default function useProductOptions({
  countryId = null,
  leagueId = null,
} = {}) {
  const { brands } = useBrands();

  const { categories } = useCategories();

  const { sports } = useSports();

  const { countries } = useCountries();

  const { leagues } = useLeagues();

  const { teams } = useTeams();

  function toOptions(items = []) {
    return items.map((item) => ({
      value: item.id,
      label: item.nome,
    }));
  }

  const brandOptions = useMemo(() => toOptions(brands), [brands]);

  const categoryOptions = useMemo(() => toOptions(categories), [categories]);

  const sportOptions = useMemo(() => toOptions(sports), [sports]);

  const countryOptions = useMemo(() => toOptions(countries), [countries]);

  const leagueOptions = useMemo(() => {
    const filtered = countryId
      ? leagues.filter((league) => league.countryId === Number(countryId))
      : leagues;

    return toOptions(filtered);
  }, [countryId, leagues]);

  const teamOptions = useMemo(() => {
    const filtered = leagueId
      ? teams.filter((team) => team.leagueId === Number(leagueId))
      : teams;

    return toOptions(filtered);
  }, [leagueId, teams]);

  return {
    brandOptions,
    categoryOptions,
    sportOptions,
    countryOptions,
    leagueOptions,
    teamOptions,
  };
}
