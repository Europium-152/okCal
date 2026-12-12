import { OFF_COUNTRIES, OFFCountry } from '@/constants/offCountries';
import { OFFSearchRegion } from '@/types';
import { foldText } from '@/utils/foldText';

export const WORLDWIDE_REGION: OFFSearchRegion = 'WORLD';
export const DEFAULT_OFF_REGION: OFFSearchRegion = 'en:united-states';

// Earlier versions stored the two supported regions as short codes
const LEGACY_REGIONS: Record<string, OFFSearchRegion> = {
  US: 'en:united-states',
  PT: 'en:portugal',
};

export const upgradeOffRegion = (region: string): OFFSearchRegion =>
  LEGACY_REGIONS[region] ?? region;

export const offRegionName = (region: OFFSearchRegion): string => {
  if (region === WORLDWIDE_REGION) return 'Worldwide';
  return OFF_COUNTRIES.find((country) => country.tag === region)?.name ?? region;
};

/** Lower is a better match; null means no match. */
const matchRank = (country: OFFCountry, query: string): number | null => {
  const name = foldText(country.name);
  const aliases = country.aliases.map(foldText);

  if (name === query || aliases.includes(query)) return 0;
  if (name.startsWith(query)) return 1;
  if (name.split(/[\s-]+/).some((word) => word.startsWith(query))) return 2;
  if (aliases.some((alias) => alias.startsWith(query))) return 3;
  if (name.includes(query)) return 4;
  return null;
};

/** Countries matching a typed search, best matches first. */
export const filterCountries = (search: string): OFFCountry[] => {
  const query = foldText(search.trim());
  if (!query) return OFF_COUNTRIES;

  return OFF_COUNTRIES.map((country) => ({ country, rank: matchRank(country, query) }))
    .filter((match): match is { country: OFFCountry; rank: number } => match.rank !== null)
    .sort((a, b) => a.rank - b.rank) // stable, so ties stay alphabetical
    .map((match) => match.country);
};
