import { db } from './db';
import { DEFAULT_SETS } from '@/lib/goals';
import type {
  WorkoutSession,
  LoggedExercise,
  MuscleRegion,
  TrainingLogEntry,
} from '@/types';

/**
 * WORKOUT REPOSITORY
 *
 * The seam between workout UI and storage. UI only ever calls
 * functions defined here — never touches `db` directly. To swap
 * to a cloud backend later, replace the bodies of these functions
 * with `fetch('/api/...')` calls. The signatures stay identical.
 *
 * Key design decision: we expose USE-CASE functions (`getTodaySession`,
 * `endSession`), not generic CRUD (`updateSessionById`). This is
 * because:
 *   1. Use cases are testable units
 *   2. Generic CRUD leaks storage details into the UI
 *   3. When we migrate to cloud, the API endpoints will likely be
 *      use-case-shaped anyway
 */

// ============================================================
// HELPERS
// ============================================================

/** YYYY-MM-DD in the user's local time. We don't use UTC here
 *  because "today's workout" is a local-time concept — a 11pm
 *  workout shouldn't show up as tomorrow's. */
export function todayDate(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** ISO date for N days ago (local), or N days before `from`. Used for
 *  weekly aggregation. */
export function dateNDaysAgo(n: number, from?: string): string {
  const d = from ? new Date(from + 'T00:00:00') : new Date();
  d.setDate(d.getDate() - n);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Generate a unique id. Crypto-random when available, fallback
 *  to timestamp+random for older browsers. We use string IDs
 *  everywhere so swap-out to UUIDs later doesn't change types. */
function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${rand}`;
}

// ============================================================
// SESSIONS
// ============================================================

/**
 * Get the current session for today, or null if none has been started.
 * "Current" = the latest session for today's date that hasn't ended.
 */
export async function getTodaySession(): Promise<WorkoutSession | null> {
  // Cross-midnight defense: if the user started a workout late at
  // night and is now in the early morning of the next day, we still
  // want to surface that session. We look for any in-progress
  // (no endedAt) session started in the last 6 hours, regardless of
  // its stored date. Anything older than 6 hours is assumed orphaned
  // by a browser crash and is ignored.
  //
  // Implementation note: `startedAt` isn't indexed in Dexie, so we
  // can't use `where().above()`. The cost of toArray+filter is fine
  // — typical user has at most a few dozen sessions over a year.
  const SIX_HOURS = 6 * 60 * 60 * 1000;
  const recentCutoff = Date.now() - SIX_HOURS;
  const all = await db.sessions.toArray();
  const activeRecent = all.find(
    (s) => !s.endedAt && s.startedAt > recentCutoff
  );
  if (activeRecent) return activeRecent;

  // Otherwise: usual behavior — today's session, in-progress preferred.
  const today = todayDate();
  const sessions = all.filter((s) => s.date === today);
  const active = sessions.find((s) => !s.endedAt);
  if (active) return active;
  return sessions.sort((a, b) => b.startedAt - a.startedAt)[0] ?? null;
}

/**
 * Start a new session today with the given target regions.
 * If a session already exists for today, return it instead — we don't
 * want to accidentally split a workout into two sessions if the user
 * navigates away and back.
 *
 * Wrapped in a transaction to defend against concurrent double-clicks:
 * if two `startSession` calls land near-simultaneously, the transaction
 * serializes them and the second sees the first's session.
 */
export async function startSession(
  targetRegions: MuscleRegion[]
): Promise<WorkoutSession> {
  return db.transaction('rw', db.sessions, async () => {
    const today = todayDate();
    const existing = await db.sessions
      .where('date')
      .equals(today)
      .toArray();
    const active = existing.find((s) => !s.endedAt);
    if (active) return active;

    const session: WorkoutSession = {
      id: makeId('session'),
      date: today,
      targetRegions,
      startedAt: Date.now(),
    };
    await db.sessions.add(session);
    return session;
  });
}

/**
 * Update the target regions of an in-progress session. The user might
 * change their mind: "actually let's add core to this back day."
 */
export async function updateSessionTargets(
  sessionId: string,
  targetRegions: MuscleRegion[]
): Promise<void> {
  await db.sessions.update(sessionId, { targetRegions });
}

/** Do `toId` instead of `fromId` for the rest of today, e.g. because its
 *  machine is taken. Swapping to itself brings the original back. */
export async function swapExercise(sessionId: string, fromId: string, toId: string): Promise<void> {
  await db.sessions.where('id').equals(sessionId).modify((s) => {
    const { [fromId]: _, ...others } = s.swaps ?? {};
    s.swaps = fromId === toId ? others : { ...others, [fromId]: toId };
  });
}

/** Stop suggesting an exercise for the rest of today, or undo that. */
export async function setSkipped(sessionId: string, exerciseId: string, skipped: boolean): Promise<void> {
  await db.sessions.where('id').equals(sessionId).modify((s) => {
    const others = (s.skipped ?? []).filter((id) => id !== exerciseId);
    s.skipped = skipped ? [...others, exerciseId] : others;
  });
}

/**
 * Mark a session as ended. We don't delete sessions or logs — they're
 * historical data. "Ending" just records when the user finished.
 */
export async function endSession(sessionId: string): Promise<void> {
  await db.sessions.update(sessionId, { endedAt: Date.now() });
}

// ============================================================
// LOGGED EXERCISES
// ============================================================

/**
 * Log an exercise to a session. Returns the created LoggedExercise
 * so the UI can display it without re-fetching.
 */
export async function logExercise(
  sessionId: string,
  exerciseId: string,
  entry: { sets?: number; reps?: number } = {}
): Promise<LoggedExercise> {
  const log: LoggedExercise = {
    id: makeId('log'),
    sessionId,
    exerciseId,
    loggedAt: Date.now(),
    sets: entry.sets ?? DEFAULT_SETS,
    reps: entry.reps,
  };
  await db.loggedExercises.add(log);
  return log;
}

/**
 * Adjust a logged exercise's set count and/or reps (the workout-page
 * steppers). Values clamp to >= 1 so the UI can't write a zero/negative
 * count. Pure storage — the live coverage/volume views refresh
 * automatically via Dexie liveQuery once the row changes.
 */
export async function updateLoggedExercise(
  logId: string,
  changes: { sets?: number; reps?: number }
): Promise<void> {
  const patch: Partial<LoggedExercise> = {};
  if (changes.sets !== undefined) patch.sets = Math.max(1, Math.round(changes.sets));
  if (changes.reps !== undefined) patch.reps = Math.max(1, Math.round(changes.reps));
  if (Object.keys(patch).length === 0) return;
  await db.loggedExercises.update(logId, patch);
}

/**
 * The most recent logged instance of an exercise (across all sessions),
 * used to pre-fill the set/rep steppers with "same as last time" so a
 * repeat log is one tap. Returns null if it's never been logged, or if
 * the latest log predates set tracking (no `sets`) — the caller then
 * falls back to the suggested scheme. `exerciseId` is an indexed column.
 */
export async function getLastEntryForExercise(
  exerciseId: string
): Promise<{ sets: number; reps?: number } | null> {
  const logs = await db.loggedExercises
    .where('exerciseId')
    .equals(exerciseId)
    .toArray();
  if (logs.length === 0) return null;
  const latest = logs.reduce((a, b) => (b.loggedAt > a.loggedAt ? b : a));
  if (typeof latest.sets !== 'number') return null;
  return { sets: latest.sets, reps: latest.reps };
}

/** Remove a single logged exercise. Used when the user mistypes. */
export async function unlogExercise(logId: string): Promise<void> {
  await db.loggedExercises.delete(logId);
}

/**
 * Bulk-delete all logged exercises in a session. One DB transaction
 * via Dexie's `where().delete()` — atomic and faster than looping
 * unlogExercise. Used by the "Clear all" button on the workout page
 * for cases where the user wants to start over without ending and
 * restarting the session.
 */
export async function clearSessionLogs(sessionId: string): Promise<void> {
  await db.loggedExercises
    .where('sessionId')
    .equals(sessionId)
    .delete();
}

/** Get a specific session by id. Used by the summary page. */
export async function getSessionById(
  sessionId: string
): Promise<WorkoutSession | undefined> {
  return db.sessions.get(sessionId);
}

/** All logged exercises for a session, in log order. */
export async function getSessionLogs(
  sessionId: string
): Promise<LoggedExercise[]> {
  const logs = await db.loggedExercises
    .where('sessionId')
    .equals(sessionId)
    .toArray();
  return logs.sort((a, b) => a.loggedAt - b.loggedAt);
}

/**
 * All logged exercises in the 7 days up to and including `endDate`. Used to
 * count weekly sets: today's for the recommender, a past session's own week
 * for its summary.
 */
export async function getWeekLogs(endDate: string = todayDate()): Promise<LoggedExercise[]> {
  return getLogsBetween(dateNDaysAgo(6, endDate), endDate);
}

/** All logged exercises on one date, over all its sessions: ending a
 *  session by accident doesn't make the app ask for its sets again. */
export async function getDayLogs(date: string = todayDate()): Promise<LoggedExercise[]> {
  const logs = await getLogsBetween(date, date);
  return logs.sort((a, b) => a.loggedAt - b.loggedAt);
}

/**
 * Implementation note: we filter by sessionId-via-session-date rather
 * than indexing dates on logs directly. The reason: logs inherit
 * their date from the session they belong to. If a session ends at
 * 11:59pm and a log timestamps at 12:01am, we still want it counted
 * with the session's date, not the log's calendar day.
 */
async function getLogsBetween(firstDate: string, lastDate: string): Promise<LoggedExercise[]> {
  const sessions = await db.sessions
    .where('date')
    .between(firstDate, lastDate, true, true)
    .toArray();
  const sessionIds = sessions.map((s) => s.id);
  if (sessionIds.length === 0) return [];
  return await db.loggedExercises
    .where('sessionId')
    .anyOf(sessionIds)
    .toArray();
}

/** Bulk delete a session and all its logs (for "delete this session"). */
export async function deleteSession(sessionId: string): Promise<void> {
  await db.transaction('rw', db.sessions, db.loggedExercises, async () => {
    await db.loggedExercises
      .where('sessionId')
      .equals(sessionId)
      .delete();
    await db.sessions.delete(sessionId);
  });
}

// ============================================================
// HISTORY
// ============================================================

/** Recent sessions, newest first. For history view. */
export async function getRecentSessions(limit = 30): Promise<WorkoutSession[]> {
  const all = await db.sessions.toArray();
  return all.sort((a, b) => b.startedAt - a.startedAt).slice(0, limit);
}

/** Every date with a completed session. Unlimited on purpose: the day
 *  streak needs the full history. */
export async function getTrainedDates(): Promise<Set<string>> {
  const all = await db.sessions.toArray();
  return new Set(all.filter((s) => s.endedAt).map((s) => s.date));
}

/**
 * Flattened training log for the past `days` days: every logged
 * exercise paired with the LOCAL DATE of the session it belongs to.
 * Feeds pure-logic trend bucketing (see `src/lib/trends.ts`).
 *
 * Logs inherit their session's date (same rationale as getWeekLogs:
 * a log timestamped past midnight still belongs to its session's day).
 * In-progress sessions are included so the current week reflects work
 * logged today.
 */
export async function getTrainingLog(days: number): Promise<TrainingLogEntry[]> {
  const since = dateNDaysAgo(days - 1); // window INCLUDING today
  const sessions = await db.sessions
    .where('date')
    .aboveOrEqual(since)
    .toArray();
  if (sessions.length === 0) return [];
  const dateBySession = new Map(sessions.map((s) => [s.id, s.date]));
  const logs = await db.loggedExercises
    .where('sessionId')
    .anyOf(sessions.map((s) => s.id))
    .toArray();
  return logs.map((l) => ({
    date: dateBySession.get(l.sessionId)!,
    exerciseId: l.exerciseId,
    sets: l.sets,
  }));
}
