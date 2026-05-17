import type {
  Muscle,
  MuscleRegion,
  ActivationLevel,
  MuscleCoverage,
  LoggedExercise,
} from '@/types';
import { MUSCLE_REGION, musclesInRegion } from '@/data/muscles';
import { getExercise } from '@/data/exercises';

/**
 * MUSCLE COVERAGE ENGINE — two layers, two timescales:
 *
 *   1. SESSION coverage: "what's hit RIGHT NOW in today's session"
 *      → drives the body-map and within-session recommendations
 *
 *   2. WEEKLY coverage: "set-equivalents accumulated over rolling 7 days"
 *      → biases recommendations toward muscles lagging on the week
 *
 * Why both: the user's target says "today is back day," but if back
 * was already trained yesterday, hammering the same muscles fights
 * recovery. We don't FORBID it — we shift toward back muscles that
 * are actually lagging in weekly volume.
 *
 * Honest caveat: per-muscle SESSION thresholds aren't in peer-reviewed
 * literature. Weekly set targets (10-20 sets/muscle, Schoenfeld 2017)
 * are. Session thresholds here extrapolate from weekly research and
 * biomechanical reasoning about indirect stimulus. Tunable.
 */

// ============================================================
// PER-MUSCLE COVERAGE THRESHOLDS (spillover-based tiers)
// ============================================================
const COVERAGE_TIER_LOW = 2.0;       // heavy indirect stimulus → less direct work needed
const COVERAGE_TIER_STANDARD = 3.0;  // moderate indirect stimulus
const COVERAGE_TIER_HIGH = 4.0;      // little indirect stimulus → needs deliberate work

export const MUSCLE_COVERAGE_THRESHOLD: Record<Muscle, number> = {
  // Chest — differentiated by spillover from typical pressing.
  // Upper chest needs deliberate work (incline angles); mid chest gets
  // hammered by any horizontal press → low threshold; lower chest sits
  // between the two (decline is real but not common in most programs).
  upper_chest: COVERAGE_TIER_HIGH,
  mid_chest: COVERAGE_TIER_LOW,
  lower_chest: COVERAGE_TIER_STANDARD,
  // Back — lats and lower traps need direct work; mid-back gets hit
  // by any horizontal pull; erectors get indirect from compounds.
  lats: COVERAGE_TIER_HIGH,
  upper_traps: COVERAGE_TIER_STANDARD,
  mid_traps: COVERAGE_TIER_STANDARD,
  lower_traps: COVERAGE_TIER_HIGH,
  rhomboids: COVERAGE_TIER_STANDARD,
  erectors: COVERAGE_TIER_STANDARD,
  // Shoulders — front delts get hit by every press; side delts get
  // almost nothing indirect; rear delts notoriously under-trained.
  front_delts: COVERAGE_TIER_STANDARD,
  side_delts: COVERAGE_TIER_HIGH,
  rear_delts: COVERAGE_TIER_HIGH,
  // Arms
  biceps_long_head: COVERAGE_TIER_STANDARD,
  biceps_short_head: COVERAGE_TIER_STANDARD,
  brachialis: COVERAGE_TIER_HIGH,
  triceps_long_head: COVERAGE_TIER_LOW,
  triceps_lateral_head: COVERAGE_TIER_LOW,
  triceps_medial_head: COVERAGE_TIER_LOW,
  forearms: COVERAGE_TIER_HIGH,
  // Legs
  quads: COVERAGE_TIER_STANDARD,
  hamstrings: COVERAGE_TIER_HIGH,
  glutes: COVERAGE_TIER_HIGH,
  adductors: COVERAGE_TIER_STANDARD,
  abductors: COVERAGE_TIER_STANDARD,
  calves: COVERAGE_TIER_HIGH,
  // Core
  rectus_abdominis: COVERAGE_TIER_STANDARD,
  obliques: COVERAGE_TIER_HIGH,
  transverse_abdominis: COVERAGE_TIER_HIGH,
};

// Activation weights — chosen so that:
//   1 primary (3.0) covers a STANDARD muscle (threshold 3.0)
//   2 secondaries (3.0) also cover a STANDARD muscle
//   1 secondary alone (1.5) does NOT cover anything
//   tertiaries are essentially irrelevant
export const ACTIVATION_WEIGHT: Record<ActivationLevel, number> = {
  primary: 3,
  secondary: 1.5,
  tertiary: 0.3,
};

