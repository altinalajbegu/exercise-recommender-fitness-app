import type { MuscleRegion, TrainingLogEntry } from '@/types';
import { getExercise } from '@/data/exercises';
import { MUSCLE_REGION } from '@/data/muscles';
import { SETS_PER_LOGGED_EXERCISE } from './coverage';

export type { TrainingLogEntry };

/**
 * VOLUME TRENDS — weekly training volume over time.
 *
 * The weekly-sets chart answers "where am I THIS week"; this answers
 * "is my volume trending up, holding, or slipping" — the closest a
 * name-only logger can get to a progressive-overload signal. Total
 * working sets per week is a coarse but honest proxy: more quality
 * sets over time is the primary hypertrophy driver (Schoenfeld 2017).
 *
 * Pure logic: the repository hands us flattened {date, exerciseId}
 * entries (date = the session's local day); we bucket them into ISO
 * weeks (Monday-start) and sum direct working sets. Empty weeks are
 * emitted as zero buckets on purpose — gaps in the bars ARE the
 * consistency signal.
 */

export interface WeekBucket {
  weekStart: string; // "YYYY-MM-DD" — the Monday of the week
  label: string; // short "Jun 9" of the Monday
  isCurrent: boolean; // the in-progress week
  totalSets: number; // sum of working sets across all logged exercises
  byRegion: Record<MuscleRegion, number>; // direct sets per muscle group
}

function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Midnight-local Monday of the week containing `d`. */
function mondayOf(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = x.getDay(); // 0=Sun … 6=Sat
  const offset = dow === 0 ? -6 : 1 - dow; // walk back to Monday
  x.setDate(x.getDate() + offset);
  return x;
}

function emptyRegions(): Record<MuscleRegion, number> {
  return {
    chest: 0,
    back: 0,
    shoulders: 0,
    biceps: 0,
    triceps: 0,
    forearms: 0,
    legs: 0,
    core: 0,
  };
}

/**
 * Bucket a flat training log into a continuous series of the last
 * `weeks` weeks, newest LAST (so bars read left→old, right→now).
 *
 * @param now injectable for tests; defaults to the current date.
 */
export function computeWeeklyTrend(
  entries: TrainingLogEntry[],
  weeks: number,
  now: Date = new Date()
): WeekBucket[] {
  const currentMonday = mondayOf(now);
  const currentMondayStr = localDateStr(currentMonday);

  // Pre-build the continuous week skeleton (oldest → current).
  const buckets: WeekBucket[] = [];
  const indexByWeek = new Map<string, number>();
  for (let i = weeks - 1; i >= 0; i--) {
    const monday = new Date(currentMonday);
    monday.setDate(currentMonday.getDate() - i * 7);
    const weekStart = localDateStr(monday);
    indexByWeek.set(weekStart, buckets.length);
    buckets.push({
      weekStart,
      label: monday.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
      isCurrent: weekStart === currentMondayStr,
      totalSets: 0,
      byRegion: emptyRegions(),
    });
  }

  for (const entry of entries) {
    const ex = getExercise(entry.exerciseId);
    if (!ex) continue;
    const monday = mondayOf(new Date(entry.date + 'T00:00:00'));
    const idx = indexByWeek.get(localDateStr(monday));
    if (idx === undefined) continue; // outside the window

    const bucket = buckets[idx];
    const setCount = entry.sets ?? SETS_PER_LOGGED_EXERCISE;
    bucket.totalSets += setCount;

    // Direct sets per group: each exercise counts once per region it's
    // a primary mover for (mirrors computeWeeklyGroupVolume).
    const primaryRegions = new Set<MuscleRegion>();
    for (const act of ex.activations) {
      if (act.level === 'primary') primaryRegions.add(MUSCLE_REGION[act.muscle]);
    }
    for (const region of primaryRegions) {
      bucket.byRegion[region] += setCount;
    }
  }

  return buckets;
}

/** Mean of the non-zero (trained) weeks — the dashed reference line. */
export function trainedWeekAverage(
  buckets: WeekBucket[],
  pick: (b: WeekBucket) => number
): number {
  const trained = buckets.map(pick).filter((v) => v > 0);
  if (trained.length === 0) return 0;
  return trained.reduce((a, b) => a + b, 0) / trained.length;
}
