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
  BIG_LIFTS,
  GOALS,
  GROUP_OF,
  growthValue,
  MAIN_LIFTS,
  MAX_GROUP_SETS_PER_SESSION,
  MUSCLE_GROUPS,
  SET_CREDIT,
  type BigLift,
} from './goals';
import { suggestedSchemeFor } from './schemes';
import {
  isNewMovement,
  isPrimaryOn,
  MAX_SETS_PER_EXERCISE,
  planSession,
  usableExercises,
  type GroupStatus,
  type OpenLift,
  type PlanOptions,
  type SessionPlan,
} from './sessionPlan';
import { closestSwaps, similarity } from './swaps';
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
 *   - Big lift: a head start for the day's press, row, squat and so on
 *   - Set value: gain from the next sets along the growth curve
 *   - First direct exercise for a muscle today
 *   - Section steer: the angle this group has had least of
 *   - Sequencing: open with compounds, never an advanced one late
 *   - New movement pattern
 *   - Off-target cost and week-to-week variety
 *
 * Near-duplicates are then collapsed, so the top N are N distinct ideas.
 * Each comes with its swaps (swaps.ts). One the user already swapped is
 * replaced in place and keeps its sets.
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
// Enough to put any squat, even a leg press, ahead of a split squat, which
// scores on three muscles at once.
const BIG_LIFT_BONUS = 6.0;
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
  swappedFrom?: Exercise;
}

/** Muscles to work on now: the unfinished ones or, once today is complete,
 *  whichever can still use sets. There's no cutoff at the weekly minimum. */
function activeGroups(plan: SessionPlan): GroupStatus[] {
  if (!plan.isComplete) return plan.groups.filter((g) => !g.isDone);
  return plan.groups.filter(
    (g) =>
      g.options.length > 0 &&
      g.weekSets < GOALS[plan.goal].group.max &&
      g.todaySets < MAX_GROUP_SETS_PER_SESSION
  );
}

/** The big lift this exercise would be today, unless one like it was already
 *  done or skipped, or today is complete and only extras are left. */
