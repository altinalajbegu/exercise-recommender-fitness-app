import type {
  Exercise,
  ExerciseRecommendation,
  LoggedExercise,
  MovementPattern,
  Muscle,
} from '@/types';
import { getExercise } from '@/data/exercises';
import { MUSCLE_LABEL } from '@/data/muscles';
import {
  GOALS,
  GROUP_OF,
  growthValue,
  MAIN_LIFTS,
  MAX_GROUP_SETS_PER_SESSION,
  MUSCLE_GROUPS,
  SET_CREDIT,
} from './goals';
import { suggestedSchemeFor } from './schemes';
import {
  isNewMovement,
  isPrimaryOn,
  MAX_SETS_PER_EXERCISE,
  planSession,
  type GroupStatus,
  type OpenLift,
  type PlanOptions,
  type SessionPlan,
} from './sessionPlan';
import { groupLevels, setsOf } from './volume';

/**
 * EXERCISE RECOMMENDER v3
 * =======================
 *
 * Pure function. Same inputs → same outputs.
 *
 * It answers one question: which exercise's next few sets are worth the
 * most, given every set done this week? Muscle groups, targets and curves
 * live in goals.ts. What today still needs, and which exercises could fill
 * it, comes from sessionPlan.ts.
 *
 * Order of the list:
 *   1. Strength goal: main lifts still open, in the plan's order.
 *   2. Exercises for large muscles, until those have their sets.
 *   3. Exercises for small muscles.
 * What you do first gains the most strength. For growth, order made no
 * difference (https://pubmed.ncbi.nlm.nih.gov/32077380/): there, 2 before 3
 * only makes sure a session cut short has done the big muscles.
 *
 * Within 2 and 3, by score:
 *   - Set value: gain from the next sets along the growth curve
 *   - First direct exercise for a muscle today
 *   - Section steer: the angle this group has had least of
 *   - Sequencing: open with compounds, never an advanced one late
 *   - New movement pattern
 *   - Off-target cost and week-to-week variety
 *
 * Near-duplicates are then collapsed, so the top N are N distinct ideas
 * with the rest offered as swaps.
 */

export interface RecommenderOptions extends PlanOptions {
  limit?: number;
}

// === Scoring weights — every value is a tunable product decision ===
// Each one was switched off in 576 simulated sessions (5 splits, 3 gyms,
// both goals); the ones that changed nothing useful were removed.

// Sets used to compare exercises. Not what the user is told to do.
const COMPARE_SETS = 3;
// 3 direct sets on an untrained muscle are worth 0.41 on the curve, so ~4.
const SET_VALUE_WEIGHT = 10;
// Every muscle gets its first exercise before one gets its second, so a
// session cut short has still trained everything.
const FIRST_DIRECT_BONUS = 1.0;
// Sections choose between exercises for a group; they never add volume.
// Incline presses grew the upper chest more than flat ones did:
// https://pmc.ncbi.nlm.nih.gov/articles/PMC7449336
const SECTION_STEER_BONUS = 1.5;
// Sections other work already covers. Exercises aimed only at them (dip,
// decline press, hammer curl) come after the rest: incline before dips.
// Flat and decline presses worked the lower chest equally:
// https://pmc.ncbi.nlm.nih.gov/articles/PMC5504579
// For the brachialis, no study found settles it.
const MINOR_SECTIONS: ReadonlySet<Muscle> = new Set<Muscle>(['lower_chest', 'brachialis']);
const MINOR_SECTION_PENALTY = 1.5;
// Large muscles only: a row after a pulldown, a hinge after a squat.
const NEW_PATTERN_BONUS = 1.5;
// Big enough that a chest day opens with a press, not a cable fly.
const EARLY_COMPOUND_BONUS = 2.5;
// Big enough to exclude heavy barbell lifts once you're tired.
const LATE_ADVANCED_COMPOUND_PENALTY = 8.0;
// A prime mover that isn't today's job is wasted fatigue. Per user feedback
// on upright rows: "too many incidentally hit muscles that aren't targeted,
// not enough upside for what you ARE targeting."
const OFF_TARGET_PENALTY = 1.5;
// Variety across the week. Mild on purpose: some variation helps growth, too
// much may hurt it (https://pubmed.ncbi.nlm.nih.gov/35438660/). Never applied
// to main lifts on a strength goal, which aren't scored: a lift gets stronger
// by being repeated.
const RECENT_REPEAT_PENALTY = 1.5;
// Raw score of a "100% match" when nothing is needed anymore. Keeps
// optional extras from reading as strong as work today still needs.
const FULL_MATCH_SCORE = 8.0;
// Extras below this aren't worth your time (a face pull for a finished back).
const MIN_EXTRA_SCORE = 0.5;

