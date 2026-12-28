import type {
  ActivationLevel,
  Equipment,
  Exercise,
  ExperienceLevel,
  LoggedExercise,
  Muscle,
  MuscleRegion,
  TrainingGoal,
  UserProfile,
  WeeklySplit,
} from '@/types';
import { EXERCISES, getExercise } from '@/data/exercises';
import { MUSCLE_REGION } from '@/data/muscles';
import { GYM_SETUPS } from './equipment';
import {
  ALL_MAIN_LIFTS,
  DEFAULT_GOAL,
  DEFAULT_SESSIONS_PER_WEEK,
  DIRECT_DAYS_PER_WEEK,
  GOALS,
  MAIN_LIFTS,
  mainLiftOf,
  MAX_GROUP_SETS_PER_SESSION,
  MAX_MAIN_LIFTS_PER_SESSION,
  MUSCLE_GROUPS,
  strengthValue,
  targetGroups,
  type MainLift,
  type MuscleGroup,
} from './goals';
import {
  countGroupSets,
  countLiftSets,
  countSectionSets,
  groupLevels,
  setsOf,
  strongerOf,
} from './volume';

/**
 * SESSION PLAN — what today still needs, counted in sets.
 *
 * A muscle group's share of today is its weekly minimum ÷ the days your
 * split trains it, or more if earlier days fell short. It's done once it had
 * direct work and is within one set of that share. The recommender, the home
 * screen and the summary all read this plan, so they can't disagree about
 * what's left.
 */

export interface PlanOptions {
  targetRegions: MuscleRegion[];
  /** Everything done today, in order. */
  logged: LoggedExercise[];
  /** Past 7 days. May or may not include today; logs are merged by id. */
  weekLogged?: LoggedExercise[];
  available: Equipment[];
  experienceLevel?: ExperienceLevel;
  goal?: TrainingGoal;
  /** From the split: how many days a week each region is trained. */
  sessionsPerWeek?: Partial<Record<MuscleRegion, number>>;
  /** A group the user tapped: planned for even if today doesn't target it. */
  focus?: MuscleGroup;
  /** Today's swaps (exercise id → what to do instead) and skips. */
  swaps?: Record<string, string>;
  skipped?: string[];
}

/** Most sets of one exercise the app asks for. */
export const MAX_SETS_PER_EXERCISE = 5;
/** One set short isn't worth another exercise. */
const CLOSE_ENOUGH = 1;

export interface GroupStatus {
  group: MuscleGroup;
  todaySets: number;
  weekSets: number;
  /** Sets this group should get today. */
  todayTarget: number;
  /** How directly today's best exercise trained it. */
  bestActivation?: ActivationLevel;
  /** The week still lacks an isolation exercise aimed at this section. */
  isolate?: Muscle;
  /** Exercises to offer for it next. Never empty while it isn't done. */
  options: Exercise[];
  isDone: boolean;
}

/** A main lift still to do today. */
export interface OpenLift {
  lift: MainLift;
  /** Its versions this gym and lifter can do, best first. */
  exercises: Exercise[];
  sets: number;
  todaySets: number;
  weekSets: number;
}

export interface SessionPlan {
  goal: TrainingGoal;
  groups: GroupStatus[];
  /** Strength goal only, in the order to do them. */
  openLifts: OpenLift[];
  weekSectionSets: Map<Muscle, number>;
  isComplete: boolean;
}

// ============================================================
// WHICH EXERCISES ARE ON THE TABLE
// ============================================================

export const isPrimaryOn = (ex: Exercise, muscle: Muscle) =>
  ex.activations.some((a) => a.muscle === muscle && a.level === 'primary');

/** Compounds with the lower back as a prime mover (deadlift, rack pull). Per
 *  user feedback: "never doing deadlift as a 3rd exercise, let alone my 2nd." */
const firstOrNever = (ex: Exercise) => ex.type === 'compound' && isPrimaryOn(ex, 'erectors');

/** Skipped today in any version, or replaced by a swap that's been done. */
function isOffToday(ex: Exercise, o: PlanOptions): boolean {
  const isLogged = (id: string) => o.logged.some((l) => l.exerciseId === id);
  const replaced = Object.entries(o.swaps ?? {}).filter(([, to]) => isLogged(to)).map(([from]) => from);
  return (
    !isLogged(ex.id) &&
    [...(o.skipped ?? []), ...replaced].some((id) => {
      const off = getExercise(id);
      return off && sameMovement(off, ex);
    })
  );
}

/** Everything the user has the equipment and experience for right now. */
export function usableExercises(o: PlanOptions): Exercise[] {
  return EXERCISES.filter(
    (ex) =>
      !isOffToday(ex, o) &&
      ex.equipment.every((e) => o.available.includes(e)) &&
      !(o.experienceLevel === 'beginner' && ex.difficulty === 'advanced') &&
      !(firstOrNever(ex) && o.logged.some((l) => l.exerciseId !== ex.id))
  );
}

