/**
 * Core type definitions for the entire app.
 *
 * Design principle: types are the contract. Everything downstream
 * (repositories, recommender, UI) imports from here. If you change
 * a type, the compiler tells you everywhere that breaks.
 *
 * No runtime code here. Types only.
 */

// ============================================================
// MUSCLES
// ============================================================
//
// Why fine-grained? The whole product thesis is "you're missing
// sub-muscles you didn't realize." If we used coarse muscles like
// "back," we couldn't tell you that you missed lower traps.
//
// Why are some muscles in multiple regions (e.g., rear delts)?
// Because anatomically they belong to shoulders, but functionally
// people train them on back day. The region grouping is a UX hint,
// not an anatomical truth. An exercise just lists muscles; regions
// are derived for display.

export type Muscle =
  // Chest
  | 'upper_chest'
  | 'mid_chest'
  | 'lower_chest'
  // Back
  | 'lats'
  | 'upper_traps'
  | 'mid_traps'
  | 'lower_traps'
  | 'rhomboids'
  | 'erectors'
  // Shoulders
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  // Arms
  | 'biceps_long_head'
  | 'biceps_short_head'
  | 'brachialis'
  | 'triceps_long_head'
  | 'triceps_lateral_head'
  | 'triceps_medial_head'
  | 'forearms'
  // Legs
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'abductors'
  | 'calves'
  // Core
  | 'rectus_abdominis'
  | 'obliques'
  | 'transverse_abdominis';

export type MuscleRegion =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'legs'
  | 'core';

// Activation level for a muscle in a given exercise.
// - primary:  the main mover; this exercise was chosen FOR this muscle
// - secondary: meaningfully involved; gets real training stimulus
// - tertiary: stabilizer / minor synergist; minimal hypertrophy stimulus
//
// Why three levels and not just primary/secondary? Because the
// recommender needs to know that bench press hits triceps secondary
// (real stimulus) but front delts tertiary (don't count it as a
// shoulder workout). The distinction matters for coverage logic.
export type ActivationLevel = 'primary' | 'secondary' | 'tertiary';

export interface MuscleActivation {
  muscle: Muscle;
  level: ActivationLevel;
}

// ============================================================
// MOVEMENT PATTERNS
// ============================================================
//
// Why these? Because saying "you did two horizontal pulls, try a
// vertical pull" is more useful than just listing muscles. Patterns
// capture the angle/plane of force, which is the real lever for
// hitting muscles from different directions.

export type MovementPattern =
  | 'horizontal_push'   // bench press, push-ups
  | 'vertical_push'     // overhead press, dips (vertical-ish)
  | 'horizontal_pull'   // bent row, seated row
  | 'vertical_pull'     // pulldown, pull-up
  | 'squat'             // squat, leg press
  | 'hinge'             // deadlift, RDL, hip thrust
  | 'lunge'             // lunge, split squat, step-up
  | 'carry'             // farmer's walk
  | 'rotation'          // woodchop, russian twist
  | 'anti_rotation'     // pallof press, plank variations
  | 'isolation';        // single-joint: curls, raises, extensions

// ============================================================
// EQUIPMENT
// ============================================================
//
// Granular tags. The user's "available equipment" is a set; an
// exercise is shown if its required equipment is a subset of the
// user's available equipment. We assume full gym by default per
// the product spec but allow filtering for niche items.

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'cable'
  | 'machine'           // generic plate-loaded or selectorized machine
  | 'smith_machine'
  | 'bodyweight'
  | 'pullup_bar'
  | 'bench_flat'
  | 'bench_incline'
  | 'bench_decline'
  | 'squat_rack'
  | 'preacher_bench'
  | 'leg_press'
  | 'hack_squat'
  | 'lat_pulldown'
  | 'seated_row'
  | 't_bar'             // niche — flagged in product spec
  | 'landmine'
  | 'ez_bar'
  | 'kettlebell'
  | 'resistance_band'
  | 'glute_ham_developer'
  | 'reverse_hyper'
  | 'hyperextension_bench'
  | 'dip_bars';

// ============================================================
// EXERCISES
// ============================================================

export type ExerciseType = 'compound' | 'isolation';

