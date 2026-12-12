/**
 * The food journal as a list of distinct foods, for history search.
 */

import { FoodEntry } from '@/types';
import { formatCalories, formatMacro } from '@/utils/nutritionCalculator';

/**
 * Entries with the same key are the same food: same name and same per-100g
 * values once rounded the way the add-food form shows them.
 */
const historyKey = (entry: FoodEntry): string => {
  // Entries from before quantities were stored only have totals, which the
  // journal treats as per-100g values
  const [calories, ...macros] = entry.quantity
    ? [entry.caloriesPer100, entry.proteinPer100, entry.carbsPer100, entry.fatPer100]
    : [entry.calories, entry.protein, entry.carbs, entry.fat];

  return JSON.stringify([
    (entry.name || '').trim().toLowerCase(),
    formatCalories(calories),
    // A missing macro and a zero one are the same: editing an entry stores 0
    ...macros.map(macro => formatMacro(macro || 0)),
  ]);
};

/**
 * One entry per food, the most recently eaten one, newest first.
 * The entries passed in are not modified.
 */
export const getHistoryItems = (entries: FoodEntry[]): FoodEntry[] => {
  const latest = new Map<string, FoodEntry>();

  for (const entry of entries) {
    const key = historyKey(entry);
    const kept = latest.get(key);
    if (!kept || entry.timestamp > kept.timestamp) {
      latest.set(key, entry);
    }
  }

  return Array.from(latest.values()).sort((a, b) => b.timestamp - a.timestamp);
};
