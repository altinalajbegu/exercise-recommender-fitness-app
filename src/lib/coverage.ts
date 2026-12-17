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
// Large movers (LARGE_MOVERS below) need ~two direct exercises per session:
// 10+ weekly sets (Schoenfeld 2017) over ~2 sessions/week (Schoenfeld 2016
// frequency meta-analysis) ≈ 5-6 sets a session. One 3-set exercise = 3.0.
const COVERAGE_TIER_LARGE = 6.0;

// DIRECT-WORK REQUIREMENT (target muscles only).
// If you deliberately TARGET a muscle today, spillover alone shouldn't mark
// it "done" — you chose to train it, so you want direct (primary) work.
// Example: on a push day, benching hits triceps as a SECONDARY; the old model
// let ~2 presses "cover" triceps (LOW threshold 2.0) and stopped recommending
// triceps isolations. Now, until a target muscle gets at least one PRIMARY
// hit, its effective threshold is raised by this bump — so secondary spillover
// can't quietly satisfy it, and the recommender keeps surfacing direct work.
// Incidental (non-target) muscles are unaffected; this lives in regionCoverage.
const DIRECT_WORK_THRESHOLD_BUMP = 2.0;

// ACCESSORY MUSCLES — trained mostly as a by-product of the main lifts,
// so they never *drive* exercise choice: no direct-work bump, and the
// recommender halves their gap-fill pull. Encodes the exercise-order
// principle "large before small, multi-joint before single-joint"
// (ACSM 2009 progression position stand; Simão et al. 2012 review).
// Without this, every back/leg/core sub-muscle demanded its own direct
// exercise, so pull days chased traps (shrugs, Kelso, rack pulls)
// instead of a vertical pull, and leg days put hip abduction + calf
// raises ahead of leg press. They still get filled, just later.
export const ACCESSORY_MUSCLES: ReadonlySet<Muscle> = new Set<Muscle>([
  'upper_traps', 'mid_traps', 'lower_traps', 'rhomboids', 'erectors',
  'lower_chest', 'brachialis',
  'calves', 'adductors', 'abductors',
  'transverse_abdominis',
]);

// LARGE MOVERS — the driver muscles of the large groups (chest, back,
// thighs). While any targeted one is still under-covered, the recommender
// defers exercises that train only smaller muscles: same exercise-order
// principle as above. Keeps core work last on legs+core days and curls
// behind the back work on pull days, without special-casing either.
export const LARGE_MOVERS: ReadonlySet<Muscle> = new Set<Muscle>([
  'upper_chest', 'mid_chest', 'lats', 'quads', 'glutes', 'hamstrings',
]);