// === Weekly volume (sets/week) — research-backed ===
// Per Pelland 2024 meta-regression: count fractional sets where
// primary movers = 1.0, secondary = 0.5, tertiary ≈ 0.
// Industry default: ~3 working sets per logged exercise.
export const SETS_PER_LOGGED_EXERCISE = 3;
export const FRACTIONAL_SET_PER_ACTIVATION: Record<ActivationLevel, number> = {
  primary: 1.0,
  secondary: 0.5,
  tertiary: 0.0,
};
// Per Schoenfeld 2017: 10-20 sets/wk is the productive range for
// trained individuals. We use 10 as our floor, 20 as our ceiling.
export const WEEKLY_VOLUME_FLOOR_SETS = 10;
export const WEEKLY_VOLUME_CEILING_SETS = 20;

// ============================================================
// HELPERS
// ============================================================
function maxLevel(
  a: ActivationLevel | undefined,
  b: ActivationLevel
): ActivationLevel {
  if (!a) return b;
  const order: ActivationLevel[] = ['tertiary', 'secondary', 'primary'];
  return order.indexOf(a) > order.indexOf(b) ? a : b;
}

// ============================================================
// SESSION COVERAGE (today's session)
// ============================================================

/**
 * Coverage map from logged exercises in the CURRENT session.
 * Re-logging the same exercise doesn't double-count — per the user's
 * decision, since we don't track sets a duplicate log is meaningless.
 */
export function computeCoverage(
  logged: LoggedExercise[]
): Map<Muscle, MuscleCoverage> {
  const coverage = new Map<Muscle, MuscleCoverage>();
  const seenExerciseIds = new Set<string>();

  for (const log of logged) {
    if (seenExerciseIds.has(log.exerciseId)) continue;
    seenExerciseIds.add(log.exerciseId);

    const exercise = getExercise(log.exerciseId);
    if (!exercise) continue;

    for (const activation of exercise.activations) {
      const existing = coverage.get(activation.muscle);
      coverage.set(activation.muscle, {
        muscle: activation.muscle,
        region: MUSCLE_REGION[activation.muscle],
        bestActivation: maxLevel(existing?.bestActivation, activation.level),
        hitByExerciseIds: existing
          ? [...existing.hitByExerciseIds, log.exerciseId]
          : [log.exerciseId],
      });
    }
  }
  return coverage;
}

export function muscleCoverageScore(
  muscle: Muscle,
  logged: LoggedExercise[]
): number {
  const seenExerciseIds = new Set<string>();
  let score = 0;
  for (const log of logged) {
    if (seenExerciseIds.has(log.exerciseId)) continue;
    seenExerciseIds.add(log.exerciseId);
    const ex = getExercise(log.exerciseId);
    if (!ex) continue;
    const activation = ex.activations.find((a) => a.muscle === muscle);
    if (activation) score += ACTIVATION_WEIGHT[activation.level];
  }
  return score;
}

export function thresholdFor(muscle: Muscle): number {
  return MUSCLE_COVERAGE_THRESHOLD[muscle];
}

/**
 * Everything the body-map UI needs: coverage for every muscle in the
 * target regions, including cold (score=0) ones.
 */
export function regionCoverage(
  targetRegions: MuscleRegion[],
  logged: LoggedExercise[]
): Array<
  MuscleCoverage & {
    coverageScore: number;
    threshold: number;
    isWellCovered: boolean;
  }
> {
  const coverage = computeCoverage(logged);
  const targetMuscles = new Set<Muscle>();
  for (const region of targetRegions) {
    for (const muscle of musclesInRegion(region)) {
      targetMuscles.add(muscle);
    }
  }
  return Array.from(targetMuscles).map((muscle) => {
    const existing = coverage.get(muscle);
    const score = muscleCoverageScore(muscle, logged);
    const threshold = MUSCLE_COVERAGE_THRESHOLD[muscle];
    return {
      muscle,
      region: MUSCLE_REGION[muscle],
      bestActivation: existing?.bestActivation,
      hitByExerciseIds: existing?.hitByExerciseIds ?? [],
      coverageScore: score,
      threshold,
      isWellCovered: score >= threshold,
    };
  });
}