// === Match-badge thresholds (applied to normalized 0-100 score) ===
export type MatchTier = 'strong' | 'good' | 'decent';
export const MATCH_TIERS: Record<MatchTier, { min: number; label: string }> = {
  strong: { min: 80, label: 'Strong match' },
  good: { min: 55, label: 'Good match' },
  decent: { min: 0, label: 'Decent match' },
};
function tierFor(matchScore: number): MatchTier {
  if (matchScore >= MATCH_TIERS.strong.min) return 'strong';
  if (matchScore >= MATCH_TIERS.good.min) return 'good';
  return 'decent';
}

// ============================================================
// SCORING
// ============================================================

interface ScoredExercise {
  exercise: Exercise;
  score: number;
  reasons: string[];
  fillsMuscles: Muscle[];
  sets: number;
  /** Trains a large muscle that still needs work. */
  trainsLarge: boolean;
}

/** Muscles to work on now: the unfinished ones or, once today is complete,
 *  whichever can still use sets. There's no cutoff at the weekly minimum. */
function activeGroups(plan: SessionPlan): GroupStatus[] {
  if (!plan.isComplete) return plan.groups.filter((g) => !g.isDone);
  return [...plan.groups, ...plan.extras].filter(
    (g) =>
      g.options.length > 0 &&
      g.weekSets < GOALS[plan.goal].group.max &&
      g.todaySets < MAX_GROUP_SETS_PER_SESSION
  );
}

/** Sets to do of this exercise now. Large or multi-section muscles spread
 *  their sets over several exercises; a small single muscle (side delts,
 *  calves) gets them all in one, so nobody walks to a station for two. */
function setsToDo(exercise: Exercise, logged: LoggedExercise[], plan: SessionPlan, active: GroupStatus[]): number {
  const needs = active
    .filter((g) => g.options.includes(exercise))
    .map((g) => {
      const { large, muscles } = MUSCLE_GROUPS[g.group];
      const need = Math.round(g.todayTarget - g.todaySets);
      if (large || muscles.length > 1) return need === 5 || need === 6 ? 3 : Math.min(4, need);
      return Math.min(exercise.type === 'compound' ? 4 : MAX_SETS_PER_EXERCISE, need);
    });
  const already = logged.filter((l) => l.exerciseId === exercise.id).reduce((sum, l) => sum + setsOf(l), 0);
  if (already > 0) return Math.max(1, Math.min(MAX_SETS_PER_EXERCISE - already, ...needs));
  return Math.max(GOALS[plan.goal].minSetsPerExercise, ...needs);
}