export const MUSCLE_COVERAGE_THRESHOLD: Record<Muscle, number> = {
  // Chest — one muscle modelled as heads, and every press hits two of
  // them (3 primary + 1.5 secondary). HIGH (4.0) per head means a flat +
  // an incline press covers chest — the same two-exercise bar as the
  // other large movers. LARGE (6.0) per head would demand ~4 chest lifts.
  // Lower chest is an accessory (dips/decline are optional).
  upper_chest: COVERAGE_TIER_HIGH,
  mid_chest: COVERAGE_TIER_HIGH,
  lower_chest: COVERAGE_TIER_STANDARD,
  // Back — lats and lower traps need direct work; mid-back gets hit
  // by any horizontal pull; erectors get indirect from compounds.
  lats: COVERAGE_TIER_LARGE,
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
  quads: COVERAGE_TIER_LARGE,
  hamstrings: COVERAGE_TIER_LARGE,
  glutes: COVERAGE_TIER_LARGE,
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
// SETS_PER_LOGGED_EXERCISE is the DEFAULT/FALLBACK set count, used only
// when a log has no recorded `sets` — i.e. logs from before set
// tracking (the v3 migration backfills these) and pure-logic test
// fixtures. Live logs now carry their real set count, which the volume
// functions below prefer via `log.sets ?? SETS_PER_LOGGED_EXERCISE`.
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
 * Session coverage is binary-ish (is this muscle stimulated, and how
 * directly) — it drives the body map, not volume — so we dedupe by
 * exerciseId. Adding sets is done by adjusting a log's set count, not
 * by logging the exercise twice, so a duplicate log stays meaningless
 * here. (Weekly VOLUME, which does care about set counts, is below.)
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
    effectiveThreshold: number;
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
    // Target-aware: a deliberately-targeted muscle isn't "well covered"
    // from secondary spillover alone — it needs at least one direct
    // (primary) hit. Until then, raise the bar so the recommender keeps
    // pushing direct work. `effectiveThreshold` also drives the gap used
    // for ranking (see findUnderCoveredMuscles); `threshold` stays the
    // base value for display (the body-map tick).
    const gotPrimary = existing?.bestActivation === 'primary';
    const effectiveThreshold =
      gotPrimary || ACCESSORY_MUSCLES.has(muscle)
        ? threshold
        : threshold + DIRECT_WORK_THRESHOLD_BUMP;
    return {
      muscle,
      region: MUSCLE_REGION[muscle],
      bestActivation: existing?.bestActivation,
      hitByExerciseIds: existing?.hitByExerciseIds ?? [],
      coverageScore: score,
      threshold,
      effectiveThreshold,
      isWellCovered: score >= effectiveThreshold,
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
      // Gap is measured against the EFFECTIVE threshold so a target
      // muscle that's only had spillover (no direct work) keeps a
      // positive gap and stays in the recommendation pool.
      gap: c.effectiveThreshold - c.coverageScore,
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
        (log.sets ?? SETS_PER_LOGGED_EXERCISE) *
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

// ============================================================
// WEEKLY VOLUME LANDMARKS (per muscle group)
// ============================================================
//
// The flat 10-set floor is a useful first approximation, but real
// volume tolerance is PER MUSCLE GROUP. Renaissance Periodization
// (Israetel) popularized "volume landmarks" — weekly working-set
// ranges that bound productive training:
//
//   MEV — Minimum Effective Volume: growth starts here. Below it
//         you're maintaining at best.
//   MAV — Maximum Adaptive Volume: the sweet spot. The most you
//         can grow from while still recovering. Aim here.
//   MRV — Maximum Recoverable Volume: the ceiling. Past it, sets
//         add fatigue without extra growth (junk volume).
//
// So the productive band is MEV→MRV, with MAV the target inside it.
//
// Honesty caveats (the owner surfaces citations as credibility, so
// these matter): RP's published landmarks are per muscle (chest,
// back, biceps, …). Our `chest/back/shoulders/biceps/triceps/
// forearms/core` map ~1:1. `legs` is a COMBINED group (quads +
// hamstrings + glutes + calves), so its group landmarks are a rough
// aggregate, not a single RP figure. The drilldown shows each leg
// muscle against its OWN landmark (MUSCLE_VOLUME_LANDMARKS below) so the
// aggregate can't hide an untrained head.
// These are population ranges; individual MRV varies and is found by
// pushing volume until recovery suffers. Tunable.
export interface VolumeLandmarks {
  mev: number; // growth floor
  mav: number; // sweet-spot target
  mrv: number; // recoverable ceiling
}

export const REGION_VOLUME_LANDMARKS: Record<MuscleRegion, VolumeLandmarks> = {
  chest: { mev: 10, mav: 18, mrv: 22 },
  back: { mev: 10, mav: 19, mrv: 25 },
  shoulders: { mev: 10, mav: 18, mrv: 26 }, // side/rear delts drive the need
  biceps: { mev: 8, mav: 15, mrv: 24 },
  triceps: { mev: 6, mav: 12, mrv: 18 }, // gets indirect work from pressing
  forearms: { mev: 4, mav: 9, mrv: 16 }, // lots of incidental grip work
  legs: { mev: 12, mav: 20, mrv: 28 }, // rough roll-up; see MUSCLE_VOLUME_LANDMARKS
  core: { mev: 6, mav: 16, mrv: 25 }, // also hit indirectly by compounds
};

// Per-muscle landmarks for muscles that have their OWN published RP
// figure AND whose region-level aggregate hides real imbalance —
// currently the LEG muscles. The `legs` bar rolls quads+hams+glutes+
// calves into one, so it can read "productive" while three of the four
// sit untrained; the weekly-sets drilldown uses these to show each leg
// muscle against its own MEV/MAV/MRV. Muscles with no entry here
// (adductors/abductors, and other groups' heads that lack a separate RP
// figure) fall back to the plain distribution view. Weekly DIRECT sets,
// per RP/Israetel; tunable.
export const MUSCLE_VOLUME_LANDMARKS: Partial<Record<Muscle, VolumeLandmarks>> = {
  quads: { mev: 8, mav: 14, mrv: 20 },
  hamstrings: { mev: 6, mav: 11, mrv: 18 },
  glutes: { mev: 4, mav: 10, mrv: 16 }, // low direct MEV — lots of indirect work
  calves: { mev: 8, mav: 14, mrv: 20 },
};

// Below MEV you're not maximizing growth; MEV→MRV is the productive
// range; past MRV is overreaching. MAV is the target tick inside the
// productive band, not its own zone.
export type VolumeZone = 'under' | 'productive' | 'over';
export function classifyVolume(sets: number, lm: VolumeLandmarks): VolumeZone {
  if (sets < lm.mev) return 'under';
  if (sets > lm.mrv) return 'over';
  return 'productive';
}

/**
 * Weekly DIRECT working sets per muscle GROUP — the unit lifters
 * actually count ("I did 16 sets of back this week") and the unit RP
 * landmarks are defined in.
 *
 * Counting rule: each logged exercise contributes SETS_PER_LOGGED_
 * EXERCISE sets to a region ONCE if it's a PRIMARY mover for any
 * muscle in that region. Counting per-region (not per-muscle-head)
 * is what avoids double-counting an exercise that's primary on two
 * heads of the same group (e.g. a press primary on mid + lower chest
 * would otherwise count twice). Secondary/tertiary spillover is not
 * "direct" work, matching how the literature counts sets.
 *
 * An exercise primary in two DIFFERENT regions (rare) counts toward
 * both — it genuinely is direct work for each.
 */
export function computeWeeklyGroupVolume(
  weekLogged: LoggedExercise[]
): Map<MuscleRegion, number> {
  const volume = new Map<MuscleRegion, number>();
  for (const log of weekLogged) {
    const ex = getExercise(log.exerciseId);
    if (!ex) continue;
    const primaryRegions = new Set<MuscleRegion>();
    for (const act of ex.activations) {
      if (act.level === 'primary') {
        primaryRegions.add(MUSCLE_REGION[act.muscle]);
      }
    }
    const setCount = log.sets ?? SETS_PER_LOGGED_EXERCISE;
    for (const region of primaryRegions) {
      volume.set(region, (volume.get(region) ?? 0) + setCount);
    }
  }
  return volume;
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
