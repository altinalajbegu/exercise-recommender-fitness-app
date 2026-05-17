import { db } from './db';
import type {
  WorkoutSession,
  LoggedExercise,
  MuscleRegion,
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

/** ISO date for N days ago (local). Used for weekly aggregation. */
export function dateNDaysAgo(n: number): string {
  const d = new Date();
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
  const today = todayDate();
  const sessions = await db.sessions
    .where('date')
    .equals(today)
    .toArray();
  // If multiple, pick the most recent that hasn't ended. If all
  // ended, pick the most recent one (user might want to view it).
  const active = sessions.find((s) => !s.endedAt);
  if (active) return active;
  return sessions.sort((a, b) => b.startedAt - a.startedAt)[0] ?? null;
}

/**
 * Start a new session today with the given target regions.
 * If a session already exists for today, return it instead — we don't
 * want to accidentally split a workout into two sessions if the user
 * navigates away and back.
 */
export async function startSession(
  targetRegions: MuscleRegion[]
): Promise<WorkoutSession> {
  const existing = await getTodaySession();
  if (existing && !existing.endedAt) return existing;

  const session: WorkoutSession = {
    id: makeId('session'),
    date: todayDate(),
    targetRegions,
    startedAt: Date.now(),
  };
  await db.sessions.add(session);
  return session;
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
  exerciseId: string
): Promise<LoggedExercise> {
  const log: LoggedExercise = {
    id: makeId('log'),
    sessionId,
    exerciseId,
    loggedAt: Date.now(),
  };
  await db.loggedExercises.add(log);
  return log;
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
 * All logged exercises in the past 7 days. Used by the recommender
 * for weekly volume bias.
 *
 * Implementation note: we filter by sessionId-via-session-date rather
 * than indexing dates on logs directly. The reason: logs inherit
 * their date from the session they belong to. If a session ends at
 * 11:59pm and a log timestamps at 12:01am, we still want it counted
 * with the session's date, not the log's calendar day.
 */
export async function getWeekLogs(): Promise<LoggedExercise[]> {
  const since = dateNDaysAgo(6); // past 7 days INCLUDING today
  const recentSessions = await db.sessions
    .where('date')
    .aboveOrEqual(since)
    .toArray();
  const sessionIds = recentSessions.map((s) => s.id);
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
