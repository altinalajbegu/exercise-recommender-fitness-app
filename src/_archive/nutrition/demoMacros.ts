import type { MealEstimate } from './anthropicClient';

/**
 * DEMO MODE — keyword-matches user input to a realistic example
 * ==============================================================
 *
 * Used when the user hasn't set an Anthropic API key. Instead of
 * returning the same chicken+rice every time, we match keywords in
 * what they typed to pick a contextually appropriate example. Makes
 * the demo feel substantially more like the real AI feature, even
 * though it's just pattern matching.
 *
 * Matching is keyword-based, case-insensitive. Falls through to a
 * generic "balanced meal" if no keywords match.
 *
 * Three example categories:
 *   1. Breakfast (eggs, oatmeal, toast keywords)
 *   2. Dessert (ice cream, cake, cookie keywords)
 *   3. Lunch/dinner (chicken+rice fallback)
 *
 * Note in each response calls out demo mode and points to settings.
 */

const DEMO_NOTE = 'Demo response — set an API key in settings for real estimates';

const BREAKFAST: MealEstimate = {
  caloriesKcal: 385,
  proteinG: 22,
  carbsG: 32,
  fatG: 18,
  foodItems: ['scrambled eggs (2)', 'whole wheat toast', 'butter', 'orange juice (small)'],
  suggestedCategory: 'breakfast',
  notes: DEMO_NOTE,
};

const DESSERT: MealEstimate = {
  caloriesKcal: 320,
  proteinG: 5,
  carbsG: 38,
  fatG: 16,
  foodItems: ['vanilla ice cream (1 cup)', 'chocolate syrup'],
  suggestedCategory: 'snack',
  notes: DEMO_NOTE,
};

const LUNCH_DINNER: MealEstimate = {
  caloriesKcal: 595,
  proteinG: 50,
  carbsG: 75,
  fatG: 10,
  foodItems: ['grilled chicken breast (6oz)', 'white rice (1.5 cups)', 'steamed broccoli'],
  suggestedCategory: 'lunch',
  notes: DEMO_NOTE,
};

// Keyword sets — lower-case, partial-match against the user description.
// Ordering matters: dessert is checked before breakfast because some
// breakfast-y words (e.g., "pancake") could also be dessert-y, and
// dessert is the more specific intent.
const DESSERT_KEYWORDS = [
  'ice cream',
  'cake',
  'cookie',
  'brownie',
  'pie',
  'donut',
  'doughnut',
  'candy',
  'chocolate',
  'pudding',
  'pastry',
  'cheesecake',
];

const BREAKFAST_KEYWORDS = [
  'egg',
  'oatmeal',
  'oats',
  'toast',
  'pancake',
  'waffle',
  'cereal',
  'bagel',
  'yogurt',
  'granola',
  'french toast',
  'bacon',
  'sausage',
];

/**
 * Pick a demo response based on user input. Always returns a fresh
 * copy (no shared mutable state).
 */
export async function demoEstimate(description: string = ''): Promise<MealEstimate> {
  // Realistic latency for a single Haiku call. Without this, the
  // demo feels janky — instant response with no loading state.
  await new Promise((res) => setTimeout(res, 800));

  const lower = description.toLowerCase();

  // Dessert checked first — more specific intent than breakfast.
  for (const kw of DESSERT_KEYWORDS) {
    if (lower.includes(kw)) return { ...DESSERT };
  }
  for (const kw of BREAKFAST_KEYWORDS) {
    if (lower.includes(kw)) return { ...BREAKFAST };
  }
  return { ...LUNCH_DINNER };
}
