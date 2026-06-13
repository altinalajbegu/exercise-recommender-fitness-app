'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  getProfile,
  saveProfile,
  computeTargets,
  DEFAULT_PROTEIN_PER_KG,
  DEFAULT_FAT_PER_KG,
  DEFAULT_CALORIE_ADJUSTMENT,
} from '@/repositories/profile';
import { db } from '@/repositories/db';
import type { UserProfile, Sex, ActivityLevel, Goal } from '@/types';

/**
 * PROFILE EDITOR
 * ==============
 *
 * Lets the user edit any field they set during onboarding, plus a few
 * extras (display name, protein-per-kg multiplier).
 *
 * Layout:
 *   Top: name field
 *   Section 1: Body stats (sex, age, height, weight, body fat, activity)
 *   Section 2: Goals (cut/maintain/bulk + calorie adjustment)
 *   Section 3: Macros (protein multiplier slider)
 *   Right rail (or below on mobile): live target preview that updates
 *     as inputs change. Calorie target, protein/carb/fat grams.
 *   Bottom: Reset to onboarding link
 *   Sticky bar: dirty indicator + Save / Discard buttons
 *
 * Save model: explicit. Local state until you click Save. The split
 * editor uses the same pattern — accidental edits don't trash data.
 *
 * Unit handling: stored as metric (kg, cm). UI shows imperial if the
 * user set units='imperial' in onboarding. Conversions match
 * onboarding for consistency.
 */

const LBS_PER_KG = 2.20462;
const INCHES_PER_CM = 0.393701;
const kgToLbs = (kg: number) => kg * LBS_PER_KG;
const lbsToKg = (lbs: number) => lbs / LBS_PER_KG;
const cmToInches = (cm: number) => cm * INCHES_PER_CM;
const inchesToCm = (inches: number) => inches / INCHES_PER_CM;

