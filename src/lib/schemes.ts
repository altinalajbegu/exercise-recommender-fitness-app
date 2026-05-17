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