export function findUnderCoveredMuscles(
  targetRegions: MuscleRegion[],
  logged: LoggedExercise[]
): Array<{
  muscle: Muscle;
  region: MuscleRegion;
  coverageScore: number;
  threshold: number;
  gap: number;
}> {
  return regionCoverage(targetRegions, logged)
    .filter((c) => !c.isWellCovered)
    .map((c) => ({
      muscle: c.muscle,
      region: c.region,
      coverageScore: c.coverageScore,
      threshold: c.threshold,
      gap: c.threshold - c.coverageScore,
    }))
    .sort((a, b) => b.gap - a.gap);
}

// ============================================================
// WEEKLY VOLUME (rolling 7 days)
// ============================================================

/**
 * Approximate weekly set-equivalents per muscle from ALL exercises
 * logged in the past 7 days (across multiple sessions).
 *
 * Caller filters logs to "last 7 days." Duplicates ARE counted here —
 * doing barbell bench Monday AND Thursday is 6 weekly sets, not 3.
 */
/**
 * Compute weekly per-muscle volume in fractional sets.
 *
 * Two modes:
 *   - includeSecondary=true (default): primary = 1.0/set, secondary
 *     = 0.5/set, tertiary = 0. Captures total stimulus including
 *     incidental work from compounds. The original behavior.
 *   - includeSecondary=false: only count exercises where the muscle
 *     is primary (1.0/set). Matches how research literature counts
 *     "direct sets" — the mental model most lifters use.
 *
 * For dashboard display, "direct only" is the more intuitive default
 * because it aligns with how 10-sets/week recommendations are phrased.
 */
export function computeWeeklyVolume(
  weekLogged: LoggedExercise[],
  options: { includeSecondary?: boolean } = {}
): Map<Muscle, number> {
  const includeSecondary = options.includeSecondary ?? true;
  const volume = new Map<Muscle, number>();
  for (const log of weekLogged) {
    const ex = getExercise(log.exerciseId);
    if (!ex) continue;
    for (const activation of ex.activations) {
      // Skip non-primary activations when in direct-only mode
      if (!includeSecondary && activation.level !== 'primary') continue;
      const contribution =
        SETS_PER_LOGGED_EXERCISE *
        FRACTIONAL_SET_PER_ACTIVATION[activation.level];
      if (contribution === 0) continue;
      volume.set(
        activation.muscle,
        (volume.get(activation.muscle) ?? 0) + contribution
      );
    }
  }
  return volume;
}

export type WeeklyStatus = 'behind' | 'on_track' | 'ahead';
export function weeklyStatusFor(setsThisWeek: number): WeeklyStatus {
  if (setsThisWeek < WEEKLY_VOLUME_FLOOR_SETS) return 'behind';
  if (setsThisWeek > WEEKLY_VOLUME_CEILING_SETS) return 'ahead';
  return 'on_track';
}

/**
 * GLOBAL coverage — returns coverage data for EVERY muscle that has
 * been touched by the logged exercises (regardless of target region).
 *
 * Used by the body map to render incidental activation: when a
 * compound exercise on back day stimulates front delts as a secondary,
 * we want to show that on the visualization (in muted color) rather
 * than rendering the front delt region as completely cold.
 *
 * Returns the same shape as regionCoverage so callers can use both
 * outputs interchangeably. The difference is which muscles are
 * INCLUDED, not the structure of each entry.
 */
export function globalCoverage(
  logged: LoggedExercise[]
): Array<
  MuscleCoverage & {
    coverageScore: number;
    threshold: number;
    isWellCovered: boolean;
  }
> {
  const coverage = computeCoverage(logged);
  return Array.from(coverage.keys()).map((muscle) => {
    const existing = coverage.get(muscle);
    const score = muscleCoverageScore(muscle, logged);
    const threshold = MUSCLE_COVERAGE_THRESHOLD[muscle];
    return {
      muscle,
      region: MUSCLE_REGION[muscle],
      bestActivation: existing?.bestActivation,
      hitByExerciseIds: existing?.hitByExerciseIds ?? [],
      coverageScore: score,
      threshold,
      isWellCovered: score >= threshold,
    };
  });
}
