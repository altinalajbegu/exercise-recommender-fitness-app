import type { ActivationLevel, MovementPattern, Muscle, MuscleRegion, TrainingGoal } from '@/types';

/**
 * TRAINING RULES — the one place to edit muscle groups, set targets,
 * growth curves and main lifts. Everything else reads from here.
 *
 * Sources and how strong each one is:
 * https://claude.ai/artifact/6xYMcczZ3KZw5YjQ9a1fHk
 * "The meta-regression" below is Pelland et al., 67 studies on weekly
 * sets: https://sportrxiv.org/index.php/server/preprint/view/460
 */

// ============================================================
// COUNTING — what one set is worth
// ============================================================

/**
 * A set counts 1 for a muscle it mainly trains and 0.5 for one it assists.
 * Of the three options the meta-regression tested for assisting sets (0,
 * 0.5 and 1), 0.5 fit best. It's an average, not a law: rows grew biceps
 * 0.47 as much as curls did.
 */
export const SET_CREDIT: Record<ActivationLevel, number> = {
  primary: 1,
  secondary: 0.5,
  tertiary: 0,
};

/** For logs from before the app recorded sets. */
export const DEFAULT_SETS = 3;

// ============================================================
// MUSCLE GROUPS — what a weekly target applies to
// ============================================================
//
// A target belongs to a whole group, never to a section of it. Sections
// (upper chest, triceps long head) only steer which exercise is picked.

export type MuscleGroup =
  | 'chest' | 'back'
  | 'side_delts' | 'rear_delts' | 'front_delts'
  | 'biceps' | 'triceps'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves'
  | 'upper_traps' | 'lower_traps' | 'lower_back'
  | 'forearms' | 'inner_thighs' | 'outer_thighs' | 'abs';

export interface GroupRule {
  label: string;
  region: MuscleRegion;
  /** Its sections, or just the one muscle. */
  muscles: Muscle[];
  /**
   * true: the app works to fill it.
   * false: its sets are counted but never chased, unless it's all the
   * picked region has (a forearm day, a core day).
   * { without }: has a target only on days that don't train that region.
   */
  target: boolean | { without: MuscleRegion };
  /** Without a target today: the movement to offer as an optional extra once
   *  the session is complete. */
  extra?: MovementPattern;
  /** Trained before the small muscles, and always gets its full share. */
  large?: boolean;
  /** Not finished until one isolation exercise this week was aimed at this. */
  mustIsolate?: Muscle;
}

export const MUSCLE_GROUPS: Record<MuscleGroup, GroupRule> = {
  chest: { label: 'Chest', region: 'chest', muscles: ['upper_chest', 'mid_chest', 'lower_chest'], target: true, large: true },
  // One target for rows and pulldowns: no growth study was found either way.
  back: { label: 'Back', region: 'back', muscles: ['lats', 'mid_traps', 'rhomboids'], target: true, large: true },
  side_delts: { label: 'Side Delts', region: 'shoulders', muscles: ['side_delts'], target: true },
  rear_delts: { label: 'Rear Delts', region: 'shoulders', muscles: ['rear_delts'], target: true },
  // Bench alone grew these about 15%, so chest work covers them. A shoulder
  // day without chest work has nothing else that would. After chest work an
  // overhead press is an extra because it also works the side delts: about as
  // hard as a lateral raise (28% and 30% of max), against 5% for bench. That's
  // muscle activity in 13 men; no study was found that measured growth.
  // https://pmc.ncbi.nlm.nih.gov/articles/PMC7706677
  front_delts: { label: 'Front Delts', region: 'shoulders', muscles: ['front_delts'], target: { without: 'chest' }, extra: 'vertical_push' },
  biceps: { label: 'Biceps', region: 'biceps', muscles: ['biceps_long_head', 'biceps_short_head', 'brachialis'], target: true },
  // Bench grew the long head 2.1%, extensions 17.5%. Presses alone can fill
  // the count while that head barely grows.
  // https://fitchef.com/studies/compound-vs-isolation-exercises-hypertrophy/
  triceps: { label: 'Triceps', region: 'triceps', muscles: ['triceps_long_head', 'triceps_lateral_head', 'triceps_medial_head'], target: true, mustIsolate: 'triceps_long_head' },
  quads: { label: 'Quads', region: 'legs', muscles: ['quads'], target: true, large: true },
  hamstrings: { label: 'Hamstrings', region: 'legs', muscles: ['hamstrings'], target: true, large: true },
  glutes: { label: 'Glutes', region: 'legs', muscles: ['glutes'], target: true, large: true },
  calves: { label: 'Calves', region: 'legs', muscles: ['calves'], target: true },

  // No target. Inner thighs grow from squats. For traps, lower back and
  // forearms no growth study settles it, so this is a default, not a
  // finding. Outer thighs are NOT covered by squats: optional direct work.
  inner_thighs: { label: 'Inner Thighs', region: 'legs', muscles: ['adductors'], target: false },
  outer_thighs: { label: 'Outer Thighs', region: 'legs', muscles: ['abductors'], target: false },
  upper_traps: { label: 'Upper Traps', region: 'back', muscles: ['upper_traps'], target: false },
  lower_traps: { label: 'Lower Traps', region: 'back', muscles: ['lower_traps'], target: false },
  lower_back: { label: 'Lower Back', region: 'back', muscles: ['erectors'], target: false },
  forearms: { label: 'Forearms', region: 'forearms', muscles: ['forearms'], target: false },
  abs: { label: 'Abs', region: 'core', muscles: ['rectus_abdominis', 'obliques', 'transverse_abdominis'], target: false },
};

