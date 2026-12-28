import type { ActivationLevel, Exercise, LoggedExercise, Muscle } from '@/types';
import { getExercise } from '@/data/exercises';
import {
  DEFAULT_SETS,
  GROUP_OF,
  mainLiftOf,
  SET_CREDIT,
  type MainLift,
  type MuscleGroup,
  type SetRange,
} from './goals';

/**
 * SET COUNTING — turns logs into sets per muscle group, section and lift.
 * The recommender and every chart count through here, so the app never
 * shows two different numbers for the same week.
 */

/** Anything with an exercise and a set count: live logs or history rows. */
export type SetLog = Pick<LoggedExercise, 'exerciseId' | 'sets'>;

const LEVELS: ActivationLevel[] = ['tertiary', 'secondary', 'primary'];

export const setsOf = (log: SetLog) => log.sets ?? DEFAULT_SETS;

export function strongerOf(a: ActivationLevel | undefined, b: ActivationLevel): ActivationLevel {
  return a && LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b;
}

/** How directly an exercise trains each group: its strongest section counts. */
export function groupLevels(ex: Exercise): Map<MuscleGroup, ActivationLevel> {
  const levels = new Map<MuscleGroup, ActivationLevel>();
  for (const { muscle, level } of ex.activations) {
    const group = GROUP_OF[muscle];
    levels.set(group, strongerOf(levels.get(group), level));
  }
  return levels;
}

function add<K>(totals: Map<K, number>, key: K, sets: number) {
  if (sets > 0) totals.set(key, (totals.get(key) ?? 0) + sets);
}

/** Sets per group, counted once per group however many of its sections an
 *  exercise hits: a press on mid and upper chest is not two chest sets. */
export function countGroupSets(logs: SetLog[]): Map<MuscleGroup, number> {
  const totals = new Map<MuscleGroup, number>();
  for (const log of logs) {
    const ex = getExercise(log.exerciseId);
    if (!ex) continue;
    for (const [group, level] of groupLevels(ex)) add(totals, group, setsOf(log) * SET_CREDIT[level]);
  }
  return totals;
}

/** Sets per section (upper chest, lats). For steering and drill-downs only:
 *  sections overlap, so they don't add up to the group's count. */
export function countSectionSets(logs: SetLog[]): Map<Muscle, number> {
  const totals = new Map<Muscle, number>();
  for (const log of logs) {
    for (const { muscle, level } of getExercise(log.exerciseId)?.activations ?? []) {
      add(totals, muscle, setsOf(log) * SET_CREDIT[level]);
    }
  }
  return totals;
}

/** Sets per main lift, whichever of its variants was done. */
export function countLiftSets(logs: SetLog[]): Map<MainLift, number> {
  const totals = new Map<MainLift, number>();
  for (const log of logs) {
    const lift = mainLiftOf(log.exerciseId);
    if (lift) add(totals, lift, setsOf(log));
  }
  return totals;
}

export type RangeZone = 'below' | 'in' | 'above';

/** Where a week's sets sit against the goal's range, ends included. */
export function zoneOf(sets: number, { min, max }: SetRange): RangeZone {
  if (sets < min) return 'below';
  return sets <= max ? 'in' : 'above';
}