export default function ProfilePage() {
  const router = useRouter();
  const stored = useLiveQuery(() => getProfile());

  // Local working copy of all editable fields.
  const [draft, setDraft] = useState<UserProfile | null>(null);
  const [synced, setSynced] = useState(false);

  // First time stored loads, sync into local. Subsequent storage
  // updates are ignored (we don't want to clobber user's in-progress
  // edits).
  useEffect(() => {
    if (stored && !synced) {
      setDraft(stored);
      setSynced(true);
    }
  }, [stored, synced]);

  const isDirty = useMemo(() => {
    if (!stored || !draft) return false;
    return JSON.stringify(stored) !== JSON.stringify(draft);
  }, [stored, draft]);

  // Live target preview — recomputes on every input change.
  const previewTargets = useMemo(() => {
    if (!draft) return null;
    try {
      return computeTargets(draft);
    } catch {
      // Bad input (e.g., zero weight) → don't crash, just hide preview
      return null;
    }
  }, [draft]);

  if (stored === undefined) {
    return <div className="text-slate-500">Loading...</div>;
  }

  if (!stored) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">Profile</h1>
        <p className="text-slate-500">No profile yet — finish onboarding first.</p>
        <Link
          href="/onboarding"
          className="inline-block px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm"
        >
          Go to onboarding →
        </Link>
      </div>
    );
  }

  if (!draft) return null; // sync still pending

  // === Field updaters (concise, type-safe) ===
  const update = <K extends keyof UserProfile>(key: K, value: UserProfile[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const onSave = async () => {
    if (!draft) return;
    await saveProfile(draft);
    // After save, stored will update via liveQuery and isDirty becomes
    // false. We don't reset `synced` because we want subsequent
    // external updates (none expected) to NOT clobber the user's view.
  };

  const onDiscard = () => {
    if (stored) setDraft(stored);
  };

  const onReset = async () => {
    if (
      !confirm(
        'Reset profile and re-do onboarding? This will delete your profile but keep your workout history and meals.'
      )
    ) {
      return;
    }
    // Clear the profile row so the app routes to onboarding on reload
    await db.profile.clear();
    router.push('/onboarding');
  };

  const useImperial = draft.units === 'imperial';

  return (
    <div className="space-y-6 pb-24">
      <header>
        <h1 className="text-2xl font-semibold">Profile</h1>
        <p className="text-sm text-slate-500 mt-1">
          Edit your stats and macro preferences. Targets recompute as you change inputs.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Form column — 2/3 on desktop */}
        <div className="md:col-span-2 space-y-6">
          {/* Display name */}
          <Section title="Display name">
            <input
              type="text"
              value={draft.name ?? ''}
              onChange={(e) => update('name', e.target.value)}
              placeholder="What should we call you?"
              className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </Section>

          {/* Body stats */}
          <Section title="Body">
            <div className="space-y-3">
              <FieldRow label="Sex">
                <SegmentedControl
                  value={draft.sex}
                  onChange={(v) => update('sex', v)}
                  options={[
                    { value: 'male', label: 'Male' },
                    { value: 'female', label: 'Female' },
                  ]}
                />
              </FieldRow>

              <FieldRow label="Age">
                <NumberInput
                  value={draft.ageYears}
                  min={13}
                  max={100}
                  onChange={(v) => update('ageYears', v)}
                  unit="years"
                />
              </FieldRow>

              <FieldRow label="Height">
                {useImperial ? (
                  <NumberInput
                    value={Math.round(cmToInches(draft.heightCm))}
                    min={48}
                    max={96}
                    onChange={(v) => update('heightCm', inchesToCm(v))}
                    unit="in"
                  />
                ) : (
                  <NumberInput
                    value={Math.round(draft.heightCm)}
                    min={120}
                    max={220}
                    onChange={(v) => update('heightCm', v)}
                    unit="cm"
                  />
                )}
              </FieldRow>

              <FieldRow label="Weight">
                {useImperial ? (
                  <NumberInput
                    value={Math.round(kgToLbs(draft.weightKg))}
                    min={70}
                    max={500}
                    step={1}
                    onChange={(v) => update('weightKg', lbsToKg(v))}
                    unit="lbs"
                  />
                ) : (
                  <NumberInput
                    value={Math.round(draft.weightKg)}
                    min={30}
                    max={250}
                    onChange={(v) => update('weightKg', v)}
                    unit="kg"
                  />
                )}
              </FieldRow>

              <FieldRow label="Body fat %">
                <NumberInput
                  value={draft.bodyFatPercent ?? 0}
                  min={0}
                  max={60}
                  onChange={(v) => update('bodyFatPercent', v > 0 ? v : undefined)}
                  unit="% (optional)"
                />
              </FieldRow>

              <FieldRow label="Activity level">
                <SelectInput
                  value={draft.activityLevel}
                  onChange={(v) => update('activityLevel', v)}
                  options={[
                    { value: 'sedentary', label: 'Sedentary (desk job, little exercise)' },
                    { value: 'light', label: 'Light (1-3 workouts/week)' },
                    { value: 'moderate', label: 'Moderate (3-5 workouts/week)' },
                    { value: 'very_active', label: 'Very active (6-7 workouts/week)' },
                    { value: 'extremely_active', label: 'Extra active (physical job + training)' },
                  ]}
                />
              </FieldRow>
            </div>
          </Section>

          {/* Goals */}
          <Section title="Goal">
            <div className="space-y-3">
              <FieldRow label="Goal">
                <SegmentedControl
                  value={draft.goal}
                  onChange={(v) => {
                    update('goal', v);
                    // When goal changes, snap calorie adjustment to default
                    // for the new goal. Users can still tweak after.
                    update('calorieAdjustment', DEFAULT_CALORIE_ADJUSTMENT[v]);
                  }}
                  options={[
                    { value: 'cut', label: 'Cut' },
                    { value: 'maintain', label: 'Maintain' },
                    { value: 'bulk', label: 'Bulk' },
                  ]}
                />
              </FieldRow>

              <FieldRow label="Calorie adjustment">
                <NumberInput
                  value={draft.calorieAdjustment}
                  min={-1000}
                  max={1000}
                  step={50}
                  onChange={(v) => update('calorieAdjustment', v)}
                  unit="kcal/day"
                />
              </FieldRow>
            </div>
          </Section>

          {/* Macros — protein multiplier slider */}
          <Section title="Macros">
            <ProteinSlider
              value={draft.proteinPerKg}
              onChange={(v) => update('proteinPerKg', v)}
              weightKg={draft.weightKg}
              useImperial={useImperial}
            />
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">
              Carbs and fat are computed from your remaining calories
              after protein. Default fat is {DEFAULT_FAT_PER_KG} g/kg
              (~0.36 g/lb) for hormonal health.
            </div>
          </Section>

          {/* Reset link at bottom */}
          <div className="pt-2">
            <button
              onClick={onReset}
              className="text-sm text-slate-500 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 underline-offset-2 hover:underline"
            >
              Reset profile and re-do onboarding
            </button>
          </div>
        </div>

        {/* Live preview column — 1/3 on desktop */}
        <div className="md:col-span-1">
          <PreviewCard targets={previewTargets} />
        </div>
      </div>

      {/* Sticky save bar */}
      {isDirty && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 shadow-lg">
          <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="text-sm text-slate-600 dark:text-slate-400">
              Unsaved changes
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onDiscard}
                className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
              >
                Discard
              </button>
              <button
                onClick={onSave}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm rounded-md font-medium"
              >
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// PROTEIN SLIDER — the one customization that survives weight changes
// ============================================================

function ProteinSlider({
  value,
  onChange,
  weightKg,
  useImperial,
}: {
  value: number;
  onChange: (v: number) => void;
  weightKg: number;
  useImperial: boolean;
}) {
  // Reasonable bounds based on research:
  //   1.6 g/kg = Morton 2018 ceiling for MPS (where most people land)
  //   2.2 g/kg = ~1 g/lb, common bro-target
  //   2.5 g/kg = upper bound — beyond this is wasteful
  const MIN = 1.2;
  const MAX = 2.5;
  const STEP = 0.1;

  const totalGrams = Math.round(value * weightKg);
  const perPoundLabel = useImperial
    ? `${(value / LBS_PER_KG).toFixed(2)} g/lb`
    : `${value.toFixed(1)} g/kg`;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <label className="text-sm font-medium">Protein target</label>
        <div className="text-sm tabular-nums">
          <span className="font-semibold">{totalGrams}g</span>
          <span className="text-slate-500 dark:text-slate-400 ml-2">
            ({perPoundLabel})
          </span>
        </div>
      </div>
      <input
        type="range"
        min={MIN}
        max={MAX}
        step={STEP}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-blue-500"
      />
      <div className="flex justify-between text-xs text-slate-400 dark:text-slate-500">
        <span>1.2 g/kg (low)</span>
        <span>2.0 (standard)</span>
        <span>2.5 (high)</span>
      </div>
      <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
        Morton et al. 2018 meta-analysis identified ~1.6 g/kg as the
        ceiling for muscle protein synthesis benefit. Most lifters land
        between 1.6–2.2 g/kg. Higher than 2.5 g/kg is wasteful.
        {value === DEFAULT_PROTEIN_PER_KG && (
          <span className="text-slate-400 dark:text-slate-500"> (Default: {DEFAULT_PROTEIN_PER_KG} g/kg)</span>
        )}
      </div>
    </div>
  );
}

// ============================================================
// LIVE PREVIEW CARD
// ============================================================

function PreviewCard({
  targets,
}: {
  targets: ReturnType<typeof computeTargets> | null;
}) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-4 md:sticky md:top-20">
      <div className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 font-semibold mb-3">
        Computed targets
      </div>
      {!targets ? (
        <div className="text-sm text-slate-500 italic">
          Enter valid stats to see targets.
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Calories</div>
            <div className="text-2xl font-bold tabular-nums">
              {targets.calorieTargetKcal.toLocaleString()}
              <span className="text-sm text-slate-400 font-normal ml-1">kcal/day</span>
            </div>
          </div>

          <div className="text-xs text-slate-400 dark:text-slate-500">
            BMR {targets.bmrKcal.toLocaleString()} ·{' '}
            TDEE {targets.tdeeKcal.toLocaleString()}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <MacroRow label="Protein" grams={targets.proteinG} color="bg-pink-500" />
            <MacroRow label="Carbs" grams={targets.carbsG} color="bg-amber-500" />
            <MacroRow label="Fat" grams={targets.fatG} color="bg-emerald-500" />
          </div>
        </div>
      )}
    </div>
  );
}