function scoreExercise(
  exercise: Exercise,
  options: RecommenderOptions,
  plan: SessionPlan,
  active: GroupStatus[]
): ScoredExercise {
  let score = 0;
  const reasons: string[] = [];
  const levels = groupLevels(exercise);
  const position = options.logged.length;
  const compound = exercise.type === 'compound';
  const sets = setsToDo(exercise, options.logged, plan, active);
  const direct = active.filter((g) => levels.get(g.group) === 'primary');
  // A muscle that only gets an extra doesn't make other work worth more:
  // front delts put an overhead press on the list, not every other press.
  const trained = active.filter(
    (g) => direct.includes(g) || (levels.get(g.group) === 'secondary' && !plan.extras.includes(g))
  );
  const trainsLarge = direct.some((g) => MUSCLE_GROUPS[g.group].large);

  // 1. SET VALUE — a muscle at 4 weekly sets gains more from the next few
  // than one at 12, with no cutoff in between.
  for (const g of trained) {
    const gain = growthValue(g.weekSets + COMPARE_SETS) - growthValue(g.weekSets);
    score += gain * SET_CREDIT[levels.get(g.group)!] * SET_VALUE_WEIGHT;
  }
  for (const g of direct) if (g.bestActivation !== 'primary') score += FIRST_DIRECT_BONUS;
  if (trained.length > 0) {
    const { min, max } = GOALS[plan.goal].group;
    const relevance = (g: GroupStatus) => Number(g.group === options.focus) * 2 + Number(direct.includes(g));
    const counts = [...trained]
      .sort((a, b) => relevance(b) - relevance(a))
      .slice(0, 2)
      .map((g) => `${MUSCLE_GROUPS[g.group].label} ${g.weekSets}`);
    reasons.push(`${counts.join(', ')} of ${min}–${max} sets this week`);
  }

  // 2. SECTION STEER — spread a group's sets across its angles.
  for (const g of direct) {
    if (g.isolate) {
      reasons.push(`Trains the ${MUSCLE_LABEL[g.isolate]} directly, which presses barely grow`);
      continue;
    }
    const { muscles } = MUSCLE_GROUPS[g.group];
    const aimedAt = muscles.filter((m) => isPrimaryOn(exercise, m));
    const setsFor = (m: Muscle) => plan.weekSectionSets.get(m) ?? 0;
    const most = Math.max(...muscles.map(setsFor));
    const behind = aimedAt
      .filter((m) => !MINOR_SECTIONS.has(m))
      .sort((a, b) => setsFor(a) - setsFor(b))[0];
    if (!behind) {
      score -= MINOR_SECTION_PENALTY;
    } else if (setsFor(behind) < most) {
      score += SECTION_STEER_BONUS * (1 - setsFor(behind) / most);
      reasons.push(`Shifts work to ${MUSCLE_LABEL[behind]}, which has had less this week`);
    }
  }

  // 3. SEQUENCING — heavy and complex while fresh.
  if (compound && (position === 0 || (position === 1 && trainsLarge))) {
    score += EARLY_COMPOUND_BONUS;
    reasons.push("Compound lift — best done early while you're fresh");
  } else if (compound && exercise.difficulty === 'advanced') {
    score -= LATE_ADVANCED_COMPOUND_PENALTY;
  }

  // 4. PATTERN DIVERSITY
  const donePatterns = new Set(options.logged.map((l) => getExercise(l.exerciseId)?.pattern));
  if (trainsLarge && position > 0 && exercise.pattern !== 'isolation' && !donePatterns.has(exercise.pattern)) {
    score += NEW_PATTERN_BONUS;
    reasons.push(
      `Different movement pattern (${humanPattern(exercise.pattern)}) than what you've done today`
    );
  }

  // 5. OFF-TARGET COST
  for (const [group, level] of levels) {
    const isWanted = [...plan.groups, ...active].some((g) => g.group === group);
    if (level === 'primary' && !isWanted) score -= OFF_TARGET_PENALTY;
  }

  // 6. VARIETY
  if (options.logged.some((l) => l.exerciseId === exercise.id)) {
    const unfinished = direct.find((g) => !g.isDone);
    const toFinish = unfinished ? ` to finish ${MUSCLE_GROUPS[unfinished.group].label.toLowerCase()} for today` : '';
    reasons.unshift(`${sets} more ${sets === 1 ? 'set' : 'sets'} of this${toFinish}`);
  } else if (options.weekLogged?.some((l) => l.exerciseId === exercise.id)) {
    score -= RECENT_REPEAT_PENALTY;
    reasons.push('Note: you already did this exercise this week — variety helps');
  }

  if (exercise.notes) reasons.push(exercise.notes);

  return {
    exercise,
    score,
    reasons: reasons.slice(0, 3),
    fillsMuscles: exercise.activations
      .filter((a) => a.level !== 'tertiary' && trained.some((g) => g.group === GROUP_OF[a.muscle]))
      .map((a) => a.muscle),
    sets,
    trainsLarge,
  };
}

function humanPattern(p: MovementPattern): string {
  const map: Record<MovementPattern, string> = {
    horizontal_push: 'horizontal push',
    vertical_push: 'vertical push',
    horizontal_pull: 'horizontal pull',
    vertical_pull: 'vertical pull',
    squat: 'squat',
    hinge: 'hinge',
    lunge: 'lunge',
    carry: 'carry',
    rotation: 'rotation',
    anti_rotation: 'anti-rotation',
    isolation: 'isolation',
  };
  return map[p];
}

