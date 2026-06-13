'use client';

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import {
  getRecentSessions,
  getSessionLogs,
  deleteSession,
} from '@/repositories/workout';
import { getExercise } from '@/data/exercises';
import { REGION_LABEL } from '@/data/muscles';
import type { WorkoutSession, LoggedExercise, MuscleRegion } from '@/types';

/**
 * WORKOUT HISTORY PAGE
 * ====================
 *
 * Reverse-chronological list of past sessions. Default state: each
 * session is a collapsed card with date, regions, exercise count,
 * duration. Click to expand and see logged exercises in the order
 * they were performed.
 *
 * Scope decisions:
 *   - No editing past sessions (footgun: invalidates derived state)
 *   - No filtering / search (premature for typical history size)
 *   - No graphs / per-muscle trends (its own feature later)
 *   - Has delete (with confirmation) so users can prune mistakes
 *
 * Performance: we fetch ALL sessions up to 100 in a single query.
 * For more than 100 historical sessions, we'd need pagination, but
 * a user with 100 sessions has trained 3x/week for 8 months — well
 * past MVP audience.
 */

export default function HistoryPage() {
  // We pull up to 100 sessions and let the user scroll. The Dexie
  // query is reverse-chronological by date.
  const sessions = useLiveQuery(() => getRecentSessions(100), []);

  if (sessions === undefined) {
    return <div className="text-slate-500">Loading...</div>;
  }

  // Filter out in-progress sessions — those belong on /workout, not
  // here. Showing them in history would be confusing ("did I finish
  // it or not?").
  const completed = sessions.filter((s) => s.endedAt !== undefined);

  if (completed.length === 0) {
    return (
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-semibold">Workout history</h1>
        </header>
        <EmptyState />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex items-baseline justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Workout history</h1>
          <p className="text-sm text-slate-500 mt-1">
            {completed.length} {completed.length === 1 ? 'session' : 'sessions'} logged
          </p>
        </div>
        <Link
          href="/workout"
          className="text-sm text-blue-500 hover:text-blue-600"
        >
          Start a workout →
        </Link>
      </header>

      <div className="space-y-2">
        {completed.map((session) => (
          <SessionCard key={session.id} session={session} />
        ))}
      </div>
    </div>
  );
}

// ============================================================
// EMPTY STATE — first-time user
// ============================================================

function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3">
      <div className="text-2xl">🏋️</div>
      <div className="font-medium text-slate-700 dark:text-slate-200">
        No workouts logged yet
      </div>
      <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
        Each session you complete will appear here — date, muscles trained,
        exercises logged, and duration.
      </p>
      <Link
        href="/workout"
        className="inline-block px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm font-medium"
      >
        Start your first workout →
      </Link>
    </div>
  );
}

// ============================================================
// SESSION CARD — collapsed by default, expand to see exercises
// ============================================================

function SessionCard({ session }: { session: WorkoutSession }) {
  const [expanded, setExpanded] = useState(false);

  // Only fetch logs when expanded. Saves a query per row on the
  // collapsed view (typical case).
  const logs = useLiveQuery(
    () => (expanded ? getSessionLogs(session.id) : Promise.resolve([])),
    [expanded, session.id]
  );

  const onDelete = async (e: React.MouseEvent) => {
    // Stop the click from also toggling expand
    e.stopPropagation();
    if (
      !confirm(
        `Delete this workout from ${formatDate(session.date)}? This can't be undone.`
      )
    ) {
      return;
    }
    await deleteSession(session.id);
  };

  return (
    <article
      className={
        'rounded-lg border bg-white dark:bg-slate-900 transition-colors ' +
        (expanded
          ? 'border-slate-300 dark:border-slate-600'
          : 'border-slate-200 dark:border-slate-700')
      }
    >
      {/* Header — clickable to toggle */}
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full p-4 flex items-start justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
      >
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="font-medium">{formatDate(session.date)}</span>
            <span className="text-xs text-slate-500 tabular-nums">
              {formatDuration(session)}
            </span>
          </div>
          <RegionChips regions={session.targetRegions} />
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 text-right flex-shrink-0 pt-1">
          {expanded ? '▾' : '▸'}
        </div>
      </button>

      {/* Expanded body — exercise list */}
      {expanded && (
        <div className="border-t border-slate-200 dark:border-slate-700 p-4 space-y-3">
          <ExerciseList logs={logs} />
          <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-800">
            <Link
              href={`/workout/summary/${session.id}`}
              className="text-xs text-blue-500 hover:text-blue-600"
            >
              View full summary →
            </Link>
            <button
              onClick={onDelete}
              className="text-xs text-slate-400 hover:text-rose-500 transition-colors"
            >
              Delete this session
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function RegionChips({ regions }: { regions: MuscleRegion[] }) {
  if (regions.length === 0) {
    return (
      <span className="text-xs text-slate-400 italic">No targets set</span>
    );
  }
  return (
    <div className="flex flex-wrap gap-1">
      {regions.map((r) => (
        <span
          key={r}
          className="text-xs px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium"
        >
          {REGION_LABEL[r]}
        </span>
      ))}
    </div>
  );
}

function ExerciseList({ logs }: { logs: LoggedExercise[] | undefined }) {
  if (logs === undefined) {
    return <div className="text-sm text-slate-500 italic">Loading exercises...</div>;
  }
  if (logs.length === 0) {
    return (
      <div className="text-sm text-slate-500 italic">
        No exercises logged in this session.
      </div>
    );
  }

  // Sort by loggedAt to show the order the user performed them.
  const sorted = [...logs].sort((a, b) => a.loggedAt - b.loggedAt);

  return (
    <ol className="space-y-1.5">
      {sorted.map((log, idx) => {
        const exercise = getExercise(log.exerciseId);
        return (
          <li
            key={log.id}
            className="flex items-baseline gap-3 text-sm"
          >
            <span className="text-xs text-slate-400 tabular-nums w-5 flex-shrink-0">
              {idx + 1}.
            </span>
            <span className="flex-1">
              {exercise?.name ?? <em className="text-slate-400">Unknown exercise</em>}
            </span>
            {exercise && (
              <span className="text-xs text-slate-400 capitalize flex-shrink-0">
                {exercise.type}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// ============================================================
// HELPERS
// ============================================================

/**
 * Format a YYYY-MM-DD date string into something readable.
 * "Today", "Yesterday", or "Mon, May 5" for older dates.
 * Keeps history skimmable — the user reads "Yesterday" faster than
 * the actual date string.
 */
function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round(
    (today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) {
    return d.toLocaleDateString(undefined, { weekday: 'long' });
  }
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Compute and format session duration as "1h 12m" or "45m".
 * If the session was never properly ended (no endedAt), we hide
 * duration rather than fake a value.
 */
function formatDuration(session: WorkoutSession): string {
  if (!session.endedAt) return '';
  const ms = session.endedAt - session.startedAt;
  const totalMinutes = Math.round(ms / 60000);
  if (totalMinutes < 1) return '<1m';
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