// Difficulty here means "technical/skill demand," not effort.
// A novice doing leg extensions is fine; a novice doing a barbell
// squat is asking for injury. The recommender deprioritizes
// 'advanced' for users with low experience.
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export interface Exercise {
  id: string;
  name: string;
  type: ExerciseType;
  pattern: MovementPattern;
  difficulty: Difficulty;

  // The full activation profile. Order doesn't matter — the
  // recommender filters by `level`, not by position.
  activations: MuscleActivation[];

  // All equipment items required to perform this exercise. AND
  // semantics — you need ALL of them, not any.
  // E.g., barbell bench press needs [barbell, bench_flat].
  equipment: Equipment[];

  // Alternatives the user can swap to if they don't have the
  // equipment, want variety, or want a different stimulus angle.
  // These should hit similar muscles but may have different
  // movement patterns or equipment requirements.
  alternativeIds: string[];

  // Brief one-liner shown in the recommendation card. Why this
  // exercise is worth doing. NOT marketing fluff — actual technique
  // or anatomical insight.
  notes?: string;
}

// ============================================================
// LOGGING (workouts)
// ============================================================
//
// Logging granularity: exercise + SET COUNT + REPS (no weight yet).
//
// Decision revisited 2026-06-18 with the owner (this reopens the old
// "name only" lock): name-only made every weekly-volume number a proxy
// — each logged exercise was ASSUMED to be 3 sets — which undercut the
// volume-landmark and trend charts that the science leans on. We now
// record real sets + reps, but keep entry near-zero-friction by
// PRE-FILLING both from the exercise's suggested scheme (schemes.ts)
// and, on repeat logs, from the last time you did that lift. You only
// touch the steppers if you went off-plan.
//
// Weight is still deliberately OUT: it has no smart default on the
// first entry of a lift, so it's the only field with real friction —
// revisit only if progressive-overload tracking becomes a goal.
//
// `sets`/`reps` are OPTIONAL so logs written before this change (and
// pure-logic test fixtures) read back as the old implicit 3-set
// assumption via `?? SETS_PER_LOGGED_EXERCISE`. Reps feeds no volume
// math (volume is set-based) — it's a record + a light overload
// signal — so it's allowed to be absent.

export interface LoggedExercise {
  id: string;                    // unique per log entry
  exerciseId: string;            // FK to Exercise.id
  sessionId: string;             // FK to WorkoutSession.id
  loggedAt: number;              // epoch ms — order matters within a session
  sets?: number;                 // working sets; scheme-default, fallback 3
  reps?: number;                 // representative reps/set; scheme midpoint
}

export interface WorkoutSession {
  id: string;
  date: string;                  // ISO date "YYYY-MM-DD" (local)
  targetRegions: MuscleRegion[]; // what the user picked: e.g., ['back', 'arms']
  startedAt: number;             // epoch ms
  endedAt?: number;              // epoch ms, undefined while in progress
  // Exercises live in their own table keyed by sessionId — we don't
  // embed them here so we can query/update them independently.
}

// A logged exercise flattened with the local DATE of the session it
// belongs to. The transport shape between the workout repository (which
// joins logs to their session's date) and pure-logic trend bucketing,
// so the lib never has to know how logs map to days.
export interface TrainingLogEntry {
  date: string;                  // "YYYY-MM-DD" (local), from the session
  exerciseId: string;            // FK to Exercise.id
  sets?: number;                 // working sets for this log (default 3 if absent)
}

// ============================================================
// SPLIT (weekly schedule)
// ============================================================
//
// The user's default weekly plan. e.g.,
//   Mon: chest + triceps
//   Tue: back + biceps
//   Wed: rest
//   Thu: legs + core
//   ...
// Used to PRE-FILL the target regions when starting a session on
// a given day. Always overridable — the user can do a different
// muscle group than their split says.

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0=Sunday … 6=Saturday

export interface SplitDay {
  day: DayOfWeek;
  targetRegions: MuscleRegion[]; // empty array = rest day
  label?: string;                // optional user label e.g. "Push", "Pull"
}

export interface WeeklySplit {
  id: string;
  name: string;                  // e.g., "PPL", "My PPL", "Bro Split v3"
  days: SplitDay[];              // exactly 7 entries, one per day
  isActive: boolean;             // user can have multiple, one is the active default
  createdAt: number;
}

// ============================================================
// PROFILE (TDEE inputs and goals)
// ============================================================

