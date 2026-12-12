import foodDataUS from '../food-databases/minimal_curated_food_data_US.json';
import foodDataPT from '../food-databases/minimal_curated_food_data_PT.json';
import foodDataIT from '../food-databases/minimal_curated_food_data_IT.json';
import { FoodDatabase } from '@/types';
import { foldText } from '@/utils/foldText';

export interface OfflineFoodItem {
  description: string;
  protein: number;
  fat: number;
  carb: number;
  energy: number;
}

const FOOD_DATABASES = {
  US: foodDataUS,
  PT: foodDataPT,
  IT: foodDataIT,
};

/**
 * Get the appropriate food database based on selection
 */
function getFoodDatabase(database: FoodDatabase) {
  return FOOD_DATABASES[database] ?? foodDataUS;
}

/**
 * Search the offline food database
 * Returns foods that match the search query
 */
export function searchOfflineFoods(query: string, database: FoodDatabase = 'US'): OfflineFoodItem[] {
  if (!query || query.trim().length < 2) {
    return [];
  }

  const foodData = getFoodDatabase(database);
  const searchTerm = foldText(query.trim());
  const words = searchTerm.split(/\s+/);

  // Filter foods that match the search criteria, ignoring case and accents
  const results = foodData.Foods.map((food) => ({ food, text: foldText(food.description) }))
    .filter(({ text }) => words.every((word) => text.includes(word)));

  // Sort results by relevance
  // Exact matches first, then starts with, then contains
  results.sort((a, b) => {
    // Exact match
    if (a.text === searchTerm) return -1;
    if (b.text === searchTerm) return 1;

    // Starts with search term
    if (a.text.startsWith(searchTerm) && !b.text.startsWith(searchTerm)) return -1;
    if (!a.text.startsWith(searchTerm) && b.text.startsWith(searchTerm)) return 1;

    // Alphabetical for remaining
    return a.text.localeCompare(b.text);
  });

  return results.slice(0, 50).map(({ food }) => food); // Limit to 50 results
}

/**
 * Get all foods (for browsing)
 */
export function getAllFoods(database: FoodDatabase = 'US', limit: number = 100): OfflineFoodItem[] {
  const foodData = getFoodDatabase(database);
  return foodData.Foods.slice(0, limit);
}