/**
 * False for compounds whose PRIMARY muscles are at least half outside these
 * regions. Per user feedback: "no one does a bent-over row on chest day just
 * because it touches rear delts — they'd do a face pull." An even split
 * (upright row on a push day) doesn't fit either.
 */
function fitsRegions(ex: Exercise, regions: MuscleRegion[]): boolean {
  if (ex.type !== 'compound') return true;
  const primaries = ex.activations.filter((a) => a.level === 'primary');
  return primaries.filter((a) => regions.includes(MUSCLE_REGION[a.muscle])).length > primaries.length / 2;
}

/** Same pattern AND same prime movers (split squat → walking lunge), or two
 *  versions of one main lift (deadlift → RDL). Stricter than the
 *  recommender's areVariants(), which also groups "reasonable swaps" (hip
 *  thrust for an RDL). */
function sameMovement(a: Exercise, b: Exercise): boolean {
  const primaries = (e: Exercise) =>
    e.activations.filter((x) => x.level === 'primary').map((x) => x.muscle).sort().join();
  const lift = mainLiftOf(a.id);
  return (
    (a.pattern === b.pattern && primaries(a) === primaries(b)) ||
    (lift !== undefined && lift === mainLiftOf(b.id))
  );
}

/** Nothing today trained the same movement, in any version. */
export const isNewMovement = (ex: Exercise, logged: LoggedExercise[]) =>
  !logged.some((l) => {
    const done = getExercise(l.exerciseId);
    return done && sameMovement(done, ex);
  });

/**
 * The least repetitive of these: new movements if there are any, else other
 * versions of one done today (cable for dumbbell lateral raises), else more
 * sets of the same exercise. Without the last two, a muscle with a single
 * movement (calves) could keep a session open forever.
 */
function leastRepetitive(candidates: Exercise[], logged: LoggedExercise[]): Exercise[] {
  const repetition = (ex: Exercise) => {
    const setsToday = logged.filter((l) => l.exerciseId === ex.id).reduce((sum, l) => sum + setsOf(l), 0);
    if (setsToday > 0) return setsToday <= MAX_SETS_PER_EXERCISE - 2 ? 2 : Infinity;
    return isNewMovement(ex, logged) ? 0 : 1;
  };
  const least = Math.min(...candidates.map(repetition));
  return least === Infinity ? [] : candidates.filter((ex) => repetition(ex) === least);
}

// ============================================================
// THE PLAN
// ============================================================

/** The part of the plan that comes from the user's profile and split. */
export function planSettings(profile: UserProfile | null, split: WeeklySplit | null) {
  const sessionsPerWeek: Partial<Record<MuscleRegion, number>> = {};
  for (const day of split?.days ?? []) {
    for (const region of new Set(day.targetRegions)) {
      sessionsPerWeek[region] = (sessionsPerWeek[region] ?? 0) + 1;
    }
  }
  return {
    available: GYM_SETUPS[profile?.gym ?? 'full_gym'].equipment,
    experienceLevel: profile?.experience,
    goal: profile?.goal,
    sessionsPerWeek,
  };
}

const sessionsFor = (region: MuscleRegion, o: PlanOptions) =>
  Math.max(1, o.sessionsPerWeek?.[region] ?? DEFAULT_SESSIONS_PER_WEEK);

const weekOf = (o: PlanOptions) => [
  ...new Map([...(o.weekLogged ?? []), ...o.logged].map((l) => [l.id, l])).values(),
];