export const ALL_GROUPS = Object.keys(MUSCLE_GROUPS) as MuscleGroup[];

export const GROUP_OF = Object.fromEntries(
  ALL_GROUPS.flatMap((g) => MUSCLE_GROUPS[g].muscles.map((m) => [m, g]))
) as Record<Muscle, MuscleGroup>;

/** The groups a session on these regions works to finish. */
export function targetGroups(regions: MuscleRegion[]): MuscleGroup[] {
  return [...new Set(regions)].flatMap((region) => {
    const inRegion = ALL_GROUPS.filter((g) => MUSCLE_GROUPS[g].region === region);
    const targeted = inRegion.filter((g) => {
      const { target } = MUSCLE_GROUPS[g];
      return typeof target === 'boolean' ? target : !regions.includes(target.without);
    });
    return targeted.length > 0 ? targeted : inRegion;
  });
}

/** The groups that only get an optional extra today. None on a strength goal:
 *  there the overhead press is a main lift with sets of its own. */
export function extraGroups(regions: MuscleRegion[], goal: TrainingGoal): MuscleGroup[] {
  if (GOALS[goal].mainLift) return [];
  const targeted = targetGroups(regions);
  return ALL_GROUPS.filter((g) => {
    const { region, extra } = MUSCLE_GROUPS[g];
    return extra && regions.includes(region) && !targeted.includes(g);
  });
}

// ============================================================
// GOALS — weekly targets
// ============================================================

export interface SetRange {
  min: number;
  max: number;
}

export interface GoalRule {
  label: string;
  hint: string;
  /** Weekly sets for each muscle group. */
  group: SetRange;
  /** Weekly sets for each main lift. */
  mainLift?: SetRange;
  /** Fewest sets worth walking over to an exercise for. */
  minSetsPerExercise: number;
}

export const DEFAULT_GOAL: TrainingGoal = 'growth';

export const GOALS: Record<TrainingGoal, GoalRule> = {
  growth: {
    label: 'Muscle growth',
    hint: '10–18 sets a week for each muscle group.',
    // Measured on chest, quads, hamstrings, front delts, traps and arms.
    // Borrowed for back, glutes, calves, side and rear delts.
    group: { min: 10, max: 18 },
    minSetsPerExercise: 3,
  },
  strength: {
    label: 'Strength',
    hint: 'Heavy main lifts first, 4–6 sets a week each, then lighter support work.',
    // A guess. The closest study found, on powerlifters, says 1–3 accessory
    // exercises per lift but no set count:
    // https://pmc.ncbi.nlm.nih.gov/articles/PMC8435792
    // The top fits a muscle with two main lifts (back: rows and pull-ups).
    group: { min: 4, max: 14 },
    // Same study: 3–6 sets a week per lift is enough to get stronger.
    mainLift: { min: 4, max: 6 },
    minSetsPerExercise: 2,
  },
};