function MacroRow({
  label,
  grams,
  color,
}: {
  label: string;
  grams: number;
  color: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className={`inline-block w-2 h-2 rounded-full ${color} flex-shrink-0`} />
      <span className="text-sm flex-1">{label}</span>
      <span className="text-sm font-semibold tabular-nums">
        {grams}
        <span className="text-xs text-slate-400 font-normal">g</span>
      </span>
    </div>
  );
}

// ============================================================
// FORM PRIMITIVES — keep these inline; not yet generic enough to share
// ============================================================

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 font-semibold mb-2">
        {title}
      </h2>
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
        {children}
      </div>
    </section>
  );
}

function FieldRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 flex-wrap">
      <label className="text-sm font-medium text-slate-700 dark:text-slate-300 min-w-[100px]">
        {label}
      </label>
      <div className="flex-1 min-w-[160px]">{children}</div>
    </div>
  );
}

function NumberInput({
  value,
  min,
  max,
  step = 1,
  onChange,
  unit,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  unit?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (isNaN(v)) return;
          // Clamp at the boundaries — HTML min/max is advisory, the
          // browser will let the user submit out-of-range values.
          const clamped = Math.max(min, Math.min(max, v));
          onChange(clamped);
        }}
        className="w-24 px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {unit && <span className="text-xs text-slate-500 dark:text-slate-400">{unit}</span>}
    </div>
  );
}

function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <div className="inline-flex rounded-md border border-slate-300 dark:border-slate-600 overflow-hidden">
      {options.map((opt) => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          className={
            'px-3 py-1.5 text-sm transition-colors ' +
            (value === opt.value
              ? 'bg-blue-500 text-white'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800')
          }
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function SelectInput<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="w-full px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
