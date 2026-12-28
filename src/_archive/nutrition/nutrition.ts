import { db } from './db';
import { todayDate, dateNDaysAgo } from './workout';
import type { MealEntry, Food, MealCategory } from '@/types';

/**
 * NUTRITION REPOSITORY
 *
 * Two tables: meals (per-day log entries) and foods (the user's
 * saved food library, optional — entries can be one-off too).
 *
 * Macros are EMBEDDED on each meal entry, even when it references a
 * Food. Why: if the user later edits a saved Food's macros, we don't
 * want to retroactively change historical meal logs. Each log is a
 * snapshot of what was eaten and what its macros were AT THE TIME.
 */

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${rand}`;
}

// ============================================================
// MEALS
// ============================================================

export interface MealInput {
  description: string;
  category: MealCategory;
  servings: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: MealEntry['source'];
  foodId?: string;
}

export async function logMeal(input: MealInput): Promise<MealEntry> {
  const meal: MealEntry = {
    id: makeId('meal'),
    date: todayDate(),
    loggedAt: Date.now(),
    ...input,
  };
  await db.meals.add(meal);
  return meal;
}

export async function deleteMeal(mealId: string): Promise<void> {
  await db.meals.delete(mealId);
}

export async function getMealsForDate(date: string): Promise<MealEntry[]> {
  const meals = await db.meals.where('date').equals(date).toArray();
  return meals.sort((a, b) => a.loggedAt - b.loggedAt);
}

export async function getTodayMeals(): Promise<MealEntry[]> {
  return getMealsForDate(todayDate());
}

/**
 * Daily totals for a given date. Computed by summing the meal entries.
 *
 * Why a separate function: the UI shows daily totals on every page —
 * we don't want every component recomputing the sum. Repository
 * exposes the aggregate.
 */
export interface DailyTotals {
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  mealCount: number;
}

export async function getDailyTotals(date: string): Promise<DailyTotals> {
  const meals = await getMealsForDate(date);
  return meals.reduce<DailyTotals>(
    (acc, m) => ({
      caloriesKcal: acc.caloriesKcal + m.caloriesKcal,
      proteinG: acc.proteinG + m.proteinG,
      carbsG: acc.carbsG + m.carbsG,
      fatG: acc.fatG + m.fatG,
      mealCount: acc.mealCount + 1,
    }),
    { caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0, mealCount: 0 }
  );
}

/**
 * Get totals for the past N days, returned as an array indexed by
 * day (oldest first). Used for weekly trend charts.
 */
export async function getWeeklyTotals(
  days = 7
): Promise<Array<{ date: string } & DailyTotals>> {
  const result: Array<{ date: string } & DailyTotals> = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = dateNDaysAgo(i);
    const totals = await getDailyTotals(date);
    result.push({ date, ...totals });
  }
  return result;
}

// ============================================================
// FOODS (saved library)
// ============================================================

export async function saveFood(food: Omit<Food, 'id' | 'createdAt'>): Promise<Food> {
  const f: Food = { id: makeId('food'), createdAt: Date.now(), ...food };
  await db.foods.add(f);
  return f;
}

export async function deleteFood(foodId: string): Promise<void> {
  await db.foods.delete(foodId);
}

export async function getAllFoods(): Promise<Food[]> {
  const foods = await db.foods.toArray();
  return foods.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getFood(foodId: string): Promise<Food | null> {
  const f = await db.foods.get(foodId);
  return f ?? null;
}

/**
 * Substring search over saved foods. Case-insensitive.
 *
 * For our scale (<1000 foods, mostly local) we just scan all foods.
 * If users had thousands we'd need a real fulltext index — Dexie
 * supports it via the 'addons' but it's not worth the complexity now.
 */
export async function searchFoods(query: string): Promise<Food[]> {
  const q = query.trim().toLowerCase();
  if (!q) return getAllFoods();
  const all = await db.foods.toArray();
  return all
    .filter((f) => f.name.toLowerCase().includes(q))
    .sort((a, b) => {
      // Sort: starts-with matches first, then contains, by recency
      const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return b.createdAt - a.createdAt;
    });
}