/** Past this, more sets for a muscle in one session stop showing a gain. Its
 *  authors call the cutoff somewhat arbitrary:
 *  https://sportrxiv.org/index.php/server/preprint/download/537/1148/1071 */
export const MAX_GROUP_SETS_PER_SESSION = 11;
/** Assisting sets alone never finish a muscle you chose to train, until it
 *  had its own exercise on this many days in the past week. Two is a judgment
 *  call. One review favors twice a week over once; a later one finds little
 *  difference when the weekly sets are equal.
 *  https://pubmed.ncbi.nlm.nih.gov/27102172/
 *  https://pubmed.ncbi.nlm.nih.gov/30236847/ */
export const DIRECT_DAYS_PER_WEEK = 2;
/** Used when the split doesn't say how often a region is trained. */
export const DEFAULT_SESSIONS_PER_WEEK = 2;

// ============================================================
// CURVES — what the next set is worth
// ============================================================
//
// The shapes that fit the meta-regression best: square root for growth,
// reciprocal for strength. Each is scaled to 1.0 at a reference dose.

/** Share of the growth you'd get at 18 weekly sets: 4 → 47%, 10 → 75%. */
export function growthValue(weeklySets: number): number {
  return Math.sqrt(Math.max(0, weeklySets) / GOALS.growth.group.max);
}

/**
 * Share of the strength you'd get at 5 weekly sets: 1 → 60%, 3 → 90%,
 * 10 → 109%, so nearly flat past 5. The paper's text gives the shape but no
 * coefficients; the +1, which gives zero sets a value, is ours.
 */
export function strengthValue(weeklySets: number): number {
  const sets = Math.max(0, weeklySets);
  return sets / (sets + 1) / (5 / 6);
}

// ============================================================
// MAIN LIFTS — strength goal only
// ============================================================
//
// In the order to do them. Within a lift the best option comes first; later
// ones are for beginners, missing equipment, or when it can't go first.
// Leg press isn't a squat option on purpose: it raised squat max 7.9%
// against 31.5% for squatting (26 untrained men). Counting rows and
// pull-ups as main lifts is a product choice, not a finding.

export type MainLift = 'squat' | 'hinge' | 'bench' | 'row' | 'overhead' | 'pullup';

export interface MainLiftRule {
  label: string;
  region: MuscleRegion;
  exerciseIds: string[];
  /** Loads the whole body: goes before the other lifts. */
  heavy?: boolean;
}

export const MAIN_LIFTS: Record<MainLift, MainLiftRule> = {
  squat: { label: 'Squat', region: 'legs', exerciseIds: ['barbell_squat', 'front_squat', 'goblet_squat'], heavy: true },
  hinge: { label: 'Deadlift or RDL', region: 'legs', exerciseIds: ['deadlift', 'romanian_deadlift', 'dumbbell_rdl'], heavy: true },
  bench: { label: 'Bench press', region: 'chest', exerciseIds: ['barbell_bench_press', 'dumbbell_bench_press'] },
  row: { label: 'Row', region: 'back', exerciseIds: ['barbell_row', 'single_arm_dumbbell_row'] },
  overhead: { label: 'Overhead press', region: 'shoulders', exerciseIds: ['overhead_press', 'seated_dumbbell_press'] },
  pullup: { label: 'Pull-up', region: 'back', exerciseIds: ['pullup', 'chinup', 'lat_pulldown'] },
};

/** Only full-body days reach this. Without it they'd ask for all six. */
export const MAX_MAIN_LIFTS_PER_SESSION = 4;

export const ALL_MAIN_LIFTS = Object.keys(MAIN_LIFTS) as MainLift[];

export function mainLiftOf(exerciseId: string): MainLift | undefined {
  return ALL_MAIN_LIFTS.find((l) => MAIN_LIFTS[l].exerciseIds.includes(exerciseId));
}