export function planGroup(group: MuscleGroup, o: PlanOptions): GroupStatus {
  const { region, large, mustIsolate } = MUSCLE_GROUPS[group];
  const { group: weekly, minSetsPerExercise } = GOALS[o.goal ?? DEFAULT_GOAL];
  const levelOf = (l: LoggedExercise) => {
    const ex = getExercise(l.exerciseId);
    return ex && groupLevels(ex).get(group);
  };
  const week = weekOf(o);
  const todaySets = countGroupSets(o.logged).get(group) ?? 0;
  const weekSets = countGroupSets(week).get(group) ?? 0;
  const todayIds = new Set(o.logged.map((l) => l.id));
  const earlierDirectDays = new Set(
    week.filter((l) => !todayIds.has(l.id) && levelOf(l) === 'primary').map((l) => l.sessionId)
  ).size;
  const needsDirect = earlierDirectDays < DIRECT_DAYS_PER_WEEK;
  const bestActivation = o.logged.reduce<ActivationLevel | undefined>((best, l) => {
    const level = levelOf(l);
    return level ? strongerOf(best, level) : best;
  }, undefined);

  // An even split of the week, or more to catch up if earlier days fell short.
  const sessions = sessionsFor(region, o);
  const beforeToday = weekSets - todaySets;
  const missing = weekly.min - beforeToday;
  const catchUp = missing / Math.max(1, sessions - earlierDirectDays);
  const share = Math.min(MAX_GROUP_SETS_PER_SESSION, Math.max(weekly.min / sessions, catchUp));
  // Large muscles always get their full share: they're what you came to
  // train. Small ones also collect half-sets on other days (rear delts from
  // rows), so they only get what the week is still missing.
  const atLeast = needsDirect ? minSetsPerExercise : 0;
  const wanted = large ? share : Math.min(share, Math.max(atLeast, missing));
  const todayTarget = Math.max(0, Math.round(Math.min(wanted, weekly.max - beforeToday)));

  const direct = usableExercises(o).filter(
    (ex) => groupLevels(ex).get(group) === 'primary' && fitsRegions(ex, [...o.targetRegions, region])
  );
  const isolates = (ex?: Exercise) =>
    !!ex && !!mustIsolate && ex.type === 'isolation' && isPrimaryOn(ex, mustIsolate);
  const isolations = week.some((l) => isolates(getExercise(l.exerciseId))) ? [] : direct.filter(isolates);
  const options = leastRepetitive(isolations.length > 0 ? isolations : direct, o.logged);

  const enoughSets = todayTarget - todaySets <= CLOSE_ENOUGH;
  const hadDirect = bestActivation === 'primary' || !needsDirect;
  return {
    group,
    todaySets,
    weekSets,
    todayTarget,
    bestActivation,
    isolate: isolations.length > 0 ? mustIsolate : undefined,
    options,
    isDone:
      options.length === 0 ||
      weekSets >= weekly.max ||
      (enoughSets && hadDirect && isolations.length === 0),
  };
}

function planMainLifts(o: PlanOptions): OpenLift[] {
  const weekly = GOALS[o.goal ?? DEFAULT_GOAL].mainLift;
  if (!weekly) return [];
  const usable = usableExercises(o);
  const today = countLiftSets(o.logged);
  const week = countLiftSets(weekOf(o));
  const isWanted = (lift: MainLift) =>
    o.targetRegions.includes(MAIN_LIFTS[lift].region) && (week.get(lift) ?? 0) < weekly.max;
  const valueOfTwoMore = (lift: MainLift) => {
    const sets = week.get(lift) ?? 0;
    return strengthValue(sets + 2) - strengthValue(sets);
  };
  const isHeavy = (lift: MainLift) => Number(MAIN_LIFTS[lift].heavy ?? false);

  const started = [...today.keys()]; // in the order they were done
  const next = ALL_MAIN_LIFTS.filter((lift) => !today.has(lift) && isWanted(lift))
    .sort((a, b) => valueOfTwoMore(b) - valueOfTwoMore(a))
    .slice(0, Math.max(0, MAX_MAIN_LIFTS_PER_SESSION - started.length))
    .sort((a, b) => isHeavy(b) - isHeavy(a));

  return [...started, ...next]
    .map((lift, i) => {
      const { region, exerciseIds } = MAIN_LIFTS[lift];
      const todaySets = today.get(lift) ?? 0;
      // The day's first lift gets an extra set. Lifts take turns going
      // first, so twice a week makes about 5 sets each.
      const share = Math.max(i === 0 ? 3 : 2, Math.ceil(weekly.min / sessionsFor(region, o)));
      // A lift you cut short continues with the version you did.
      const done = o.logged.map((l) => l.exerciseId).filter((id) => exerciseIds.includes(id));
      return {
        lift,
        exercises: (done.length > 0 ? done.slice(-1) : exerciseIds)
          .flatMap((id) => usable.find((ex) => ex.id === id) ?? [])
          .filter((ex) => i === 0 || !firstOrNever(ex)),
        sets: share - todaySets,
        todaySets,
        weekSets: week.get(lift) ?? 0,
      };
    })
    .filter((l) => isWanted(l.lift) && l.sets > CLOSE_ENOUGH && l.exercises.length > 0);
}

export function planSession(o: PlanOptions): SessionPlan {
  const targets = new Set(targetGroups(o.targetRegions));
  if (o.focus) targets.add(o.focus);
  const groups = [...targets].map((group) => planGroup(group, o));
  const openLifts = planMainLifts(o);
  return {
    goal: o.goal ?? DEFAULT_GOAL,
    groups,
    openLifts,
    weekSectionSets: countSectionSets(weekOf(o)),
    isComplete: groups.length > 0 && groups.every((g) => g.isDone) && openLifts.length === 0,
  };
}
