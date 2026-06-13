'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  buildProfile,
  saveProfile,
  computeTargets,
  hasProfile,
  DEFAULT_PROTEIN_PER_KG,
  DEFAULT_FAT_PER_KG,
  DEFAULT_CALORIE_ADJUSTMENT,
} from '@/repositories/profile';
import type { Sex, ActivityLevel, Goal, UserProfile } from '@/types';

/**
 * Onboarding form.
 *
 * Design: one-page form, sensible defaults, collapsible "advanced"
 * section for users who want to tweak protein/fat per kg or override
 * the calorie adjustment.
 *
 * Live preview: the user sees their computed BMR, TDEE, calorie target,
 * and macros UPDATE AS THEY TYPE. This is the killer feature for
 * onboarding — it makes the abstract numbers real and lets users
 * immediately see if their goal seems sane.
 *
 * Why imperial-by-default-for-US: most American users find lbs/inches
 * intuitive. We store metric internally and convert at display time.
 */

// ============================================================
// UNIT CONVERSION
// ============================================================
const LBS_PER_KG = 2.20462;
const INCHES_PER_CM = 0.393701;

function lbsToKg(lbs: number) { return lbs / LBS_PER_KG; }
function kgToLbs(kg: number) { return kg * LBS_PER_KG; }
function cmToInches(cm: number) { return cm * INCHES_PER_CM; }
function inchesToCm(inches: number) { return inches / INCHES_PER_CM; }

// ============================================================
// COPY
// ============================================================
const ACTIVITY_DESCRIPTIONS: Record<ActivityLevel, { label: string; hint: string }> = {
  sedentary: { label: 'Sedentary', hint: 'Desk job, little or no exercise' },
  light: { label: 'Light', hint: 'Light exercise 1–3 days/week' },
  moderate: { label: 'Moderate', hint: 'Moderate exercise 3–5 days/week' },
  very_active: { label: 'Very active', hint: 'Hard exercise 6–7 days/week' },
  extremely_active: { label: 'Extremely active', hint: 'Physical job + intense training' },
};

const GOAL_DESCRIPTIONS: Record<Goal, { label: string; hint: string }> = {
  cut: { label: 'Cut', hint: '500 kcal deficit · ~1 lb/wk loss' },
  maintain: { label: 'Maintain', hint: 'Recomp or stay the same' },
  bulk: { label: 'Bulk', hint: '250 kcal surplus · lean gain' },
};

