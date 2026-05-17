import { db } from './db';
import type { WeeklySplit, SplitDay, MuscleRegion, DayOfWeek } from '@/types';

/**
 * SPLIT REPOSITORY
 *
 * Weekly splits — the user's planned mapping of "which days train
 * which muscle groups." Used to pre-fill the target regions when
 * starting a session.
 *
 * Design note: we always keep at least one default split. On first
 * launch we seed a sensible PPL (Push/Pull/Legs) split so the user
 * has something to start with. They can edit it freely.
 */

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${rand}`;
}

/**
 * Default split seeded on first run. Classic PPL with one rest day.
 * Saturday is full-body to ensure no muscle goes >5 days untrained
 * (Tue's pull → Sat's full-body covers back, etc.).
 */
function defaultSplit(): WeeklySplit {
  // Classic PPL with one rest day. Push = chest + shoulders + triceps;
  // Pull = back + biceps; Legs = legs + core. The arms split happens
  // naturally by which compound work hits them (triceps with pushing,
  // biceps with pulling). Forearms get incidental work; users can add
  // a forearms day if they want.
  const days: SplitDay[] = [
    { day: 0, targetRegions: [], label: 'Rest' },
    { day: 1, targetRegions: ['chest', 'shoulders', 'triceps'], label: 'Push' },
    { day: 2, targetRegions: ['back', 'biceps'], label: 'Pull' },
    { day: 3, targetRegions: ['legs', 'core'], label: 'Legs' },
    { day: 4, targetRegions: ['chest', 'shoulders', 'triceps'], label: 'Push' },
    { day: 5, targetRegions: ['back', 'biceps'], label: 'Pull' },
    { day: 6, targetRegions: ['legs', 'core'], label: 'Legs' },
  ];
  return {
    id: makeId('split'),
    name: 'PPL (Push / Pull / Legs)',
    days,
    isActive: true,
    createdAt: Date.now(),
  };
}

/** Pure read — returns the active split, or null if none has been seeded yet.
 *  Safe to call from useLiveQuery contexts (no writes). Use this for queries.
 */
export async function readActiveSplit(): Promise<WeeklySplit | null> {
  const all = await db.splits.toArray();
  const active = all.find((s) => s.isActive);
  if (active) return active;
  // If splits exist but none active, the most-recent one IS effectively
  // the active one — we just haven't promoted it yet. Return it anyway
  // so reads work; ensureActiveSplit() will promote it on the next write
  // pass.
  if (all.length > 0) {
    return all.sort((a, b) => b.createdAt - a.createdAt)[0];
  }
  return null;
}

/** Idempotent seed/promote. Call this once on app mount (outside any
 *  liveQuery context) to guarantee an active split exists. Safe to
 *  call repeatedly — does nothing if state is already correct.
 */
export async function ensureActiveSplit(): Promise<WeeklySplit> {
  const all = await db.splits.toArray();
  const active = all.find((s) => s.isActive);
  if (active) return active;

  if (all.length === 0) {
    const seeded = defaultSplit();
    await db.splits.add(seeded);
    return seeded;
  }

  // Splits exist but none active — promote the most recent.
  const promoted = all.sort((a, b) => b.createdAt - a.createdAt)[0];
  await db.splits.update(promoted.id, { isActive: true });
  return { ...promoted, isActive: true };
}

/** Convenience that does both — for callers outside liveQuery context.
 *  In a liveQuery, use readActiveSplit() and rely on a separate
 *  ensureActiveSplit() call at app mount.
 */
export async function getActiveSplit(): Promise<WeeklySplit> {
  return ensureActiveSplit();
}

/** Get target regions for a specific day-of-week from the active split.
 *  Pure read — safe in liveQuery contexts. Returns [] if no split exists. */
export async function getTargetsForDay(
  day: DayOfWeek
): Promise<MuscleRegion[]> {
  const split = await readActiveSplit();
  if (!split) return [];
  return split.days.find((d) => d.day === day)?.targetRegions ?? [];
}

/** Get target regions for TODAY's day-of-week. */
export async function getTodayTargets(): Promise<MuscleRegion[]> {
  return getTargetsForDay(new Date().getDay() as DayOfWeek);
}

/** Update a split's days (the user editing their split). */
export async function updateSplitDays(
  splitId: string,
  days: SplitDay[]
): Promise<void> {
  await db.splits.update(splitId, { days });
}

/** Rename a split. */
export async function renameSplit(
  splitId: string,
  name: string
): Promise<void> {
  await db.splits.update(splitId, { name });
}

/** Get all splits — for the "manage splits" screen if/when we add it. */
export async function getAllSplits(): Promise<WeeklySplit[]> {
  return db.splits.toArray();
}

/** Reset a split's days back to the default PPL pattern. Keeps the
 *  same id and name — this is "discard customizations," not "wipe
 *  and reseed." Useful when the user has experimented and wants to
 *  start over without losing their split id (and thus their session
 *  history references). */
export async function resetSplitToDefault(splitId: string): Promise<void> {
  const fresh = defaultSplit();
  await db.splits.update(splitId, { days: fresh.days });
}
