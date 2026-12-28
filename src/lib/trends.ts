import type { TrainingLogEntry } from '@/types';
import type { MuscleGroup } from './goals';
import { countGroupSets, setsOf } from './volume';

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
 * weeks (Monday-start) and count sets per muscle group. Empty weeks are
 * emitted as zero buckets on purpose — gaps in the bars ARE the
 * consistency signal.
 */

export interface WeekBucket {
  weekStart: string; // "YYYY-MM-DD" — the Monday of the week
  label: string; // short "Jun 9" of the Monday
  isCurrent: boolean; // the in-progress week
  totalSets: number; // sets performed, each counted once
  groupSets: Map<MuscleGroup, number>; // see countGroupSets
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
  const entriesByWeek = new Map<string, TrainingLogEntry[]>();
  for (const entry of entries) {
    const weekStart = localDateStr(mondayOf(new Date(entry.date + 'T00:00:00')));
    entriesByWeek.set(weekStart, [...(entriesByWeek.get(weekStart) ?? []), entry]);
  }

  return Array.from({ length: weeks }, (_, i) => {
    const monday = new Date(currentMonday);
    monday.setDate(currentMonday.getDate() - (weeks - 1 - i) * 7);
    const weekStart = localDateStr(monday);
    const inWeek = entriesByWeek.get(weekStart) ?? [];
    return {
      weekStart,
      label: monday.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      isCurrent: i === weeks - 1,
      totalSets: inWeek.reduce((sum, e) => sum + setsOf(e), 0),
      groupSets: countGroupSets(inWeek),
    };
  });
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
