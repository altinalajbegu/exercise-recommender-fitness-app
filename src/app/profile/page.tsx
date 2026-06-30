'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  getProfile,
  saveProfile,
  computeTargets,
  DEFAULT_PROTEIN_PER_KG,
  DEFAULT_FAT_PER_KG,
  DEFAULT_CALORIE_ADJUSTMENT,
} from '@/repositories/profile';
import { db } from '@/repositories/db';
import { MultiSplitEditor } from '@/components/MultiSplitEditor';
import { AppSettings } from '@/components/AppSettings';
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
    return <div className="text-muted">Loading...</div>;
  }

  if (!stored) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">Profile</h1>
        <p className="text-muted">No profile yet — finish onboarding first.</p>
        <Link
          href="/onboarding"
          className="inline-block px-4 py-2 bg-accent text-accent-foreground rounded-md text-sm"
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
        <h1 className="font-display text-5xl font-black tracking-tight">Profile.</h1>
        <p className="text-sm text-muted mt-1">
          Your stats, training split, and app settings. Targets recompute as
          you change inputs.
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
              className="w-full px-3 py-2 rounded-md border border-line bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent"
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
            <div className="text-xs text-muted mt-2">
              Carbs and fat are computed from your remaining calories
              after protein. Default fat is {DEFAULT_FAT_PER_KG} g/kg
              (~0.36 g/lb) for hormonal health.
            </div>
          </Section>

          {/* Training split — full multi-split manager, moved here from /split. */}
          <Section title="Training split">
            <p className="text-xs text-muted mb-4">
              Save multiple splits and switch the active one (the recommender
              uses the active split). Tap a day to set its label and muscle
              groups.
            </p>
            <MultiSplitEditor />
          </Section>

          {/* Settings subsection — theme + API key (former /settings route). */}
          <Section title="Settings">
            <AppSettings />
          </Section>

          {/* Reset link at bottom */}
          <div className="pt-2">
            <button
              onClick={onReset}
              className="text-sm text-muted hover:text-rose-500 dark:hover:text-rose-400 underline-offset-2 hover:underline"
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
        <div className="fixed bottom-[68px] left-0 right-0 z-30 bg-surface border-t border-line shadow-lg">
          <div className="max-w-[430px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="text-sm text-muted">
              Unsaved changes
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onDiscard}
                className="px-4 py-2 text-sm text-content hover:bg-surface-muted rounded-md"
              >
                Discard
              </button>
              <button
                onClick={onSave}
                className="px-4 py-2 bg-accent text-accent-foreground text-sm rounded-md font-medium"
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
          <span className="text-muted ml-2">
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
        className="w-full accent-[#d1f43c]"
      />
      <div className="flex justify-between text-xs text-faint">
        <span>1.2 g/kg (low)</span>
        <span>2.0 (standard)</span>
        <span>2.5 (high)</span>
      </div>
      <div className="text-xs text-muted leading-relaxed pt-1">
        Morton et al. 2018 meta-analysis identified ~1.6 g/kg as the
        ceiling for muscle protein synthesis benefit. Most lifters land
        between 1.6–2.2 g/kg. Higher than 2.5 g/kg is wasteful.
        {value === DEFAULT_PROTEIN_PER_KG && (
          <span className="text-faint"> (Default: {DEFAULT_PROTEIN_PER_KG} g/kg)</span>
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
    <div className="rounded-xl border border-line bg-surface p-4 md:sticky md:top-20">
      <div className="text-xs uppercase tracking-wide text-muted font-semibold mb-3">
        Computed targets
      </div>
      {!targets ? (
        <div className="text-sm text-muted italic">
          Enter valid stats to see targets.
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <div className="text-xs text-muted">Calories</div>
            <div className="text-2xl font-bold tabular-nums">
              {targets.calorieTargetKcal.toLocaleString()}
              <span className="text-sm text-faint font-normal ml-1">kcal/day</span>
            </div>
          </div>

          <div className="text-xs text-faint">
            BMR {targets.bmrKcal.toLocaleString()} ·{' '}
            TDEE {targets.tdeeKcal.toLocaleString()}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-line">
            <MacroRow label="Protein" grams={targets.proteinG} color="bg-accent" />
            <MacroRow label="Carbs" grams={targets.carbsG} color="bg-accent" />
            <MacroRow label="Fat" grams={targets.fatG} color="bg-accent" />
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
        <span className="text-xs text-faint font-normal">g</span>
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
      <h2 className="text-xs uppercase tracking-wide text-muted font-semibold mb-2">
        {title}
      </h2>
      <div className="rounded-lg border border-line bg-surface p-4">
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
      <label className="text-sm font-medium text-content min-w-[100px]">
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
  // Free-typing fix: keep a local string draft so the field can be
  // cleared and edited digit-by-digit. We only push a value up while
  // it's a valid in-range number (keeps the live target preview
  // responsive), and clamp/commit on blur. The old code clamped on
  // every keystroke, so typing "18" into a min-13 field snapped to 13.
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const onBlur = () => {
    const v = parseFloat(draft);
    if (isNaN(v)) {
      setDraft(String(value)); // revert empty/garbage to last good value
      return;
    }
    const clamped = Math.max(min, Math.min(max, v));
    onChange(clamped);
    setDraft(String(clamped));
  };

  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        inputMode="numeric"
        value={draft}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          // Commit live only when fully valid & in range — otherwise
          // wait for blur so partial input ("1", "") isn't clamped.
          const v = parseFloat(next);
          if (!isNaN(v) && v >= min && v <= max) onChange(v);
        }}
        onBlur={onBlur}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        className="w-24 px-2 py-1.5 rounded-md border border-line bg-surface text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-accent"
      />
      {unit && <span className="text-xs text-muted">{unit}</span>}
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
  // Unique per instance so the sliding highlight doesn't jump between
  // different segmented controls on the page.
  const layoutId = useId();
  return (
    <div className="relative inline-flex rounded-md border border-line overflow-hidden bg-surface">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <motion.button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            whileTap={{ scale: 0.96 }}
            className="relative px-3 py-1.5 text-sm"
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 bg-accent"
                transition={{ type: 'spring', stiffness: 500, damping: 34 }}
              />
            )}
            <span
              className={
                'relative z-10 ' +
                (active ? 'text-accent-foreground font-semibold' : 'text-muted')
              }
            >
              {opt.label}
            </span>
          </motion.button>
        );
      })}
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
      className="w-full px-2 py-1.5 rounded-md border border-line bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
