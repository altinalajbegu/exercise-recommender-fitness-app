'use client';

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'motion/react';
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
 * RECENT SESSIONS — the former /history page, now folded under the
 * Train home (you scroll past today's plan to reach it). History is no
 * longer its own tab; this is the single place past sessions live.
 *
 * Each session is a collapsed card; tap to expand the logged exercises.
 * Reverse-chronological, up to 100 (a user with 100 sessions has trained
 * 3x/week for 8 months — well past the MVP audience).
 */
export function RecentSessions() {
  // Collapsed by default — this is the opening page, so history stays out of
  // the way until you ask for it.
  const [open, setOpen] = useState(false);
  const sessions = useLiveQuery(() => getRecentSessions(100), []);
  if (sessions === undefined) return null;

  // In-progress sessions belong to the live view above, not history.
  const completed = sessions.filter((s) => s.endedAt !== undefined);

  return (
    <section>
      <motion.button
        onClick={() => setOpen((o) => !o)}
        whileTap={{ scale: 0.99 }}
        className="w-full flex items-center justify-between py-1"
      >
        <span className="font-mono text-xs uppercase tracking-label text-faint">
          Recent sessions
          {completed.length > 0 && (
            <span className="text-muted"> · {completed.length}</span>
          )}
        </span>
        <motion.span
          animate={{ rotate: open ? 90 : 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          className="text-muted text-sm"
        >
          ▸
        </motion.span>
      </motion.button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 38 }}
            className="overflow-hidden"
          >
            {completed.length === 0 ? (
              <p className="text-sm text-muted pt-3">
                Completed sessions show up here — date, muscles trained, and the
                exercises you logged.
              </p>
            ) : (
              <div className="space-y-2 pt-3">
                {completed.map((session) => (
                  <SessionCard key={session.id} session={session} />
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function SessionCard({ session }: { session: WorkoutSession }) {
  const [expanded, setExpanded] = useState(false);

  const logs = useLiveQuery(
    () => (expanded ? getSessionLogs(session.id) : Promise.resolve([])),
    [expanded, session.id]
  );

  const onDelete = async (e: React.MouseEvent) => {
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
        'rounded-xl border bg-surface transition-colors ' +
        (expanded ? 'border-line-strong' : 'border-line')
      }
    >
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full p-4 flex items-start justify-between gap-3 text-left active:scale-[0.99] transition-transform"
      >
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="font-semibold">{formatDate(session.date)}</span>
            <span className="font-mono text-xs text-muted tabular-nums">
              {formatDuration(session)}
            </span>
          </div>
          <RegionChips regions={session.targetRegions} />
        </div>
        <div className="text-muted text-sm flex-shrink-0 pt-1">
          {expanded ? '▾' : '▸'}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-line p-4 space-y-3">
          <ExerciseList logs={logs} />
          <div className="flex justify-between items-center pt-2 border-t border-line">
            <Link
              href={`/workout/summary/${session.id}`}
              className="text-xs text-accent hover:underline"
            >
              View full summary →
            </Link>
            <button
              onClick={onDelete}
              className="text-xs text-muted hover:text-rose-400 transition-colors"
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function RegionChips({ regions }: { regions: MuscleRegion[] }) {
  if (regions.length === 0) {
    return <span className="text-xs text-faint italic">No targets set</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {regions.map((r) => (
        <span
          key={r}
          className="font-mono text-[10px] uppercase tracking-label px-2 py-0.5 rounded-pill bg-surface-muted text-muted"
        >
          {REGION_LABEL[r]}
        </span>
      ))}
    </div>
  );
}

function ExerciseList({ logs }: { logs: LoggedExercise[] | undefined }) {
  if (logs === undefined) {
    return <div className="text-sm text-muted italic">Loading exercises...</div>;
  }
  if (logs.length === 0) {
    return (
      <div className="text-sm text-muted italic">
        No exercises logged in this session.
      </div>
    );
  }

  const sorted = [...logs].sort((a, b) => a.loggedAt - b.loggedAt);

  return (
    <ol className="space-y-1.5">
      {sorted.map((log, idx) => {
        const exercise = getExercise(log.exerciseId);
        return (
          <li key={log.id} className="flex items-baseline gap-3 text-sm">
            <span className="font-mono text-xs text-faint tabular-nums w-5 flex-shrink-0">
              {idx + 1}.
            </span>
            <span className="flex-1">
              {exercise?.name ?? <em className="text-faint">Unknown exercise</em>}
            </span>
            {exercise && (
              <span className="text-xs text-faint capitalize flex-shrink-0">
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

/** "Today" / "Yesterday" / weekday / "Mon, May 5" — keeps history skimmable. */
function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/** "1h 12m" / "45m". Hidden if the session never properly ended. */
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
