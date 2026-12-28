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
  const actives = all.filter((s) => s.isActive);

  // Defensive: if somehow two splits are both marked active (stale
  // data from before the multi-split transaction was added), keep
  // the most recently created one and deactivate the others.
  if (actives.length > 1) {
    actives.sort((a, b) => b.createdAt - a.createdAt);
    const keep = actives[0];
    await db.transaction('rw', db.splits, async () => {
      for (const s of actives.slice(1)) {
        await db.splits.update(s.id, { isActive: false });
      }
    });
    return keep;
  }
  if (actives.length === 1) return actives[0];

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

/**
 * Activate a split (and deactivate the others). Atomic via Dexie
 * transaction — at most one split can have isActive=true at any
 * given time. The recommender and dashboard use readActiveSplit()
 * which trusts this invariant.
 */
export async function setActiveSplit(splitId: string): Promise<void> {
  await db.transaction('rw', db.splits, async () => {
    // Deactivate everything that's currently active. Using toArray
    // then filter (not Dexie's where().equals on isActive) to match
    // the existing access pattern — booleans aren't reliably
    // indexable in Dexie.
    const all = await db.splits.toArray();
    for (const s of all) {
      if (s.isActive) {
        await db.splits.update(s.id, { isActive: false });
      }
    }
    // Activate the chosen one
    await db.splits.update(splitId, { isActive: true });
  });
}

/**
 * Blank week — every day is rest, no regions selected, no labels.
 * Used for "create a new split from scratch." First-time users get
 * the PPL default instead (via defaultSplit) so they have something
 * to play with immediately.
 */
function blankDays(): SplitDay[] {
  return [
    { day: 0, targetRegions: [], label: '' },
    { day: 1, targetRegions: [], label: '' },
    { day: 2, targetRegions: [], label: '' },
    { day: 3, targetRegions: [], label: '' },
    { day: 4, targetRegions: [], label: '' },
    { day: 5, targetRegions: [], label: '' },
    { day: 6, targetRegions: [], label: '' },
  ];
}

/**
 * Create a new split. Behaviors:
 *   - With cloneFromId  → deep-copy days from that split
 *   - Without cloneFromId → blank week (every day is rest)
 *
 * Previously this defaulted to the PPL template even with no clone
 * source, which made new splits feel like duplicates of the
 * pre-existing one. Blank is the right empty state — user explicitly
 * fills it.
 *
 * The new split is NOT automatically activated.
 */
export async function createSplit(
  name: string,
  cloneFromId?: string
): Promise<WeeklySplit> {
  let days: SplitDay[];
  if (cloneFromId) {
    const source = await db.splits.get(cloneFromId);
    if (source) {
      // Deep clone the days so edits don't leak back
      days = source.days.map((d) => ({
        ...d,
        targetRegions: [...d.targetRegions],
      }));
    } else {
      days = blankDays();
    }
  } else {
    days = blankDays();
  }
  const split: WeeklySplit = {
    id: crypto.randomUUID(),
    name: name.trim() || 'New Split',
    days,
    isActive: false,
    createdAt: Date.now(),
  };
  await db.splits.put(split);
  return split;
}

/**
 * Delete a split. If the deleted split was active, automatically
 * activate the most recently created remaining split (or recreate
 * the default if none exist — every user always has at least one
 * split available).
 */
export async function deleteSplit(splitId: string): Promise<void> {
  await db.transaction('rw', db.splits, async () => {
    const target = await db.splits.get(splitId);
    if (!target) return;
    const wasActive = target.isActive;
    await db.splits.delete(splitId);
    if (wasActive) {
      // Pick another split to activate. Sorted in memory because
      // `createdAt` isn't indexed, and Dexie's orderBy() throws on
      // unindexed fields.
      const remaining = (await db.splits.toArray()).sort(
        (a, b) => b.createdAt - a.createdAt
      );
      if (remaining.length > 0) {
        await db.splits.update(remaining[0].id, { isActive: true });
      } else {
        // No splits left — seed a fresh default
        await db.splits.add(defaultSplit());
      }
    }
  });
}