export type Sex = 'male' | 'female';
export type ActivityLevel =
  | 'sedentary'        // desk job, no exercise          — multiplier 1.2
  | 'light'            // light exercise 1–3 days/wk     — 1.375
  | 'moderate'         // moderate exercise 3–5 days/wk  — 1.55
  | 'very_active'      // hard exercise 6–7 days/wk      — 1.725
  | 'extremely_active' // physical job + training        — 1.9

export type Goal = 'cut' | 'maintain' | 'bulk';

export interface UserProfile {
  // Body
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  bodyFatPercent?: number;       // optional; used for lean-mass-based protein
  activityLevel: ActivityLevel;

  // Goals
  goal: Goal;
  // Calorie surplus/deficit in kcal/day. Default by goal:
  //   cut: -500, maintain: 0, bulk: +250
  // Editable by user — these are starting points, not gospel.
  calorieAdjustment: number;

  // Macro split. Stored as grams/kg (more stable than %s when weight
  // changes). Defaults applied at profile creation:
  //   protein: 2.0 g/kg (~0.91 g/lb) — Morton et al. 2018 ceiling
  //   fat:     0.8 g/kg
  //   carbs:   remainder of calorie target
  proteinPerKg: number;
  fatPerKg: number;

  // UX
  units: 'metric' | 'imperial';  // controls display only; storage is metric
  /** Display name. Optional — falls back to "there" in greetings. */
  name?: string;

  updatedAt: number;
}

// ============================================================
// NUTRITION
// ============================================================

export type MealCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack';

// A "food" is a reusable item the user has saved. e.g., "6oz chicken
// breast" with its macros. They can save what they eat repeatedly
// to avoid re-entering or re-AI-estimating each time.
export interface Food {
  id: string;
  name: string;
  // Macros for ONE serving as defined by `servingDescription`.
  servingDescription: string;    // e.g., "1 cup", "100g", "1 medium"
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  // How this food was created — useful for showing "AI estimated"
  // badges and for letting the user re-estimate if desired.
  source: 'manual' | 'ai_estimated' | 'demo';
  createdAt: number;
}

// A meal entry is "I ate X today." It either references a saved
// Food (foodId) OR is a one-off entry with macros embedded directly.
// We don't force everything to be a saved Food because the most
// common case is "I ate a chipotle bowl, AI tell me macros, log it,
// never see this exact thing again."
export interface MealEntry {
  id: string;
  date: string;                  // "YYYY-MM-DD" (local)
  category: MealCategory;
  description: string;           // free text the user wrote / picked
  foodId?: string;               // if from saved Foods
  servings: number;              // multiplier on the food's macros
  // Embedded macros (computed at log time). We store these directly
  // even when foodId is set, so editing a Food later doesn't
  // retroactively change historical logs.
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: 'manual' | 'ai_estimated' | 'saved_food' | 'demo';
  loggedAt: number;
}

// ============================================================
// RECOMMENDER OUTPUT
// ============================================================
//
// What the engine returns. Each recommendation includes the
// exercise, a score, and HUMAN-READABLE reasoning. The reasoning
// is the product — without it, recommendations are a black box.

export interface ExerciseRecommendation {
  exercise: Exercise;
  score: number;                 // raw score (debug / sorting)
  matchScore: number;            // normalized 0-100 for display
  matchTier: 'strong' | 'good' | 'decent';
  reasons: string[];             // 1–3 short reasons; shown in UI
  // Which uncovered muscles this exercise fills. Used for UI
  // grouping and for showing the user *why* the recommendation.
  fillsMuscles: Muscle[];
  // Functionally similar exercises the user can swap to (e.g.,
  // "Barbell Shrug" might list "Dumbbell Shrug" here). These
  // came from variant deduplication during ranking.
  variantIds: string[];
}

// Coverage of a session: which muscles in the target regions
// have been hit and at what level. This is a derived value
// (computed from logged exercises) but we expose it as a type
// because the UI shows it directly.
export interface MuscleCoverage {
  muscle: Muscle;
  region: MuscleRegion;
  // Highest activation level hit so far. undefined = not hit.
  // We collapse multiple hits to "best" because doing two
  // tertiary-activation exercises for a muscle isn't really
  // "covering" it the way one primary does.
  bestActivation?: ActivationLevel;
  // Which logged exercises hit this muscle (for tooltips).
  hitByExerciseIds: string[];
}
