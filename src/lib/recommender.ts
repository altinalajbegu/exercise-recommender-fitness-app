import type {
  Exercise,
  ExerciseRecommendation,
  LoggedExercise,
  MovementPattern,
  Muscle,
  MuscleRegion,
  Equipment,
  ExperienceLevel,
} from '@/types';
import { EXERCISES, getExercise } from '@/data/exercises';
import { MUSCLE_LABEL, MUSCLE_REGION } from '@/data/muscles';
import {
  ACCESSORY_MUSCLES,
  ACTIVATION_WEIGHT,
  LARGE_MOVERS,
  thresholdFor,
  muscleCoverageScore,
  findUnderCoveredMuscles,
  computeWeeklyVolume,
  weeklyStatusFor,
  WEEKLY_VOLUME_FLOOR_SETS,
} from './coverage';

/**
 * EXERCISE RECOMMENDER v2
 * =======================
 *
 * Pure function. Same inputs → same outputs.
 *
 * Scoring components (each weight is a tunable product decision):
 *   1. Gap-filling — fill under-covered muscles in target regions
 *   2. Overlap penalty — discourage piling onto already-covered muscles
 *   3. Weekly bias — reward muscles "behind" on the week, penalize "ahead"
 *   4. Pattern diversity — bonus for movement patterns not yet done today
 *   5. Sequencing — compounds early, isolations late (with stronger
 *      late-session penalty for advanced compounds like deadlifts)
 *
 * Post-ranking:
 *   - Variant deduplication: collapse near-duplicate exercises (e.g.,
 *     dumbbell shrug + barbell shrug) so the top N recommendations
 *     represent N distinct concepts, with variants exposed as
 *     alternatives the user can swap to.
 *   - Score normalization: 0-100 "match" score, with badge tier.
 */

export interface RecommenderOptions {
  targetRegions: MuscleRegion[];
  logged: LoggedExercise[];      // today's session
  available: Equipment[];
  /** All logs in past 7 days (incl. today); enables weekly-volume bias. */
  weekLogged?: LoggedExercise[];
  limit?: number;
  experienceLevel?: ExperienceLevel;
}

// === Scoring weights — every value is a tunable product decision ===
const GAP_FILL_WEIGHT = 4.0;       // dominant signal
// Accessory muscles (see coverage.ts) pull at half strength so they're
// filled after the main movers, not instead of them.
const ACCESSORY_GAP_SCALE = 0.5;
const OVERLAP_PENALTY = 1.5;
const NEW_PATTERN_BONUS = 1.5;
const SEQUENCING_BONUS = 1.0;
const DIFFICULTY_PENALTY = 2.0;
const WEEKLY_BEHIND_BONUS = 1.5;
const WEEKLY_AHEAD_PENALTY = 1.0;
// Penalty when an exercise has already been performed this week.
// Real lifters reach for a different angle/variation rather than
// repeating the exact same lift mid-week — even if the muscle group
// could use more volume, you'd pick a different exercise that hits
// it. The penalty is sized so that only TRUE near-duplicates (same
// movement pattern + muscle group) get pushed below alternatives.
// Not large enough to suppress a same-region exercise entirely if it
// genuinely fills a gap no other exercise covers.
const RECENT_REPEAT_PENALTY = 3.0;
// Penalty for advanced compounds late in session. The user's lived
// rule: "I'm never doing deadlift as a 3rd exercise, let alone my 2nd."
// We apply this penalty starting at the 3rd exercise (logged.length >= 2),
// and the penalty has to be large enough to actually exclude the lift —
// without this scale, the gap-fill score for a multi-muscle compound
// like deadlift overrides any mild discouragement.
const LATE_ADVANCED_COMPOUND_PENALTY = 8.0;
// Penalty for compounds whose PRIMARY muscles are mostly outside the
// user's target regions. Per user feedback: "no one does a bent-over
// row on chest day just because it touches rear delts — they'd do a
// face pull." Isolations are surgical, compounds drag in fatigue
// across regions the user didn't ask to train. Penalty is applied
// proportional to the mismatch (more out-of-region = bigger penalty).
const WRONG_REGION_COMPOUND_PENALTY = 6.0;
// COLLATERAL penalty: every PRIMARY/SECONDARY mover an exercise recruits
// OUTSIDE the target regions is wasted, fatiguing stimulus. Applies to all
// exercise types (not just compounds) and is graded by activation weight,
// so a shotgun lift like the upright row on a push day (drags in upper traps
// + biceps) ranks below a surgical lateral raise. Per user feedback:
// "too many incidentally hit muscles that aren't targeted, not enough upside
// for what you ARE targeting." Sized to bite without nuking a lift that also
// genuinely fills a target gap.
const COLLATERAL_OFF_TARGET_PENALTY = 0.5;
// Absolute reference for a "100% match" raw score. The displayed 0-100 score
// is normalized against max(top score this run, this reference) — so when the
// whole field is weak, even the best option doesn't falsely read as 100. A
// clearly strong single pick scores ~8 raw; calibrated against that.
const ABSOLUTE_FULL_MATCH_SCORE = 8.0;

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
// FILTERS
// ============================================================

