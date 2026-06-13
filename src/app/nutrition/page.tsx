'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import { getProfile, computeTargets } from '@/repositories/profile';
import {
  getTodayMeals,
  getDailyTotals,
  getWeeklyTotals,
  logMeal,
  deleteMeal,
} from '@/repositories/nutrition';
import { estimateMacros, MacroEstimateError, type MealEstimate } from '@/lib/anthropicClient';
import { demoEstimate } from '@/lib/demoMacros';
import type { MealCategory } from '@/types';

const API_KEY_STORAGE = 'fit_anthropic_api_key';

/**
 * NUTRITION PAGE
 *
 * Three sections, top to bottom:
 *   1. Daily totals — what you've logged vs your targets, big numbers
 *   2. Log a meal — text input → AI estimate (or demo) → confirm → save
 *   3. Today's log — list of meals with delete
 *
 * Why text-input first: the differentiated feature is "describe what
 * you ate, get macros." A traditional food picker is hidden behind an
 * "advanced" or future-state. We want to lead with the magic.
 *
 * Demo mode: when no API key is in localStorage, the "Estimate" button
 * runs demoEstimate() instead of estimateMacros(). The user gets a
 * realistic chicken+rice response, can save it, and sees the full
 * nutrition flow without setting up Anthropic.
 */

export default function NutritionPage() {
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const data = useLiveQuery(async () => {
    const profile = await getProfile();
    if (!profile) return { profile: null };
    const targets = computeTargets(profile);
    const meals = await getTodayMeals();
    const totals = await getDailyTotals(today);
    const weekly = await getWeeklyTotals(today, 7);
    return { profile, targets, meals, totals, weekly };
  });

  if (data === undefined) {
    return <div className="text-slate-500">Loading...</div>;
  }

  if (!data.profile) {
    return <NoProfile />;
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold">Nutrition</h1>
        <p className="text-sm text-slate-500 mt-1">
          Describe what you ate. AI estimates the macros.
        </p>
      </header>

      <DailyTotalsCard
        totals={data.totals}
        targets={{
          calories: data.targets!.calorieTargetKcal,
          protein: data.targets!.proteinG,
          carbs: data.targets!.carbsG,
          fat: data.targets!.fatG,
        }}
      />

      <LogMealSection />

      <TodaysMealsList meals={data.meals} />
    </div>
  );
}

// ============================================================
// NO-PROFILE STATE
// ============================================================
function NoProfile() {
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">Nutrition</h1>
      <p className="text-slate-500">
        Set up your profile first so we can compute macro targets.
      </p>
      <Link
        href="/onboarding"
        className="inline-block px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm"
      >
        Go to onboarding →
      </Link>
    </div>
  );
}

// ============================================================
// DAILY TOTALS — calories + macros vs targets
// ============================================================
function DailyTotalsCard({
  totals,
  targets,
}: {
  totals: { caloriesKcal: number; proteinG: number; carbsG: number; fatG: number };
  targets: { calories: number; protein: number; carbs: number; fat: number };
}) {
  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-700 p-5 bg-white dark:bg-slate-900">
      <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-4">
        Today
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <MacroBar label="Calories" value={totals.caloriesKcal} target={targets.calories} unit="kcal" color="bg-blue-500" />
        <MacroBar label="Protein" value={totals.proteinG} target={targets.protein} unit="g" color="bg-pink-500" />
        <MacroBar label="Carbs" value={totals.carbsG} target={targets.carbs} unit="g" color="bg-amber-500" />
        <MacroBar label="Fat" value={totals.fatG} target={targets.fat} unit="g" color="bg-emerald-500" />
      </div>
    </section>
  );
}

