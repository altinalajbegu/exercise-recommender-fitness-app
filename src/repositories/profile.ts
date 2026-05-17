import { db } from './db';
import type { UserProfile, Sex, ActivityLevel, Goal } from '@/types';

/**
 * PROFILE REPOSITORY
 *
 * The user profile is a singleton. We store it as a single-row table
 * with PK 'me' to keep the storage abstraction uniform.
 *
 * Computed values (BMR, TDEE, calorie target, macro grams) are derived
 * from raw profile fields. We DON'T persist them — recomputing is
 * cheap and keeps the source of truth single (the raw inputs). If
 * weight changes, everything downstream just recomputes.
 */

const PROFILE_PK = 'me';

// ============================================================
// FORMULAS
// ============================================================
//
// Mifflin-St Jeor (1990) — the standard equation, more accurate than
// Harris-Benedict for non-obese adults:
//   BMR = 10*weight(kg) + 6.25*height(cm) - 5*age + s
//   where s = +5 for males, -161 for females.
//
// TDEE = BMR * activity multiplier.
// Calorie target = TDEE + user's calorie adjustment (negative = cut).

const ACTIVITY_MULTIPLIER: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very_active: 1.725,
  extremely_active: 1.9,
};

export function computeBMR(p: Pick<UserProfile, 'sex' | 'weightKg' | 'heightCm' | 'ageYears'>): number {
  const s = p.sex === 'male' ? 5 : -161;
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.ageYears + s;
}

export function computeTDEE(p: Pick<UserProfile, 'sex' | 'weightKg' | 'heightCm' | 'ageYears' | 'activityLevel'>): number {
  return computeBMR(p) * ACTIVITY_MULTIPLIER[p.activityLevel];
}

export interface ComputedTargets {
  bmrKcal: number;
  tdeeKcal: number;
  calorieTargetKcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
}

/**
 * All computed daily targets. UI calls this once per profile change.
 *
 * Macro logic:
 *   - Protein and fat are set as g/kg of bodyweight (stable across
 *     weight changes).
 *   - Carbs = remainder of calories after protein & fat are accounted.
 *   - 4 kcal/g for protein and carbs, 9 kcal/g for fat (standard).
 *
 * Edge case: if protein + fat alone exceed the calorie target (e.g.
 * extreme cut with high protein), carbs come out negative. We clamp
 * to 0 and let the UI flag it.
 */
export function computeTargets(p: UserProfile): ComputedTargets {
  const bmrKcal = computeBMR(p);
  const tdeeKcal = computeTDEE(p);
  const calorieTargetKcal = Math.round(tdeeKcal + p.calorieAdjustment);

  const proteinG = Math.round(p.proteinPerKg * p.weightKg);
  const fatG = Math.round(p.fatPerKg * p.weightKg);
  const proteinKcal = proteinG * 4;
  const fatKcal = fatG * 9;
  const carbsKcal = Math.max(0, calorieTargetKcal - proteinKcal - fatKcal);
  const carbsG = Math.round(carbsKcal / 4);

  return { bmrKcal: Math.round(bmrKcal), tdeeKcal: Math.round(tdeeKcal), calorieTargetKcal, proteinG, fatG, carbsG };
}

// ============================================================
// DEFAULTS for new users (used by onboarding)
// ============================================================

export const DEFAULT_CALORIE_ADJUSTMENT: Record<Goal, number> = {
  cut: -500,           // ~1 lb/week deficit
  maintain: 0,
  bulk: 250,           // lean bulk; aggressive bulks add fat fast
};

// Per Morton 2018 meta-analysis: ~1.6 g/kg is the ceiling for MPS
// benefit. We default slightly above (2.0) because most users won't
// hit their target perfectly and overshooting is harmless.
export const DEFAULT_PROTEIN_PER_KG = 2.0;
// Fat floor for hormonal health: ~0.8 g/kg is a reasonable minimum
// per ACSM. Higher fat = lower carbs = trade-off the user can adjust.
export const DEFAULT_FAT_PER_KG = 0.8;

// ============================================================
// REPOSITORY
// ============================================================

export async function getProfile(): Promise<UserProfile | null> {
  const row = await db.profile.get(PROFILE_PK);
  if (!row) return null;
  // Strip the synthetic 'id' field we added for storage.
  const { id: _id, ...profile } = row;
  return profile;
}

export async function saveProfile(p: UserProfile): Promise<void> {
  await db.profile.put({ ...p, id: PROFILE_PK, updatedAt: Date.now() });
}

/**
 * True if a profile has been completed. Used by the app entry point
 * to decide whether to route to onboarding.
 */
export async function hasProfile(): Promise<boolean> {
  return (await getProfile()) !== null;
}

/**
 * Construct a fresh profile object from onboarding form values.
 * Doesn't save — caller does that. Returning the object lets
 * the caller preview computed targets before persisting.
 */
export function buildProfile(input: {
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  bodyFatPercent?: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  units: 'metric' | 'imperial';
}): UserProfile {
  return {
    ...input,
    calorieAdjustment: DEFAULT_CALORIE_ADJUSTMENT[input.goal],
    proteinPerKg: DEFAULT_PROTEIN_PER_KG,
    fatPerKg: DEFAULT_FAT_PER_KG,
    updatedAt: Date.now(),
  };
}