/**
 * Already done this session, or the same movement again: same pattern
 * AND the same prime movers (RDL → DB RDL, split squat → walking lunge).
 * Stricter than areVariants(), which also groups "reasonable swaps"
 * (hip thrust for an RDL) — fine for the "Or try" list, wrong for
 * deciding what's left to do today.
 */
function alreadyCovered(ex: Exercise, logged: LoggedExercise[]): boolean {
  const primaries = (e: Exercise) =>
    e.activations.filter((a) => a.level === 'primary').map((a) => a.muscle).sort().join();
  return logged.some((l) => {
    const done = getExercise(l.exerciseId);
    if (!done) return false;
    return done.id === ex.id || (done.pattern === ex.pattern && primaries(done) === primaries(ex));
  });
}

function filterCandidates(options: RecommenderOptions): Exercise[] {
  const availableSet = new Set(options.available);
  const targetRegionSet = new Set(options.targetRegions);

  return EXERCISES.filter((ex) => {
    if (alreadyCovered(ex, options.logged)) return false;
    for (const req of ex.equipment) if (!availableSet.has(req)) return false;
    const hitsTarget = ex.activations.some((a) =>
      targetRegionSet.has(MUSCLE_REGION[a.muscle])
    );
    if (!hitsTarget) return false;
    if (options.experienceLevel === 'beginner' && ex.difficulty === 'advanced') {
      return false;
    }
    return true;
  });
}

// ============================================================
// SCORING
// ============================================================

interface ScoredExercise {
  exercise: Exercise;
  score: number;
  reasons: string[];
  fillsMuscles: Muscle[];
  /** Large-before-small: ranks below every non-deferred exercise. */
  deferred: boolean;
}