function MacroBar({
  label,
  value,
  target,
  unit,
  color,
}: {
  label: string;
  value: number;
  target: number;
  unit: string;
  color: string;
}) {
  const pct = Math.min(100, target > 0 ? (value / target) * 100 : 0);
  const remaining = Math.max(0, target - value);
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-slate-400 tabular-nums">
          {Math.round(value)} / {Math.round(target)} {unit}
        </span>
      </div>
      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full ${color} transition-all duration-300`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
        {remaining > 0 ? `${Math.round(remaining)} ${unit} left` : 'target reached'}
      </div>
    </div>
  );
}

// ============================================================
// LOG-A-MEAL SECTION
// ============================================================
function LogMealSection() {
  // API key state — read from localStorage on mount
  const [apiKey, setApiKey] = useState<string | null>(null);
  useEffect(() => {
    setApiKey(localStorage.getItem(API_KEY_STORAGE) || null);
  }, []);
  const hasKey = !!apiKey;

  // Form state
  const [description, setDescription] = useState('');
  const [estimate, setEstimate] = useState<MealEstimate | null>(null);
  const [category, setCategory] = useState<MealCategory>(defaultCategory());
  const [servings, setServings] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);

  const onEstimate = async () => {
    setError(null);
    setEstimate(null);
    setLoading(true);
    try {
      const result = hasKey
        ? await estimateMacros(description, apiKey!)
        : await demoEstimate(description);
      setEstimate(result);
      // Use AI's suggested category if it provided one
      if (result.suggestedCategory) {
        setCategory(result.suggestedCategory);
      }
    } catch (err) {
      const msg =
        err instanceof MacroEstimateError
          ? err.message
          : 'Something went wrong. Try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const onSave = async () => {
    if (!estimate) return;
    await logMeal({
      description: description.trim() || estimate.foodItems.join(', '),
      category,
      servings,
      caloriesKcal: estimate.caloriesKcal,
      proteinG: estimate.proteinG,
      carbsG: estimate.carbsG,
      fatG: estimate.fatG,
      source: hasKey ? 'ai_estimated' : 'demo',
    });
    // Reset
    setDescription('');
    setEstimate(null);
    setServings(1);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 2000);
  };

  const onCancel = () => {
    setEstimate(null);
    setError(null);
  };

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
        Log a meal
      </h2>

      {!hasKey && !estimate && (
        <DemoBanner />
      )}

      {/* Description input + estimate button (visible when no estimate yet) */}
      {!estimate && (
        <div className="space-y-2">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what you ate. e.g., grilled chicken with rice and broccoli"
            rows={3}
            className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
          />
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Estimates are approximate. For precision, weigh portions.
            </p>
            <button
              onClick={onEstimate}
              disabled={loading || !description.trim()}
              className="px-4 py-2 bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-sm rounded-md whitespace-nowrap"
            >
              {loading ? 'Estimating...' : hasKey ? 'Estimate macros' : 'Try demo'}
            </button>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-md border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 text-sm">
          <div className="font-medium text-rose-700 dark:text-rose-300 mb-1">
            Couldn't estimate
          </div>
          <div className="text-rose-600 dark:text-rose-400">{error}</div>
        </div>
      )}

      {/* Estimate confirmation */}
      {estimate && (
        <EstimatePreview
          estimate={estimate}
          category={category}
          setCategory={setCategory}
          servings={servings}
          setServings={setServings}
          description={description}
          setDescription={setDescription}
          onSave={onSave}
          onCancel={onCancel}
        />
      )}

      {/* Saved flash */}
      {savedFlash && (
        <div className="text-sm text-emerald-600 dark:text-emerald-400">
          ✓ Logged
        </div>
      )}
    </section>
  );
}

function DemoBanner() {
  return (
    <div className="rounded-md border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3 text-sm">
      <div className="font-medium text-blue-700 dark:text-blue-300 mb-1">
        Demo mode
      </div>
      <div className="text-blue-600 dark:text-blue-400">
        No API key set — clicking "Try demo" returns a hardcoded chicken + rice meal.{' '}
        <Link href="/settings" className="underline hover:no-underline">
          Add your Anthropic key in Settings
        </Link>{' '}
        to estimate any meal.
      </div>
    </div>
  );
}

function EstimatePreview({
  estimate,
  category,
  setCategory,
  servings,
  setServings,
  description,
  setDescription,
  onSave,
  onCancel,
}: {
  estimate: MealEstimate;
  category: MealCategory;
  setCategory: (c: MealCategory) => void;
  servings: number;
  setServings: (s: number) => void;
  description: string;
  setDescription: (s: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  // Apply servings multiplier visually
  const m = (n: number) => Math.round(n * servings);

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-4">
      <div>
        <div className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wide font-semibold mb-1">
          AI estimate
        </div>
        <div className="text-sm text-slate-700 dark:text-slate-300">
          {estimate.foodItems.join(' · ')}
        </div>
        {estimate.notes && (
          <div className="text-xs text-slate-500 dark:text-slate-400 italic mt-1">
            {estimate.notes}
          </div>
        )}
      </div>

      {/* Macro grid */}
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          { label: 'Cal', value: m(estimate.caloriesKcal), unit: '' },
          { label: 'Protein', value: m(estimate.proteinG), unit: 'g' },
          { label: 'Carbs', value: m(estimate.carbsG), unit: 'g' },
          { label: 'Fat', value: m(estimate.fatG), unit: 'g' },
        ].map(({ label, value, unit }) => (
          <div key={label} className="rounded-md bg-slate-50 dark:bg-slate-800/50 py-2">
            <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
            <div className="text-lg font-semibold tabular-nums">
              {value}
              <span className="text-xs text-slate-400 font-normal">{unit}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Description override */}
      <div>
        <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
          Description (used for log entry)
        </label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={estimate.foodItems.join(', ')}
          className="w-full px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Category + servings */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
            Meal
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as MealCategory)}
            className="w-full px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
            Servings
          </label>
          <input
            type="number"
            min={0.25}
            max={10}
            step={0.25}
            value={servings}
            onChange={(e) => setServings(Math.max(0.25, parseFloat(e.target.value) || 1))}
            className="w-full px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          onClick={onCancel}
          className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
        >
          Cancel
        </button>
        <button
          onClick={onSave}
          className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm rounded-md font-medium"
        >
          Log meal
        </button>
      </div>
    </div>
  );
}

// ============================================================
// TODAY'S MEALS LIST
// ============================================================
function TodaysMealsList({ meals }: { meals: import('@/types').MealEntry[] }) {
  if (meals.length === 0) {
    return (
      <section>
        <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-3">
          Today's log
        </h2>
        <div className="text-sm text-slate-500 dark:text-slate-400 italic">
          Nothing logged yet.
        </div>
      </section>
    );
  }

  // Order by mealtime: breakfast first, then lunch, dinner, snack
  const order: Record<MealCategory, number> = {
    breakfast: 0,
    lunch: 1,
    dinner: 2,
    snack: 3,
  };
  const sorted = [...meals].sort(
    (a, b) => order[a.category] - order[b.category] || a.loggedAt - b.loggedAt
  );

  const onDelete = async (id: string) => {
    if (!confirm('Delete this meal entry?')) return;
    await deleteMeal(id);
  };

  return (
    <section>
      <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-3">
        Today's log ({meals.length})
      </h2>
      <div className="space-y-1.5">
        {sorted.map((meal) => (
          <div
            key={meal.id}
            className="flex items-center justify-between rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm bg-white dark:bg-slate-900"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-slate-500 dark:text-slate-400 uppercase">
                  {meal.category}
                </span>
                <span className="truncate">{meal.description}</span>
                {meal.servings !== 1 && (
                  <span className="text-xs text-slate-400">×{meal.servings}</span>
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {Math.round(meal.caloriesKcal)} kcal ·{' '}
                {Math.round(meal.proteinG)}p ·{' '}
                {Math.round(meal.carbsG)}c ·{' '}
                {Math.round(meal.fatG)}f
              </div>
            </div>
            <button
              onClick={() => onDelete(meal.id)}
              className="text-xs text-slate-400 hover:text-rose-500 ml-3"
              aria-label={`Delete ${meal.description}`}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

// ============================================================
// HELPERS
// ============================================================

/** Pick a sensible default meal category based on current time of day. */
function defaultCategory(): MealCategory {
  const h = new Date().getHours();
  if (h < 11) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 21) return 'dinner';
  return 'snack';
}