function openBigLift(exercise: Exercise, options: RecommenderOptions, plan: SessionPlan): BigLift | undefined {
  if (plan.isComplete) return undefined;
  const matches = (ex: Exercise | undefined, lift: BigLift) =>
    ex?.type === 'compound' && ex.pattern === lift.pattern && groupLevels(ex).get(lift.group) === 'primary';
  const settled = [...options.logged.map((l) => l.exerciseId), ...(options.skipped ?? [])].map(getExercise);
  return BIG_LIFTS.find(
    (lift) =>
      options.targetRegions.includes(MUSCLE_GROUPS[lift.group].region) &&
      matches(exercise, lift) &&
      !settled.some((ex) => matches(ex, lift))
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
      // Six is 3 + 3 for chest or back. Legs also get half-sets from each
      // other's lifts, so 4 is enough and saves a third leg exercise.
      const splitsEvenly = need === 5 || (need === 6 && muscles.length > 1);
      if (large || muscles.length > 1) return splitsEvenly ? 3 : Math.min(4, need);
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
  const trained = active.filter((g) => levels.get(g.group) === 'primary' || levels.get(g.group) === 'secondary');
  const direct = trained.filter((g) => levels.get(g.group) === 'primary');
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
  const bigLift = openBigLift(exercise, options, plan);
  if (bigLift) score += BIG_LIFT_BONUS;
  if (compound && (position === 0 || (position === 1 && trainsLarge))) {
    score += EARLY_COMPOUND_BONUS;
    reasons.push(`${bigLift ? `Your ${bigLift.label} for today` : 'Compound lift'} — best done early while you're fresh`);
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
    if (level === 'primary' && !plan.groups.some((g) => g.group === group)) score -= OFF_TARGET_PENALTY;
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
// SWAPS AND NEAR-DUPLICATES
// ============================================================

/** What to do instead of this exercise, from what's usable today. */
function swapsFor(exercise: Exercise, o: PlanOptions, usable: Exercise[]): Exercise[] {
  const isNew = isNewMovement(exercise, o.logged);
  return closestSwaps(
    exercise,
    usable.filter(
      (ex) => !o.logged.some((l) => l.exerciseId === ex.id) && (!isNew || isNewMovement(ex, o.logged))
    )
  );
}

/** What the user swapped this exercise for, if they can still do that. */
function swapTarget(exercise: Exercise, o: PlanOptions, usable: Exercise[]): Exercise | undefined {
  return usable.find((ex) => ex.id === o.swaps?.[exercise.id]);
}

/** Same pattern, a shared prime mover and mostly the same muscles: one card,
 *  not two. Barbell row and T-bar row are, a hammer curl and a barbell curl
 *  aren't (they share muscles, but not the main one). */
const NEAR_DUPLICATE_SIMILARITY = 0.65;
function isNearDuplicate(a: Exercise, b: Exercise): boolean {
  return (
    a.id === b.id ||
    (a.pattern === b.pattern &&
      a.activations.some((x) => x.level === 'primary' && isPrimaryOn(b, x.muscle)) &&
      similarity(a, b) >= NEAR_DUPLICATE_SIMILARITY)
  );
}

function withoutNearDuplicates(ranked: ScoredExercise[], limit: number): ScoredExercise[] {
  const kept: ScoredExercise[] = [];
  for (const candidate of ranked) {
    if (kept.length >= limit) break;
    if (!kept.some((k) => isNearDuplicate(k.exercise, candidate.exercise))) kept.push(candidate);
  }
  return kept;
}

// ============================================================
// MAIN ENTRY POINT
// ============================================================

/** Apply the user's swaps, dedupe, and turn a ranked list into cards. */
function toRecommendations(
  ranked: ScoredExercise[],
  limit: number,
  fullMatchScore: number,
  options: RecommenderOptions,
  rescore: (exercise: Exercise) => ScoredExercise
): ExerciseRecommendation[] {
  const usable = usableExercises(options);
  const replaced = ranked.map((s) => {
    const to = swapTarget(s.exercise, options, usable);
    return to ? { ...rescore(to), sets: s.sets, swappedFrom: s.exercise } : s;
  });
  // The one swapped in keeps the original's place, not its own as well.
  const cards = replaced.filter(
    (s) => s.swappedFrom || !replaced.some((r) => r.swappedFrom && r.exercise.id === s.exercise.id)
  );
  const reference = Math.max(fullMatchScore, cards[0]?.score ?? 0, 1);
  let matchScore = 100;
  return withoutNearDuplicates(cards, limit).map(({ trainsLarge: _, ...card }) => {
    // Never higher than the one above it: large muscles come first even
    // when a small one scores more.
    matchScore = Math.max(1, Math.min(matchScore, Math.round((card.score / reference) * 100)));
    return { ...card, matchScore, matchTier: tierFor(matchScore), swaps: cardSwaps(card, options, usable) };
  });
}

/** The original first, if this card is a swap. */
function cardSwaps(
  { exercise, swappedFrom }: { exercise: Exercise; swappedFrom?: Exercise },
  options: RecommenderOptions,
  usable: Exercise[]
): Exercise[] {
  if (!swappedFrom) return swapsFor(exercise, options, usable);
  return [swappedFrom, ...swapsFor(swappedFrom, options, usable).filter((ex) => ex.id !== exercise.id)];
}

/** Main lifts aren't scored: on a strength goal they're simply first. */
function recommendLift(
  { lift, exercises: [planned], sets, todaySets, weekSets }: OpenLift,
  options: RecommenderOptions
): ExerciseRecommendation {
  const usable = usableExercises(options);
  const swapped = swapTarget(planned, options, usable);
  const exercise = swapped ?? planned;
  const swappedFrom = swapped && planned;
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
    swaps: cardSwaps({ exercise, swappedFrom }, options, usable),
    swappedFrom,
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
  const lifts = planSession(options).openLifts.map((l) => recommendLift(l, options)).slice(0, limit);
  // Everything after the main lifts is ranked as if those were done.
  const afterLifts = { ...options, logged: [...options.logged, ...lifts.map(asLog)] };
  const plan = planSession(afterLifts);
  const active = activeGroups(plan);
  const score = (ex: Exercise) => scoreExercise(ex, afterLifts, plan, active);
  const scored = [...new Set(active.flatMap((g) => g.options))].map(score);
  // While work is open, large before small is a rule, not a weight, and
  // nothing is cut for a low score, so a session can't dead-end. Extras are
  // optional, so they only come up if they're new and worth doing.
  const ranked = plan.isComplete
    ? scored
        .filter((s) => s.score >= MIN_EXTRA_SCORE && isNewMovement(s.exercise, afterLifts.logged))
        .sort((a, b) => b.score - a.score)
    : scored.sort((a, b) => Number(b.trainsLarge) - Number(a.trainsLarge) || b.score - a.score);
  const isOptional = plan.isComplete || lifts.length > 0;
  const fullMatch = isOptional ? FULL_MATCH_SCORE : 0;
  return [...lifts, ...toRecommendations(ranked, limit - lifts.length, fullMatch, afterLifts, score)];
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
  const score = (ex: Exercise) => scoreExercise(ex, focused, plan, active);
  const levelOn = (ex: Exercise) => groupLevels(ex).get(tapped.group);

  const openLifts = plan.openLifts.filter((l) => levelOn(l.exercises[0]) === 'primary');
  const isOpenLift = (ex: Exercise) => openLifts.some((l) => l.exercises.includes(ex));
  const assisting = [...new Set(active.flatMap((g) => g.options))].filter((ex) => levelOn(ex) === 'secondary');
  const ranked = [tapped.options, assisting].flatMap((exercises) =>
    exercises
      .filter((ex) => !isOpenLift(ex))
      .map(score)
      .sort((a, b) => b.score - a.score)
  );
  const lifts = openLifts.map((l) => recommendLift(l, options)).slice(0, limit);
  const isOptional = tapped.isDone || lifts.length > 0;
  const fullMatch = isOptional ? FULL_MATCH_SCORE : 0;
  return [...lifts, ...toRecommendations(ranked, limit - lifts.length, fullMatch, focused, score)];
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