// ============================================================
// COMPONENT
// ============================================================
export default function OnboardingPage() {
  const router = useRouter();

  // If a profile already exists, redirect to the profile editor.
  // This prevents accidental data loss from someone typing the
  // /onboarding URL directly after setup. The "Reset profile and
  // re-do onboarding" flow in /profile does its own db.profile.clear()
  // before routing here, so that path is unaffected.
  useEffect(() => {
    let cancelled = false;
    hasProfile().then((exists) => {
      if (exists && !cancelled) router.replace('/profile');
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  // Default to imperial for US locale; user can flip in step 2.
  // We detect via Intl — slightly nicer than hardcoding US.
  const initialUnits: 'metric' | 'imperial' = useMemo(() => {
    if (typeof navigator === 'undefined') return 'imperial';
    return navigator.language?.startsWith('en-US') ? 'imperial' : 'metric';
  }, []);
  const [units, setUnits] = useState<'metric' | 'imperial'>(initialUnits);

  // Form state — stored in DISPLAY units, converted to metric on save.
  const [sex, setSex] = useState<Sex>('male');
  const [age, setAge] = useState('25');
  const [heightDisplay, setHeightDisplay] = useState(units === 'imperial' ? '70' : '178');
  const [weightDisplay, setWeightDisplay] = useState(units === 'imperial' ? '170' : '77');
  const [activity, setActivity] = useState<ActivityLevel>('moderate');
  const [goal, setGoal] = useState<Goal>('maintain');

  // Advanced
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [proteinPerKg, setProteinPerKg] = useState(DEFAULT_PROTEIN_PER_KG);
  const [fatPerKg, setFatPerKg] = useState(DEFAULT_FAT_PER_KG);
  const [calorieAdjustment, setCalorieAdjustment] = useState(DEFAULT_CALORIE_ADJUSTMENT[goal]);
  const [bodyFatPercent, setBodyFatPercent] = useState('');

  // When the user picks a new goal, snap the calorie adjustment to its
  // default — UNLESS they've explicitly opened advanced and changed it.
  // We detect "explicitly changed" by whether the current value matches
  // any goal's default. Cheap heuristic.
  const adjustForGoal = (newGoal: Goal) => {
    setGoal(newGoal);
    const isAtDefault = Object.values(DEFAULT_CALORIE_ADJUSTMENT).includes(calorieAdjustment);
    if (isAtDefault) setCalorieAdjustment(DEFAULT_CALORIE_ADJUSTMENT[newGoal]);
  };

  // Convert form state to a UserProfile object
  const profileDraft = useMemo<UserProfile | null>(() => {
    const ageNum = parseFloat(age);
    const heightNum = parseFloat(heightDisplay);
    const weightNum = parseFloat(weightDisplay);
    if (!ageNum || !heightNum || !weightNum) return null;
    if (ageNum < 13 || ageNum > 100) return null;

    const heightCm = units === 'imperial' ? inchesToCm(heightNum) : heightNum;
    const weightKg = units === 'imperial' ? lbsToKg(weightNum) : weightNum;
    const bf = bodyFatPercent ? parseFloat(bodyFatPercent) : undefined;

    return {
      sex, ageYears: ageNum, heightCm, weightKg,
      bodyFatPercent: bf && bf > 0 && bf < 60 ? bf : undefined,
      activityLevel: activity,
      goal,
      calorieAdjustment,
      proteinPerKg,
      fatPerKg,
      units,
      updatedAt: Date.now(),
    };
  }, [sex, age, heightDisplay, weightDisplay, activity, goal, calorieAdjustment, proteinPerKg, fatPerKg, units, bodyFatPercent]);

  const targets = profileDraft ? computeTargets(profileDraft) : null;

  const onSubmit = async () => {
    if (!profileDraft) return;
    await saveProfile(profileDraft);
    router.push('/');
  };

  // Handle units toggle — convert displayed values
  const flipUnits = () => {
    if (units === 'imperial') {
      setHeightDisplay(inchesToCm(parseFloat(heightDisplay) || 0).toFixed(0));
      setWeightDisplay(lbsToKg(parseFloat(weightDisplay) || 0).toFixed(1));
      setUnits('metric');
    } else {
      setHeightDisplay(cmToInches(parseFloat(heightDisplay) || 0).toFixed(0));
      setWeightDisplay(kgToLbs(parseFloat(weightDisplay) || 0).toFixed(0));
      setUnits('imperial');
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <header>
        <h1 className="text-2xl font-semibold mb-1">Set up your profile</h1>
        <p className="text-slate-500 text-sm">
          We'll calculate your daily calorie target and macro splits. You can change any of this later.
        </p>
      </header>

      {/* Units toggle */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={flipUnits}
          className="text-xs px-3 py-1 rounded-full border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          {units === 'imperial' ? 'Switch to metric' : 'Switch to imperial'}
        </button>
      </div>

      {/* Body */}
      <Section title="About you">
        <FieldRow label="Sex">
          <SegmentedControl
            value={sex}
            onChange={setSex}
            options={[
              { value: 'male', label: 'Male' },
              { value: 'female', label: 'Female' },
            ]}
          />
        </FieldRow>
        <FieldRow label="Age">
          <input
            type="number"
            value={age}
            onChange={(e) => setAge(e.target.value)}
            className={inputCls + ' w-24'}
            min={13}
            max={100}
          />
          <span className="text-sm text-slate-500 ml-2">years</span>
        </FieldRow>
        <FieldRow label="Height">
          <input
            type="number"
            value={heightDisplay}
            onChange={(e) => setHeightDisplay(e.target.value)}
            className={inputCls + ' w-24'}
          />
          <span className="text-sm text-slate-500 ml-2">{units === 'imperial' ? 'in' : 'cm'}</span>
        </FieldRow>
        <FieldRow label="Weight">
          <input
            type="number"
            value={weightDisplay}
            onChange={(e) => setWeightDisplay(e.target.value)}
            className={inputCls + ' w-24'}
          />
          <span className="text-sm text-slate-500 ml-2">{units === 'imperial' ? 'lb' : 'kg'}</span>
        </FieldRow>
      </Section>

      {/* Activity */}
      <Section title="Activity level">
        <p className="text-xs text-slate-500 mb-3">
          Outside of formal exercise. We add training calories on top of your TDEE through the recommender.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(Object.keys(ACTIVITY_DESCRIPTIONS) as ActivityLevel[]).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setActivity(level)}
              className={
                'text-left px-3 py-2 rounded-md border text-sm transition-colors ' +
                (activity === level
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-700 hover:border-slate-300')
              }
            >
              <div className="font-medium">{ACTIVITY_DESCRIPTIONS[level].label}</div>
              <div className="text-xs text-slate-500">{ACTIVITY_DESCRIPTIONS[level].hint}</div>
            </button>
          ))}
        </div>
      </Section>

      {/* Goal */}
      <Section title="Goal">
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(GOAL_DESCRIPTIONS) as Goal[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => adjustForGoal(g)}
              className={
                'text-left px-3 py-2 rounded-md border text-sm transition-colors ' +
                (goal === g
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-700 hover:border-slate-300')
              }
            >
              <div className="font-medium">{GOAL_DESCRIPTIONS[g].label}</div>
              <div className="text-xs text-slate-500">{GOAL_DESCRIPTIONS[g].hint}</div>
            </button>
          ))}
        </div>
      </Section>

      {/* Advanced */}
      <Section title="Advanced">
        <button
          type="button"
          onClick={() => setShowAdvanced((s) => !s)}
          className="text-sm text-blue-500 hover:text-blue-600 mb-2"
        >
          {showAdvanced ? '− Hide' : '+ Customize'} macros & calorie adjustment
        </button>
        {showAdvanced && (
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-700">
            <FieldRow label="Calorie adjustment">
              <input
                type="number"
                value={calorieAdjustment}
                onChange={(e) => setCalorieAdjustment(parseInt(e.target.value, 10) || 0)}
                className={inputCls + ' w-24'}
                step={50}
              />
              <span className="text-sm text-slate-500 ml-2">kcal/day</span>
              <p className="text-xs text-slate-500 mt-1 w-full">
                Default for {goal}: {DEFAULT_CALORIE_ADJUSTMENT[goal]}.
                Negative = deficit (cut), positive = surplus (bulk).
              </p>
            </FieldRow>
            <FieldRow label="Protein">
              <input
                type="number"
                value={proteinPerKg}
                onChange={(e) => setProteinPerKg(parseFloat(e.target.value) || 0)}
                className={inputCls + ' w-24'}
                step={0.1}
                min={0.8}
                max={3.0}
              />
              <span className="text-sm text-slate-500 ml-2">g/kg bodyweight</span>
              <p className="text-xs text-slate-500 mt-1 w-full">
                ~1.6 g/kg is the ceiling for muscle protein synthesis (Morton 2018). 2.0 is a safe overshoot.
              </p>
            </FieldRow>
            <FieldRow label="Fat">
              <input
                type="number"
                value={fatPerKg}
                onChange={(e) => setFatPerKg(parseFloat(e.target.value) || 0)}
                className={inputCls + ' w-24'}
                step={0.1}
                min={0.4}
                max={2.0}
              />
              <span className="text-sm text-slate-500 ml-2">g/kg bodyweight</span>
              <p className="text-xs text-slate-500 mt-1 w-full">
                0.8 g/kg is a reasonable minimum for hormonal health.
              </p>
            </FieldRow>
            <FieldRow label="Body fat %">
              <input
                type="number"
                value={bodyFatPercent}
                onChange={(e) => setBodyFatPercent(e.target.value)}
                className={inputCls + ' w-24'}
                placeholder="optional"
              />
              <span className="text-sm text-slate-500 ml-2">%</span>
              <p className="text-xs text-slate-500 mt-1 w-full">
                Optional. If provided, future versions will use lean mass for protein targets.
              </p>
            </FieldRow>
          </div>
        )}
      </Section>

      {/* Live preview of computed targets */}
      {targets && (
        <div className="rounded-lg border-2 border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 p-5">
          <h3 className="font-medium mb-3">Your daily targets</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Stat label="Calories" value={targets.calorieTargetKcal.toString()} unit="kcal" />
            <Stat label="Protein" value={targets.proteinG.toString()} unit="g" />
            <Stat label="Carbs" value={targets.carbsG.toString()} unit="g" />
            <Stat label="Fat" value={targets.fatG.toString()} unit="g" />
          </div>
          <p className="text-xs text-slate-500 mt-3">
            BMR {targets.bmrKcal} kcal · TDEE {targets.tdeeKcal} kcal · Adjustment {calorieAdjustment >= 0 ? '+' : ''}{calorieAdjustment} kcal
          </p>
        </div>
      )}

      <button
        onClick={onSubmit}
        disabled={!profileDraft}
        className="w-full px-5 py-3 bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-md font-medium transition-colors"
      >
        Save and continue →
      </button>
    </div>
  );
}

// ============================================================
// SMALL HELPERS
// ============================================================
const inputCls =
  'px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-3">
        {title}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <label className="text-sm font-medium w-28">{label}</label>
      <div className="flex items-center flex-wrap">{children}</div>
    </div>
  );
}

function SegmentedControl<T extends string>({
  value, onChange, options,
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
          type="button"
          onClick={() => onChange(opt.value)}
          className={
            'px-3 py-1.5 text-sm transition-colors ' +
            (value === opt.value
              ? 'bg-blue-500 text-white'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800')
          }
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div>
      <div className="text-xs text-slate-500 mb-0.5">{label}</div>
      <div className="font-semibold text-lg tabular-nums">
        {value}
        <span className="text-xs text-slate-500 ml-1 font-normal">{unit}</span>
      </div>
    </div>
  );
}