function scoreExercise(
  exercise: Exercise,
  options: RecommenderOptions,
  underCoveredMap: Map<
    Muscle,
    { coverageScore: number; threshold: number; gap: number }
  >,
  weeklyVolume: Map<Muscle, number>
): ScoredExercise {
  let score = 0;
  const reasons: string[] = [];
  const fillsMuscles: Muscle[] = [];
  // Non-target primary muscles this exercise hits — used for honest
  // messaging on compound exercises that bring "bonus" stimulus to
  // muscles outside the user's stated target.
  const nonTargetPrimaries: Muscle[] = [];
  const targetRegionSet = new Set(options.targetRegions);

  // 1. GAP-FILLING — scaled by weekly status when available.
  //
  // KEY INSIGHT: if a muscle is "ahead" on the WEEK already, we
  // shouldn't enthusiastically recommend exercises to fill its
  // session-coverage gap. The user already trained it earlier this
  // week. Conversely, "behind" muscles get an even stronger pull.
  //
  // Scaling factors:
  //   behind on week  → 1.0× (full weight)
  //   on track        → 1.0× (full weight)
  //   ahead on week   → 0.5× (dampened — prefer different muscles)
  //
  // Without weekly data (new user, first week), no scaling applied.
  const gapFillsByMuscle: Array<{ muscle: Muscle; contribution: number }> = [];
  for (const activation of exercise.activations) {
    // Track non-target primary movers for messaging.
    // (We don't include rear delts here when shoulders is in target,
    // because rear delts IS in shoulders region — it'd be a target.)
    if (
      activation.level === 'primary' &&
      !targetRegionSet.has(MUSCLE_REGION[activation.muscle])
    ) {
      nonTargetPrimaries.push(activation.muscle);
    }

    const underCov = underCoveredMap.get(activation.muscle);
    if (!underCov) continue;

    let weeklyScale = 1.0;
    if (weeklyVolume.size > 0) {
      const sets = weeklyVolume.get(activation.muscle) ?? 0;
      const wkStatus = weeklyStatusFor(sets);
      if (wkStatus === 'ahead') weeklyScale = 0.5;
    }

    // The direct-work bump (coverage.ts) exists to demand a PRIMARY hit,
    // so only a primary activation is paid for that part of the gap. A
    // secondary hit on an untouched muscle earns the base gap only.
    const gap =
      activation.level === 'primary'
        ? underCov.gap
        : Math.max(0, underCov.threshold - underCov.coverageScore);
    const contribution =
      gap *
      ACTIVATION_WEIGHT[activation.level] *
      GAP_FILL_WEIGHT *
      weeklyScale *
      (ACCESSORY_MUSCLES.has(activation.muscle) ? ACCESSORY_GAP_SCALE : 1) *
      0.1;
    if (contribution > 0) {
      score += contribution;
      gapFillsByMuscle.push({ muscle: activation.muscle, contribution });
      if (activation.level !== 'tertiary') fillsMuscles.push(activation.muscle);
    }
  }

  // 2. OVERLAP PENALTY
  for (const activation of exercise.activations) {
    if (activation.level === 'tertiary') continue;
    const currentScore = muscleCoverageScore(activation.muscle, options.logged);
    if (currentScore >= thresholdFor(activation.muscle)) {
      score -= ACTIVATION_WEIGHT[activation.level] * OVERLAP_PENALTY * 0.1;
    }
  }

  // 3. WEEKLY VOLUME BIAS — fixed bonuses/penalties on top of the
  // already-scaled gap-fill from step 1.
  let weeklyReason: string | null = null;
  let weeklyAheadMuscle: string | null = null;
  if (weeklyVolume.size > 0) {
    for (const activation of exercise.activations) {
      if (activation.level === 'tertiary') continue;
      // Off-target muscles don't earn a "behind this week" bonus: it
      // cancelled the collateral penalty and produced reasons like
      // "Forearms is behind" for an RDL on leg day.
      if (!targetRegionSet.has(MUSCLE_REGION[activation.muscle])) continue;
      const sets = weeklyVolume.get(activation.muscle) ?? 0;
      const status = weeklyStatusFor(sets);
      const weight = activation.level === 'primary' ? 1 : 0.5;
      if (status === 'behind') {
        score += WEEKLY_BEHIND_BONUS * weight;
        if (!weeklyReason && activation.level === 'primary') {
          weeklyReason =
            `${MUSCLE_LABEL[activation.muscle]} is behind on weekly volume ` +
            `(${Math.round(sets)} of ${WEEKLY_VOLUME_FLOOR_SETS}+ sets)`;
        }
      } else if (status === 'ahead') {
        score -= WEEKLY_AHEAD_PENALTY * weight;
        if (!weeklyAheadMuscle && activation.level === 'primary') {
          weeklyAheadMuscle = MUSCLE_LABEL[activation.muscle];
        }
      }
    }
  }

  // 4. PATTERN DIVERSITY
  const loggedPatterns = new Set<MovementPattern>();
  for (const log of options.logged) {
    const ex = getExercise(log.exerciseId);
    if (ex) loggedPatterns.add(ex.pattern);
  }
  const isNewPattern =
    !loggedPatterns.has(exercise.pattern) && exercise.pattern !== 'isolation';
  if (isNewPattern && options.logged.length >= 1) {
    score += NEW_PATTERN_BONUS;
    reasons.push(
      `Different movement pattern (${humanPattern(exercise.pattern)}) than what you've done today`
    );
  }

  // 5. SEQUENCING — compounds early, isolations late.
  // Penalty for advanced compounds STARTING AT THE 3rd EXERCISE
  // (logged.length >= 2). Per user direction: deadlifts as the 3rd
  // exercise is wrong; we discourage from there.
  const sessionPosition = options.logged.length;
  if (sessionPosition <= 1 && exercise.type === 'compound') {
    // First 1-2 exercises: bonus for compounds (fresh, do the heavy stuff)
    score += SEQUENCING_BONUS;
  } else if (sessionPosition >= 3 && exercise.type === 'isolation') {
    score += SEQUENCING_BONUS;
  } else if (sessionPosition >= 2 && exercise.type === 'compound') {
    // Erectors as a PRIMARY mover = heavy spinal loading (deadlift, rack
    // pull). Do it fresh or not at all, same as the advanced lifts.
    const loadsSpine = exercise.activations.some(
      (x) => x.muscle === 'erectors' && x.level === 'primary'
    );
    if (exercise.difficulty === 'advanced' || loadsSpine) {
      // Deadlift / rack pull / back squat / front squat as the 3rd+ exercise: bad.
      score -= LATE_ADVANCED_COMPOUND_PENALTY;
    } else {
      score -= SEQUENCING_BONUS * 0.5;
    }
  }

  // 5b. LARGE BEFORE SMALL — while a targeted large mover (chest, lats,
  // quads, glutes, hamstrings) still has a gap, exercises whose primary
  // movers are all smaller muscles are deferred: sorted below every
  // exercise that trains a large mover (a tier, not a weight, so no gap
  // size can override it). recommendForMuscle ignores it: an explicit
  // muscle tap overrides the default order.
  const largeGapOpen = [...underCoveredMap.keys()].some((m) => LARGE_MOVERS.has(m));
  const deferred =
    largeGapOpen &&
    !exercise.activations.some((a) => a.level === 'primary' && LARGE_MOVERS.has(a.muscle));

  // 6. WRONG-REGION COMPOUND penalty.
  // If this is a compound and most of its PRIMARY movers are outside
  // the user's target regions, that's a sign the exercise drags in
  // fatigue from a region they didn't ask to train. Better choice:
  // an isolation that surgically hits the under-covered muscle.
  //
  // Example: bent-over row on chest+shoulders+triceps day. Its
  // primaries (lats, mid traps, rhomboids) are all back muscles,
  // none in target. Just because it tickles rear delts as a
  // secondary doesn't justify a back exercise on push day —
  // a face pull does the job without the bonus back fatigue.
  if (exercise.type === 'compound') {
    const primaries = exercise.activations.filter((a) => a.level === 'primary');
    if (primaries.length > 0) {
      const inTargetCount = primaries.filter((a) =>
        targetRegionSet.has(MUSCLE_REGION[a.muscle])
      ).length;
      const inTargetShare = inTargetCount / primaries.length;
      // `<= 0.5` so an exercise split evenly between target and off-target
      // primaries is still penalized — e.g. upright row (side delts in-target,
      // upper traps out) sat at exactly 0.5 and used to escape entirely.
      if (inTargetShare <= 0.5) {
        // Penalty scales with the mismatch — totally out-of-region
        // (0% match) gets full penalty; 33% match gets 2/3 of it.
        const penalty = WRONG_REGION_COMPOUND_PENALTY * (1 - inTargetShare);
        score -= penalty;
      }
    }
  }

  // 7. COLLATERAL OFF-TARGET penalty — graded fatigue cost for every
  // primary/secondary mover outside the target regions. This is what stops
  // a multi-muscle lift that drags in untargeted regions from outranking a
  // surgical isolation that fills the same gap.
  for (const activation of exercise.activations) {
    if (activation.level === 'tertiary') continue;
    if (!targetRegionSet.has(MUSCLE_REGION[activation.muscle])) {
      score -= ACTIVATION_WEIGHT[activation.level] * COLLATERAL_OFF_TARGET_PENALTY;
    }
  }

  // DIFFICULTY ADJUSTMENT for intermediate users
  if (
    options.experienceLevel === 'intermediate' &&
    exercise.difficulty === 'advanced'
  ) {
    score -= DIFFICULTY_PENALTY * 0.5;
  }

  // RECENT REPEAT — penalize exercises already done this week.
  // Encourages variety mid-week even when a muscle group could use
  // more volume. The penalty is fixed (not scaled by repeat count)
  // because once you've done it this week, the second time has the
  // same "you already did this" signal as the third.
  let didThisWeek = false;
  if (options.weekLogged) {
    didThisWeek = options.weekLogged.some((l) => l.exerciseId === exercise.id);
    if (didThisWeek) {
      score -= RECENT_REPEAT_PENALTY;
    }
  }

  // BUILD REASONING
  if (gapFillsByMuscle.length > 0) {
    gapFillsByMuscle.sort((a, b) => b.contribution - a.contribution);
    const top = gapFillsByMuscle.slice(0, 2);
    const labels = top.map((g) => MUSCLE_LABEL[g.muscle]).join(' and ');
    if (top.length === 1) {
      // Single gap-fill — but if the exercise also hits non-target
      // primaries, mention them so the user understands it's a
      // compound, not a single-target movement.
      if (nonTargetPrimaries.length >= 2) {
        const otherLabels = nonTargetPrimaries
          .slice(0, 2)
          .map((m) => MUSCLE_LABEL[m])
          .join(', ');
        reasons.unshift(
          `Hits ${labels} (your gap), plus ${otherLabels} as bonus volume`
        );
      } else {
        reasons.unshift(`Hits ${labels}, which your current exercises miss`);
      }
    } else {
      reasons.unshift(`Targets ${labels} — both under-trained so far`);
    }
  }
  if (weeklyReason) reasons.push(weeklyReason);
  if (weeklyAheadMuscle) {
    reasons.push(
      `Note: ${weeklyAheadMuscle} is at high weekly volume already — keep this one lighter`
    );
  }
  if (sessionPosition <= 1 && exercise.type === 'compound') {
    reasons.push("Compound lift — best done early while you're fresh");
  } else if (sessionPosition >= 3 && exercise.type === 'isolation') {
    reasons.push('Isolation work — good fit late in the session');
  }
  if (didThisWeek) {
    reasons.push('Note: you already did this exercise this week — variety helps');
  }
  if (exercise.notes) reasons.push(exercise.notes);

  return { exercise, score, reasons: reasons.slice(0, 3), fillsMuscles, deferred };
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

export function recommend(
  options: RecommenderOptions
): ExerciseRecommendation[] {
  const limit = options.limit ?? 5;

  const underCovered = findUnderCoveredMuscles(
    options.targetRegions,
    options.logged
  );
  if (underCovered.length === 0 && options.logged.length > 0) return [];

  const underCoveredMap = new Map(
    underCovered.map((m) => [
      m.muscle,
      {
        coverageScore: m.coverageScore,
        threshold: m.threshold,
        gap: m.gap,
      },
    ])
  );

  const weeklyVolume = options.weekLogged
    ? computeWeeklyVolume(options.weekLogged)
    : new Map<Muscle, number>();

  const candidates = filterCandidates(options);
  const allScored = candidates
    .map((ex) => scoreExercise(ex, options, underCoveredMap, weeklyVolume))
    .filter((s) => s.score > 0)
    .sort((a, b) => Number(a.deferred) - Number(b.deferred) || b.score - a.score);

  // Deduplicate variants — produces up to `limit` distinct concepts
  // with related exercises stashed as variants/alternatives.
  const deduped = dedupeVariants(allScored, limit);

  // Normalize scores for display. Denominator = max(top raw score, an
  // ABSOLUTE reference). When there's a genuinely strong option, scores read
  // relative to it (best ≈ 100). When the whole field is weak, the absolute
  // reference takes over so the best-of-a-bad-bunch doesn't falsely show 100.
  const maxRawScore = allScored.length > 0 ? allScored[0].score : 1;
  const denom = Math.max(maxRawScore, ABSOLUTE_FULL_MATCH_SCORE);

  return deduped.map((s) => {
    const matchScore = Math.min(100, Math.round((s.score / denom) * 100));
    return {
      exercise: s.exercise,
      score: s.score,
      matchScore,
      matchTier: tierFor(matchScore),
      reasons: s.reasons,
      fillsMuscles: s.fillsMuscles,
      // Variant alternatives, ordered by their original score (best first).
      // These plus the static `exercise.alternativeIds` give the user
      // multiple swap-out options.
      variantIds: s.variantIds,
    };
  });
}

/**
 * Get exercises that PRIMARILY hit a specific muscle, ranked by:
 *   1. activation level for that muscle (primary > secondary)
 *   2. session-fit score from the same recommender pipeline
 *
 * Use case: user clicks a cold muscle on the body map and wants to
 * see what exercises target it. We surface top exercises for THAT
 * muscle, but still scored against the user's session context, so
 * "barbell row" doesn't show on a chest day click even if it hits
 * the muscle in question.
 *
 * Returns up to `limit` exercises, deduped by variants.
 */
export function recommendForMuscle(
  muscle: Muscle,
  options: RecommenderOptions
): ExerciseRecommendation[] {
  const limit = options.limit ?? 5;

  const underCovered = findUnderCoveredMuscles(
    options.targetRegions,
    options.logged
  );
  const underCoveredMap = new Map(
    underCovered.map((m) => [
      m.muscle,
      { coverageScore: m.coverageScore, threshold: m.threshold, gap: m.gap },
    ])
  );
  const weeklyVolume = options.weekLogged
    ? computeWeeklyVolume(options.weekLogged)
    : new Map<Muscle, number>();

  // Filter to exercises that hit this muscle at primary or secondary
  // level. Tertiary doesn't count — the user wants to TRAIN this
  // muscle, not just have it touched in passing.
  const availableSet = new Set(options.available);
  const candidates = EXERCISES.filter((ex) => {
    if (alreadyCovered(ex, options.logged)) return false;
    for (const req of ex.equipment) if (!availableSet.has(req)) return false;
    if (
      options.experienceLevel === 'beginner' &&
      ex.difficulty === 'advanced'
    ) {
      return false;
    }
    const hits = ex.activations.find((a) => a.muscle === muscle);
    return hits !== undefined && hits.level !== 'tertiary';
  });

  // Score each exercise. Boost primary-target hitters; standard score
  // covers session fit (sequencing, fatigue, weekly volume).
  const scored = candidates.map((ex) => {
    const base = scoreExercise(ex, options, underCoveredMap, weeklyVolume);
    const hit = ex.activations.find((a) => a.muscle === muscle);
    // Primary hit gets a flat bonus; secondary gets less. The bonus
    // is large enough that primary-target exercises always rank above
    // secondary-target ones, which is what the user expects.
    const targetBonus =
      hit?.level === 'primary' ? 10 : hit?.level === 'secondary' ? 4 : 0;
    return { ...base, score: base.score + targetBonus };
  });

  // Filter out negative scores (the wrong-region penalty might still
  // disqualify something) but keep low-positive scores that are good
  // for the focused muscle.
  const ranked = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  const deduped = dedupeVariants(ranked, limit);
  const maxRawScore = ranked.length > 0 ? ranked[0].score : 1;
  const denom = Math.max(maxRawScore, ABSOLUTE_FULL_MATCH_SCORE);

  return deduped.map((s) => {
    const matchScore = Math.min(100, Math.round((s.score / denom) * 100));
    return {
      exercise: s.exercise,
      score: s.score,
      matchScore,
      matchTier: tierFor(matchScore),
      reasons: s.reasons,
      fillsMuscles: s.fillsMuscles,
      variantIds: s.variantIds,
    };
  });
}
