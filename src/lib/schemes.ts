import type { Exercise } from '@/types';

/**
 * SUGGESTED SET / REP SCHEMES
 * ============================
 *
 * Pure function: given an exercise, return a suggested set/rep
 * scheme as a human-readable string ("3-4 × 6-8") and an RPE hint.
 *
 * Why derive vs store: 90+ exercises, each needs a scheme. Hand-
 * tagging is 90 chances to be wrong. Deriving from type + pattern +
 * difficulty captures 95% of cases correctly with one function.
 * For the 5% that need bespoke schemes (e.g., ab wheel needs more
 * reps than typical core work), we can override later.
 *
 * Research basis:
 *   - Schoenfeld 2017: 6-12 reps is the hypertrophy sweet spot
 *   - Krieger 2010 meta: 3+ sets per exercise beats 1-2 for growth
 *   - ACSM: heavier compounds → lower reps (3-6) for strength,
 *     moderate reps (8-12) for hypertrophy
 *   - Isolations / smaller muscles → higher reps (10-15+)
 *   - Calves and abs specifically: 12-20 reps because of fiber
 *     composition + leverage
 *
 * Honest caveat for users:
 * These are starting points, not gospel. A real coach would
 * adjust based on the lifter's experience, fatigue, weekly volume,
 * and RPE history. The scheme is labeled "Suggested" not
 * "Required" to make this clear in the UI.
 */

export interface SuggestedScheme {
  /** Display string: "3 × 8-12" or "4 × 5-8". */
  display: string;
  /** Number of sets shown in display. Used internally if needed. */
  sets: string;
  /** Rep range shown in display. */
  reps: string;
  /** Effort hint: how hard each set should be. RPE-style. */
  effort: string;
}

export function suggestedSchemeFor(exercise: Exercise): SuggestedScheme {
  // Abs and calves are their own thing — high rep, high frequency,
  // less neural fatigue per set. Match common programming.
  const muscles = exercise.activations.filter((a) => a.level === 'primary').map((a) => a.muscle);
  const isAbs = muscles.some((m) =>
    m === 'rectus_abdominis' || m === 'obliques' || m === 'transverse_abdominis'
  );
  const isCalves = muscles.some((m) => m === 'calves');
  const isForearms = muscles.some((m) => m === 'forearms');

  if (isAbs) {
    return {
      sets: '3',
      reps: '12-20',
      display: '3 × 12-20',
      effort: 'Take each set near failure',
    };
  }
  if (isCalves || isForearms) {
    return {
      sets: '3-4',
      reps: '10-15',
      display: '3-4 × 10-15',
      effort: 'Slow eccentric, full stretch',
    };
  }

  // Big compound, advanced difficulty → strength-leaning
  // (deadlift, back squat, front squat, weighted dips, etc.)
  if (exercise.type === 'compound' && exercise.difficulty === 'advanced') {
    return {
      sets: '3-5',
      reps: '3-6',
      display: '3-5 × 3-6',
      effort: 'Heavy, leave 1-2 reps in reserve',
    };
  }

  // Standard compound (bench, OHP, row, etc.) → hypertrophy range
  if (exercise.type === 'compound') {
    return {
      sets: '3-4',
      reps: '6-10',
      display: '3-4 × 6-10',
      effort: 'Heavy enough that last 2 reps are tough',
    };
  }

  // Isolation exercises → hypertrophy / volume work
  return {
    sets: '3',
    reps: '10-15',
    display: '3 × 10-15',
    effort: 'Take each set to within 1-2 reps of failure',
  };
}

/**
 * Default LOGGED set count for an exercise — the low end of the
 * scheme's set range ("3-4" → 3). This pre-fills the set stepper so
 * logging needs zero thought in the common case; the user only bumps
 * it if they did more/fewer. Falls back to 3 (the historical
 * SETS_PER_LOGGED_EXERCISE assumption) if the scheme can't be parsed.
 */
export function defaultSetsFor(scheme: SuggestedScheme): number {
  const n = parseInt(scheme.sets, 10);
  return Number.isFinite(n) && n > 0 ? n : 3;
}

/**
 * Default LOGGED reps for an exercise — the rounded midpoint of the
 * scheme's rep range ("6-10" → 8, "12-20" → 16). Exercise-aware for
 * free: abs/calves schemes are high-rep, compounds low-rep, so the
 * pre-filled value already lands in the right zone. Single rep ranges
 * ("12") return as-is; unparseable ranges fall back to 10.
 */
export function defaultRepsFor(scheme: SuggestedScheme): number {
  const nums = (scheme.reps.match(/\d+/g) ?? []).map(Number);
  if (nums.length === 0) return 10;
  if (nums.length === 1) return nums[0];
  return Math.round((nums[0] + nums[1]) / 2);
}
