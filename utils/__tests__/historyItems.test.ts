import { getHistoryItems } from '../historyItems';
import { FoodEntry } from '@/types';

const entry = (overrides: Partial<FoodEntry> = {}): FoodEntry => ({
  id: '1',
  date: '2026-10-01',
  name: 'Chicken breast',
  calories: 165,
  protein: 31,
  carbs: 0,
  fat: 3.6,
  quantity: 100,
  caloriesPer100: 165,
  proteinPer100: 31,
  carbsPer100: 0,
  fatPer100: 3.6,
  timestamp: 1000,
  ...overrides,
});

const ids = (entries: FoodEntry[]) => getHistoryItems(entries).map(e => e.id);

describe('getHistoryItems', () => {
  it('keeps the most recent of copies that round to the same per-100 values', () => {
    const entries = [
      entry({ id: 'old', timestamp: 1000, caloriesPer100: 165 }),
      entry({ id: 'new', timestamp: 3000, caloriesPer100: 165.3, proteinPer100: 30.96 }),
      entry({ id: 'middle', timestamp: 2000, caloriesPer100: 164.6, fatPer100: 3.6001 }),
    ];

    expect(ids(entries)).toEqual(['new']);
  });

  it('merges the same food logged in different quantities', () => {
    const entries = [
      entry({ id: 'small', timestamp: 1000 }),
      entry({ id: 'large', timestamp: 2000, quantity: 250, calories: 413, protein: 77.5, fat: 9 }),
    ];

    expect(ids(entries)).toEqual(['large']);
  });

  it.each<[string, Partial<FoodEntry>]>([
    ['name', { name: 'Chicken thigh' }],
    ['calories', { caloriesPer100: 166 }],
    ['protein', { proteinPer100: 31.1 }],
    ['carbs', { carbsPer100: 0.1 }],
    ['fat', { fatPer100: 3.7 }],
  ])('keeps foods apart that differ in %s', (_, difference) => {
    const entries = [entry({ id: 'a' }), entry({ id: 'b', ...difference })];

    expect(ids(entries)).toHaveLength(2);
  });

  it('ignores letter case and surrounding spaces in names', () => {
    const entries = [
      entry({ id: 'a', timestamp: 1000 }),
      entry({ id: 'b', timestamp: 2000, name: ' chicken Breast ' }),
    ];

    expect(ids(entries)).toEqual(['b']);
  });

  it('treats a missing macro as zero', () => {
    const entries = [
      entry({ id: 'a', timestamp: 1000, carbsPer100: undefined }),
      entry({ id: 'b', timestamp: 2000, carbsPer100: 0 }),
    ];

    expect(ids(entries)).toEqual(['b']);
  });

  it('compares totals for old entries that have no quantity', () => {
    const legacy = {
      quantity: undefined,
      caloriesPer100: undefined,
      proteinPer100: undefined,
      carbsPer100: undefined,
      fatPer100: undefined,
    } as unknown as Partial<FoodEntry>;
    const entries = [
      entry({ ...legacy, id: 'legacy', timestamp: 1000 }),
      entry({ ...legacy, id: 'other', timestamp: 2000, calories: 300 }),
      entry({ id: 'current', timestamp: 3000 }),
    ];

    expect(ids(entries)).toEqual(['current', 'other']);
  });

  it('lists foods newest first without changing the journal', () => {
    const entries = [
      entry({ id: 'chicken', timestamp: 1000, caloriesPer100: 164.6 }),
      entry({ id: 'rice', timestamp: 2000, name: 'Rice' }),
    ];
    const before = JSON.parse(JSON.stringify(entries));

    expect(ids(entries)).toEqual(['rice', 'chicken']);
    expect(entries).toEqual(before);
  });
});
