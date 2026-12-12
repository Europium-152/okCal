import { importLoggedWeight, importLoggedFood, exportLoggedFood } from '../exportImportService';
import { getHistoryItems } from '@/utils/historyItems';
import { calculateNutrition } from '@/utils/nutritionCalculator';
import { FoodEntry } from '@/types';
import {
  getWeightEntries,
  getFoodEntries,
  saveWeightEntry,
  saveWeightEntries,
  saveFoodEntries,
  getAppSettings,
} from '@/utils/storage';

jest.mock('@/utils/storage', () => ({
  getWeightEntries: jest.fn(),
  getFoodEntries: jest.fn(),
  saveWeightEntry: jest.fn(),
  saveWeightEntries: jest.fn(),
  saveFoodEntry: jest.fn(),
  saveFoodEntries: jest.fn(),
  getAppSettings: jest.fn(),
}));

const weightCsv = 'Date,Weight (lbs)\n2024-03-01,180\n2024-03-02,181\n2024-03-03,182';
const foodCsv =
  'Date,Timestamp,Name,Quantity,Calories,Protein,Carbs,Fat\n' +
  '2024-03-01,2024-03-01T08:00:00Z,Oats,50,190,6.5,33,3.5\n' +
  '2024-03-01,2024-03-01T12:00:00Z,Rice,100,130,2.7,28,0.3\n' +
  '2024-03-02,2024-03-02T12:00:00Z,Rice,100,130,2.7,28,0.3';

const weight = (id: string, date: string) => ({ id, date, weight: 170, timestamp: 0 });
const food = (id: string, date: string) => ({
  id, date, name: 'Old', quantity: 100, calories: 1, caloriesPer100: 1, timestamp: 0,
});

describe('exportImportService import results', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getAppSettings as jest.Mock).mockResolvedValue({});
  });

  describe('importLoggedWeight', () => {
    beforeEach(() => {
      (getWeightEntries as jest.Mock).mockResolvedValue([
        weight('a', '2024-03-01'),
        weight('b', '2024-03-02'),
        weight('c', '2024-02-01'),
      ]);
    });

    it('reports overwritten entries as replaced, not skipped', async () => {
      const result = await importLoggedWeight(weightCsv, true);

      expect(result).toMatchObject({ success: true, entriesAdded: 3, entriesReplaced: 2, entriesSkipped: 0 });
      const saved = (saveWeightEntries as jest.Mock).mock.calls[0][0];
      expect(saved.map((e: any) => e.date).sort()).toEqual([
        '2024-02-01', '2024-03-01', '2024-03-02', '2024-03-03',
      ]);
    });

    it('reports entries for existing dates as skipped when not overwriting', async () => {
      const result = await importLoggedWeight(weightCsv, false);

      expect(result).toMatchObject({ success: true, entriesAdded: 1, entriesReplaced: 0, entriesSkipped: 2 });
      expect(saveWeightEntry).toHaveBeenCalledTimes(1);
    });
  });

  describe('importLoggedFood', () => {
    beforeEach(() => {
      (getFoodEntries as jest.Mock).mockResolvedValue([
        food('a', '2024-03-01'),
        food('b', '2024-03-01'),
        food('c', '2024-02-01'),
      ]);
    });

    it('reports overwritten entries as replaced, not skipped', async () => {
      const result = await importLoggedFood(foodCsv, true);

      expect(result).toMatchObject({ success: true, entriesAdded: 3, entriesReplaced: 2, entriesSkipped: 0 });
    });

    it('adds every entry without skipping when not overwriting', async () => {
      const result = await importLoggedFood(foodCsv, false);

      expect(result).toMatchObject({ success: true, entriesAdded: 3, entriesReplaced: 0, entriesSkipped: 0 });
      expect((saveFoodEntries as jest.Mock).mock.calls[0][0]).toHaveLength(6);
    });
  });
});

describe('food CSV round trip', () => {
  const chicken = { calories: 165, protein: 31, carbs: 0, fat: 3.6 };

  const logged = (quantity: number, per100 = chicken): FoodEntry => ({
    id: `${quantity}`,
    date: '2026-10-01',
    name: 'Chicken, grilled',
    quantity,
    ...calculateNutrition(per100, quantity),
    caloriesPer100: per100.calories,
    proteinPer100: per100.protein,
    carbsPer100: per100.carbs,
    fatPer100: per100.fat,
    timestamp: Date.UTC(2026, 9, 1, 12) + quantity,
  });

  const exportCsv = async (entries: FoodEntry[]) => {
    (getFoodEntries as jest.Mock).mockResolvedValue(entries);
    return (await exportLoggedFood()).csvContent!;
  };

  const importCsv = async (csv: string): Promise<FoodEntry[]> => {
    (getFoodEntries as jest.Mock).mockResolvedValue([]);
    await importLoggedFood(csv);
    return (saveFoodEntries as jest.Mock).mock.calls[0][0];
  };

  const per100 = (e: FoodEntry) => [e.caloriesPer100, e.proteinPer100, e.carbsPer100, e.fatPer100];

  beforeEach(() => jest.clearAllMocks());

  it('keeps per-100 values whatever the portion size', async () => {
    const exact = { calories: 318.57142857142856, protein: 7.2857142857, carbs: 12.345, fat: 0.04 };
    const entries = [logged(7, exact), logged(30), logged(45)];

    const imported = await importCsv(await exportCsv(entries));

    expect(imported.map(per100)).toEqual(entries.map(per100));
    expect(imported.map(e => e.calories)).toEqual(entries.map(e => e.calories));
    expect(getHistoryItems(imported.slice(1))).toHaveLength(1);
  });

  it('keeps per-100 values that were rounded before the total was', async () => {
    // As logged by earlier versions: 250g of 164.6 kcal/100g, per-100 stored as 165
    const entry = { ...logged(250), calories: 412 };

    const [imported] = await importCsv(await exportCsv([entry]));

    expect(imported.caloriesPer100).toBe(165);
  });

  it('recalculates from a total that was edited in the file', async () => {
    const csv = (await exportCsv([logged(200)])).replace(',200,330,', ',200,400,');

    const [imported] = await importCsv(csv);

    expect(imported.caloriesPer100).toBe(200);
    expect(imported.proteinPer100).toBe(31);
  });

  it('recalculates from the totals when the weight was edited', async () => {
    const csv = (await exportCsv([logged(200)])).replace(',200,330,', ',100,330,');

    const [imported] = await importCsv(csv);

    expect(per100(imported).slice(0, 3)).toEqual([330, 62, 0]);
    expect(imported.fatPer100).toBeCloseTo(7.2, 10);
  });

  it('accepts Windows line endings', async () => {
    const csv = (await exportCsv([logged(30), logged(45)])).replace(/\n/g, '\r\n');

    const imported = await importCsv(csv);

    expect(imported.map(per100)).toEqual([per100(logged(30)), per100(logged(45))]);
  });

  it('still derives per-100 values from files without the columns', async () => {
    const csv =
      'Date,Timestamp,Food Name,Total Weight (g),Calories (kcal),Protein (g),Carbs (g),Fat (g)\n' +
      '2026-10-01,2026-10-01T12:00:00Z,Chicken,30,50,9.3,0,1.1';

    const [imported] = await importCsv(csv);

    expect(imported.caloriesPer100).toBeCloseTo(166.67, 2);
    expect(imported.proteinPer100).toBeCloseTo(31, 5);
  });
});
