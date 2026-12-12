import { filterCountries, offRegionName, upgradeOffRegion } from '../offRegion';

const tags = (search: string) => filterCountries(search).map((country) => country.tag);

describe('upgradeOffRegion', () => {
  it('converts the short codes stored by earlier versions', () => {
    expect(upgradeOffRegion('US')).toBe('en:united-states');
    expect(upgradeOffRegion('PT')).toBe('en:portugal');
  });

  it('keeps current values', () => {
    expect(upgradeOffRegion('WORLD')).toBe('WORLD');
    expect(upgradeOffRegion('en:france')).toBe('en:france');
  });
});

describe('offRegionName', () => {
  it('names countries and the worldwide option', () => {
    expect(offRegionName('en:portugal')).toBe('Portugal');
    expect(offRegionName('WORLD')).toBe('Worldwide');
  });
});

describe('filterCountries', () => {
  it('ignores accents and case', () => {
    expect(tags('COTE')).toContain('en:cote-d-ivoire');
  });

  it('finds countries by their other names', () => {
    expect(tags('uk')[0]).toBe('en:united-kingdom');
    expect(tags('ivory')).toContain('en:cote-d-ivoire');
  });

  it('returns nothing for an unknown name', () => {
    expect(tags('zzzz')).toEqual([]);
  });
});
