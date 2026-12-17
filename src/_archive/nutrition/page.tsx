'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import { motion } from 'motion/react';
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
    const weekly = await getWeeklyTotals(7);
    return { profile, targets, meals, totals, weekly };
  });

  if (data === undefined) {
    return <div className="text-muted">Loading...</div>;
  }

  if (!data.profile) {
    return <NoProfile />;
  }

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <div className="font-mono text-xs uppercase tracking-label text-faint">
          Today
        </div>
        <h1 className="font-display text-5xl font-black tracking-tight">Fuel.</h1>
        <p className="text-sm text-muted">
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
      <h1 className="text-3xl font-extrabold tracking-tight">Fuel</h1>
      <p className="text-muted">
        Set up your profile first so we can compute macro targets.
      </p>
      <Link
        href="/onboarding"
        className="inline-block px-5 py-3 bg-accent text-accent-foreground rounded-pill text-sm font-semibold active:scale-[0.97] transition-transform"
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
  const calPct = Math.min(
    100,
    targets.calories > 0 ? (totals.caloriesKcal / targets.calories) * 100 : 0
  );
  const remaining = Math.max(0, targets.calories - totals.caloriesKcal);

  return (
    <section className="rounded-2xl border border-line p-5 bg-surface">
      {/* Calorie ring hero — the day's single most meaningful signal. */}
      <div className="flex items-center gap-5">
        <CalorieRing
          pct={calPct}
          consumed={totals.caloriesKcal}
          target={targets.calories}
        />
        <div className="flex-1">
          <div className="font-mono text-xs uppercase tracking-label text-faint mb-1">
            Calories
          </div>
          <div className="text-2xl font-extrabold tabular-nums">
            {Math.round(remaining).toLocaleString()}
            <span className="text-sm text-muted font-medium"> kcal left</span>
          </div>
          <div className="text-xs text-muted mt-0.5 tabular-nums">
            {Math.round(totals.caloriesKcal).toLocaleString()} of{' '}
            {Math.round(targets.calories).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Macro bars */}
      <div className="mt-5 space-y-3">
        <MacroBar label="Protein" value={totals.proteinG} target={targets.protein} unit="g" />
        <MacroBar label="Carbs" value={totals.carbsG} target={targets.carbs} unit="g" />
        <MacroBar label="Fat" value={totals.fatG} target={targets.fat} unit="g" />
      </div>
    </section>
  );
}

/** Lime progress ring. Target = full circle; consumed fills clockwise. */
function CalorieRing({
  pct,
  consumed,
  target,
}: {
  pct: number;
  consumed: number;
  target: number;
}) {
  const SIZE = 96;
  const STROKE = 9;
  const radius = (SIZE - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const visualPct = Math.min(105, pct);
  const dashOffset = circumference * (1 - visualPct / 100);

  return (
    <div className="relative flex-shrink-0" style={{ width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={radius}
          fill="none"
          stroke="rgb(var(--surface-muted))"
          strokeWidth={STROKE}
        />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={radius}
          fill="none"
          stroke="rgb(var(--accent))"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          style={{ transition: 'stroke-dashoffset 600ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-base font-bold tabular-nums leading-none">
          {Math.round(pct)}%
        </div>
        <div className="font-mono text-[9px] uppercase tracking-label text-faint mt-0.5">
          {Math.round(consumed) <= target ? 'on track' : 'over'}
        </div>
      </div>
    </div>
  );
}

function MacroBar({
  label,
  value,
  target,
  unit,
}: {
  label: string;
  value: number;
  target: number;
  unit: string;
}) {
  const pct = Math.min(100, target > 0 ? (value / target) * 100 : 0);
  const remaining = Math.max(0, target - value);
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-sm font-medium">{label}</span>
        <span className="font-mono text-xs text-muted tabular-nums">
          {Math.round(value)} / {Math.round(target)} {unit}
          {remaining > 0 && (
            <span className="text-faint"> · {Math.round(remaining)} left</span>
          )}
        </span>
      </div>
      <div className="h-2 bg-surface-muted rounded-pill overflow-hidden">
        <motion.div
          className="h-full bg-accent rounded-pill"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ type: 'spring', stiffness: 200, damping: 30 }}
        />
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
      <h2 className="text-sm font-semibold text-muted uppercase tracking-wide">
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
            className="w-full px-3 py-2 rounded-md border border-line bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent resize-y"
          />
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-xs text-muted">
              Estimates are approximate. For precision, weigh portions.
            </p>
            <button
              onClick={onEstimate}
              disabled={loading || !description.trim()}
              className="px-4 py-2 bg-accent disabled:opacity-40 text-white text-sm rounded-md whitespace-nowrap"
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
        <div className="text-sm text-accent">
          ✓ Logged
        </div>
      )}
    </section>
  );
}