// ============================================================
// VARIANT DEDUPLICATION
// ============================================================
//
// Two exercises are "variants" if they're functionally similar:
// same movement pattern AND high overlap in their primary+secondary
// muscle sets. We use Jaccard similarity (|intersection| / |union|)
// at a 0.7 threshold — chosen so that "barbell row" and "T-bar row"
// dedupe (very similar) but "barbell row" and "lat pulldown" don't
// (different pattern entirely — vertical vs horizontal pull).
//
// We also use the explicit `alternativeIds` data: any pair where
// one is in the other's alternatives list is automatically a variant.
const VARIANT_OVERLAP_THRESHOLD = 0.7;

function activationKey(ex: Exercise): Set<string> {
  // Use only primary + secondary muscles for similarity. Tertiary
  // overlap shouldn't make two exercises "the same" — every press
  // shares tertiary front-delt activation but is otherwise distinct.
  return new Set(
    ex.activations
      .filter((a) => a.level !== 'tertiary')
      .map((a) => a.muscle)
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) if (b.has(item)) intersection++;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

// Two exercises that don't share a single PRIMARY mover are different
// concepts, full stop — even if their secondary muscle sets overlap
// heavily and even if the data lists them as alternatives. This is what
// keeps a hammer curl (brachialis-primary) from collapsing into the
// barbell-curl group (biceps-primary): they share brachialis/biceps as
// SECONDARIES, but train a different primary muscle. Without this gate,
// the secondary-set overlap alone (Jaccard ≥ 0.7) merges them.
function sharesPrimaryMover(a: Exercise, b: Exercise): boolean {
  const aPrimary = new Set(
    a.activations.filter((x) => x.level === 'primary').map((x) => x.muscle)
  );
  return b.activations.some(
    (x) => x.level === 'primary' && aPrimary.has(x.muscle)
  );
}

function areVariants(a: Exercise, b: Exercise): boolean {
  if (a.id === b.id) return true;
  // Gate: variants must train at least one common PRIMARY muscle. This
  // applies even to explicitly-listed alternatives — an alternative can
  // be a "reasonable swap" (hammer curl for a dumbbell curl) without
  // being the same training concept worth collapsing.
  if (!sharesPrimaryMover(a, b)) return false;
  // Explicit alternatives (that share a primary mover) = variant.
  if (a.alternativeIds.includes(b.id)) return true;
  if (b.alternativeIds.includes(a.id)) return true;
  // Otherwise: same pattern + high muscle-activation overlap.
  if (a.pattern !== b.pattern) return false;
  return jaccard(activationKey(a), activationKey(b)) >= VARIANT_OVERLAP_THRESHOLD;
}

/**
 * Greedy diversification: walk scored exercises in order; keep an
 * exercise only if it isn't a variant of one already kept. The
 * variants we skip are stashed as alternatives on the kept entry.
 */
function dedupeVariants(
  scored: ScoredExercise[],
  limit: number
): Array<ScoredExercise & { variantIds: string[] }> {
  const kept: Array<ScoredExercise & { variantIds: string[] }> = [];

  for (const candidate of scored) {
    if (kept.length >= limit) break;

    const matchedExisting = kept.find((k) =>
      areVariants(k.exercise, candidate.exercise)
    );

    if (matchedExisting) {
      // Stash this as a variant of the already-kept entry, but only
      // if it's actually viable for the user (gets to here means
      // it passed all filters).
      matchedExisting.variantIds.push(candidate.exercise.id);
    } else {
      kept.push({ ...candidate, variantIds: [] });
    }
  }

  return kept;
}

// ============================================================
// MAIN ENTRY POINT
// ============================================================

/** Dedupe a ranked list and turn it into what the UI shows. */
function toRecommendations(
  ranked: ScoredExercise[],
  limit: number,
  fullMatchScore: number
): ExerciseRecommendation[] {
  const reference = Math.max(fullMatchScore, ranked[0]?.score ?? 0, 1);
  let matchScore = 100;
  return dedupeVariants(ranked, limit).map(({ exercise, score, sets, reasons, fillsMuscles, variantIds }) => {
    // Never higher than the one above it: large muscles come first even
    // when a small one scores more.
    matchScore = Math.max(1, Math.min(matchScore, Math.round((score / reference) * 100)));
    return { exercise, score, matchScore, matchTier: tierFor(matchScore), sets, reasons, fillsMuscles, variantIds };
  });
}

/** Main lifts aren't scored: on a strength goal they're simply first. */
function recommendLift({ lift, exercises, sets, todaySets, weekSets }: OpenLift): ExerciseRecommendation {
  const [exercise, ...others] = exercises;
  const { min, max } = GOALS.strength.mainLift!;
  return {
    exercise,
    score: FULL_MATCH_SCORE,
    matchScore: 100,
    matchTier: 'strong',
    sets,
    reasons: [
      ...(todaySets > 0 ? [`${sets} more sets of this for today`] : []),
      `${MAIN_LIFTS[lift].label}: ${weekSets} of ${min}–${max} main-lift sets this week`,
      suggestedSchemeFor(exercise, 'strength').effort,
      ...(exercise.notes ? [exercise.notes] : []),
    ].slice(0, 3),
    fillsMuscles: exercise.activations.filter((a) => a.level === 'primary').map((a) => a.muscle),
    variantIds: others.map((ex) => ex.id),
  };
}

const asLog = (rec: ExerciseRecommendation, i: number): LoggedExercise => ({
  id: `planned_${i}`,
  sessionId: 'planned',
  exerciseId: rec.exercise.id,
  loggedAt: i,
  sets: rec.sets,
});

/** What to do next, best first. Once today is complete: optional extras. */
export function recommend(options: RecommenderOptions): ExerciseRecommendation[] {
  const limit = options.limit ?? 5;
  const lifts = planSession(options).openLifts.map(recommendLift).slice(0, limit);
  // Everything after the main lifts is ranked as if those were done.
  const afterLifts = { ...options, logged: [...options.logged, ...lifts.map(asLog)] };
  const plan = planSession(afterLifts);
  const active = activeGroups(plan);
  const scored = [...new Set(active.flatMap((g) => g.options))].map((ex) =>
    scoreExercise(ex, afterLifts, plan, active)
  );
  // While work is open, large before small is a rule, not a weight, and
  // nothing is cut for a low score, so a session can't dead-end. Extras are
  // optional, so they only come up if they're new and worth doing.
  const ranked = plan.isComplete
    ? scored
        .filter((s) => s.score >= MIN_EXTRA_SCORE && isNewMovement(s.exercise, afterLifts.logged))
        .sort((a, b) => b.score - a.score)
    : scored.sort((a, b) => Number(b.trainsLarge) - Number(a.trainsLarge) || b.score - a.score);
  const isOptional = plan.isComplete || lifts.length > 0;
  return [...lifts, ...toRecommendations(ranked, limit - lifts.length, isOptional ? FULL_MATCH_SCORE : 0)];
}

/** Exercises for the muscle group the user tapped: ones that train it
 *  directly, then ones that assist. Works for groups that are done or not
 *  on today's list, because an explicit tap wins. */
export function recommendForMuscle(muscle: Muscle, options: RecommenderOptions): ExerciseRecommendation[] {
  const limit = options.limit ?? 5;
  const focused = { ...options, focus: GROUP_OF[muscle] };
  const plan = planSession(focused);
  const tapped = plan.groups.find((g) => g.group === focused.focus)!;
  const active = [tapped, ...activeGroups(plan).filter((g) => g !== tapped)];
  const levelOn = (ex: Exercise) => groupLevels(ex).get(tapped.group);

  const openLifts = plan.openLifts.filter((l) => levelOn(l.exercises[0]) === 'primary');
  const isOpenLift = (ex: Exercise) => openLifts.some((l) => l.exercises.includes(ex));
  const assisting = [...new Set(active.flatMap((g) => g.options))].filter((ex) => levelOn(ex) === 'secondary');
  const ranked = [tapped.options, assisting].flatMap((exercises) =>
    exercises
      .filter((ex) => !isOpenLift(ex))
      .map((ex) => scoreExercise(ex, focused, plan, active))
      .sort((a, b) => b.score - a.score)
  );
  const lifts = openLifts.map(recommendLift).slice(0, limit);
  const isOptional = tapped.isDone || lifts.length > 0;
  return [...lifts, ...toRecommendations(ranked, limit - lifts.length, isOptional ? FULL_MATCH_SCORE : 0)];
}

/** The session the app would build from here: its top pick, again and
 *  again, until today is complete. */
export function previewSession(options: PlanOptions): LoggedExercise[] {
  const planned: LoggedExercise[] = [];
  for (;;) {
    const now = { ...options, logged: [...options.logged, ...planned] };
    if (planSession(now).isComplete) return planned;
    const [next] = recommend({ ...now, limit: 1 });
    if (!next) return planned;
    planned.push(asLog(next, planned.length));
  }
}