function DemoBanner() {
  return (
    <div className="rounded-md border border-accent/30 bg-accent/10 p-3 text-sm">
      <div className="font-medium text-accent mb-1">
        Demo mode
      </div>
      <div className="text-accent">
        No API key set — clicking "Try demo" returns a hardcoded chicken + rice meal.{' '}
        <Link href="/profile" className="underline hover:no-underline">
          Add your Anthropic key in Profile → Settings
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
    <div className="rounded-lg border border-line bg-surface p-4 space-y-4">
      <div>
        <div className="text-xs text-muted uppercase tracking-wide font-semibold mb-1">
          AI estimate
        </div>
        <div className="text-sm text-content">
          {estimate.foodItems.join(' · ')}
        </div>
        {estimate.notes && (
          <div className="text-xs text-muted italic mt-1">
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
          <div key={label} className="rounded-md bg-surface-muted py-2">
            <div className="text-xs text-muted">{label}</div>
            <div className="text-lg font-semibold tabular-nums">
              {value}
              <span className="text-xs text-faint font-normal">{unit}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Description override */}
      <div>
        <label className="text-xs text-muted block mb-1">
          Description (used for log entry)
        </label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={estimate.foodItems.join(', ')}
          className="w-full px-3 py-1.5 rounded-md border border-line bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent"
        />
      </div>

      {/* Category + servings */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-muted block mb-1">
            Meal
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as MealCategory)}
            className="w-full px-3 py-1.5 rounded-md border border-line bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-muted block mb-1">
            Servings
          </label>
          <input
            type="number"
            min={0.25}
            max={10}
            step={0.25}
            value={servings}
            onChange={(e) => setServings(Math.max(0.25, parseFloat(e.target.value) || 1))}
            className="w-full px-3 py-1.5 rounded-md border border-line bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          onClick={onCancel}
          className="px-4 py-2 text-sm text-muted hover:text-content"
        >
          Cancel
        </button>
        <button
          onClick={onSave}
          className="px-4 py-2 bg-accent text-accent-foreground text-sm rounded-md font-medium"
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
        <h2 className="text-sm font-semibold text-muted uppercase tracking-wide mb-3">
          Today's log
        </h2>
        <div className="text-sm text-muted italic">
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
      <h2 className="text-sm font-semibold text-muted uppercase tracking-wide mb-3">
        Today's log ({meals.length})
      </h2>
      <div className="space-y-1.5">
        {sorted.map((meal) => (
          <div
            key={meal.id}
            className="flex items-center justify-between rounded-md border border-line px-3 py-2 text-sm bg-surface"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-muted uppercase">
                  {meal.category}
                </span>
                <span className="truncate">{meal.description}</span>
                {meal.servings !== 1 && (
                  <span className="text-xs text-faint">×{meal.servings}</span>
                )}
              </div>
              <div className="text-xs text-muted mt-0.5 tabular-nums">
                {Math.round(meal.caloriesKcal)} kcal ·{' '}
                {Math.round(meal.proteinG)}p ·{' '}
                {Math.round(meal.carbsG)}c ·{' '}
                {Math.round(meal.fatG)}f
              </div>
            </div>
            <button
              onClick={() => onDelete(meal.id)}
              className="text-xs text-faint hover:text-rose-500 ml-3"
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
