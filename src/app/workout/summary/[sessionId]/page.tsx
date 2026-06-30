'use client';

import { use } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import {
  getSessionById,
  getSessionLogs,
} from '@/repositories/workout';
import { getExercise } from '@/data/exercises';
import { MUSCLE_LABEL, REGION_LABEL } from '@/data/muscles';
import { regionCoverage, globalCoverage } from '@/lib/coverage';
import { CoverageView } from '@/components/CoverageView';
import type {
  Muscle,
  MuscleRegion,
  WorkoutSession,
  LoggedExercise,
} from '@/types';
import type { BodyMapMuscleData } from '@/components/BodyMap';
import type { MuscleRankingItem } from '@/components/MuscleRankingList';

/**
 * WORKOUT SUMMARY PAGE
 * ====================
 *
 * Lands here automatically after End Session. Gives the user a sense
 * of completion + a visual record of what they did:
 *
 *   - Header: date, duration, target regions
 *   - Body map snapshot: frozen state of coverage at end-of-session
 *   - Top muscles trained (sorted by coverage score)
 *   - Exercise list in order performed
 *   - "Done" button → dashboard
 *
 * The page works for any past session, not just the most recent.
 * Navigation: clicking a row in /history can route here for replay.
 * (Not wired yet but free since this route accepts any id.)
 */

// Next.js 15 passes params as a Promise — use React's `use()` to unwrap.
type SummaryProps = { params: Promise<{ sessionId: string }> };

export default function WorkoutSummaryPage({ params }: SummaryProps) {
  const { sessionId } = use(params);

  const data = useLiveQuery(async () => {
    const session = await getSessionById(sessionId);
    if (!session) return { session: null };
    const logs = await getSessionLogs(sessionId);
    return { session, logs };
  }, [sessionId]);

  if (data === undefined) {
    return <div className="text-muted">Loading...</div>;
  }

  if (!data.session) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">Session not found</h1>
        <p className="text-muted">
          This workout doesn&apos;t exist or has been deleted.
        </p>
        <Link
          href="/"
          className="inline-block px-4 py-2 bg-accent text-accent-foreground rounded-md text-sm"
        >
          Back to dashboard
        </Link>
      </div>
    );
  }

  const { session, logs } = data;
  return <SummaryContent session={session} logs={logs!} />;
}

function SummaryContent({
  session,
  logs,
}: {
  session: WorkoutSession;
  logs: LoggedExercise[];
}) {
  // Sort exercises in the order they were performed
  const orderedLogs = [...logs].sort((a, b) => a.loggedAt - b.loggedAt);

  // Build the body map snapshot — same data flow as the live workout
  // page, just with the final logs frozen in place.
  const coverage =
    session.targetRegions.length > 0
      ? regionCoverage(session.targetRegions, logs)
      : [];

  const bodyMapData: BodyMapMuscleData[] =
    session.targetRegions.length > 0
      ? (() => {
          const targetSet = new Set(session.targetRegions);
          const allCov = globalCoverage(logs);
          return allCov.map((c) => ({
            muscle: c.muscle,
            region: c.region,
            bestActivation: c.bestActivation,
            coverageScore: c.coverageScore,
            threshold: c.threshold,
            isWellCovered: c.isWellCovered,
            isInTarget: targetSet.has(c.region),
          }));
        })()
      : [];

  const rankingItems: MuscleRankingItem[] = coverage;

  // Incidental items (non-target muscles that got stimulus)
  const incidentalItems: MuscleRankingItem[] = bodyMapData
    .filter((d) => !d.isInTarget && d.coverageScore > 0)
    .map((d) => ({
      muscle: d.muscle,
      region: d.region!,
      bestActivation: d.bestActivation,
      coverageScore: d.coverageScore,
      threshold: d.threshold,
      isWellCovered: d.isWellCovered,
    }));

  // Top 3 muscles by coverage (within target). Surfaces "you crushed
  // X today" as the headline reflection.
  const topCovered = [...coverage]
    .filter((c) => c.coverageScore > 0)
    .sort((a, b) => b.coverageScore - a.coverageScore)
    .slice(0, 3);

  const totalCovered = coverage.filter((c) => c.isWellCovered).length;

  return (
    <div className="space-y-6">
      {/* Hero — celebration framing */}
      <header className="rounded-xl border border-accent/30 bg-accent/10 p-5">
        <div className="text-xs uppercase tracking-wide text-accent dark:text-accent font-semibold mb-1">
          Session complete ✓
        </div>
        <h1 className="text-2xl font-semibold">
          {formatDate(session.date)}
        </h1>
        <div className="flex items-center gap-3 flex-wrap mt-2 text-sm text-content">
          <span>{formatDuration(session)}</span>
          <span className="text-faint">·</span>
          <span>
            {logs.length} {logs.length === 1 ? 'exercise' : 'exercises'}
          </span>
          {session.targetRegions.length > 0 && (
            <>
              <span className="text-faint">·</span>
              <span>{session.targetRegions.map((r) => REGION_LABEL[r]).join(', ')}</span>
            </>
          )}
        </div>
      </header>

      {/* Top muscles trained */}
      {topCovered.length > 0 && (
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="text-xs uppercase tracking-wide text-muted font-semibold mb-3">
            What you trained most
          </h2>
          <div className="space-y-2">
            {topCovered.map((c) => (
              <TopMuscleRow key={c.muscle} muscle={c.muscle} score={c.coverageScore} threshold={c.threshold} />
            ))}
          </div>
          <div className="text-xs text-faint mt-3">
            {totalCovered} of {coverage.length} target muscles fully covered
          </div>
        </section>
      )}

      {/* Body map snapshot */}
      {session.targetRegions.length > 0 && (
        <section>
          <h2 className="text-xs uppercase tracking-wide text-muted font-semibold mb-3">
            Coverage snapshot
          </h2>
          <CoverageView
            rankingItems={rankingItems}
            bodyData={bodyMapData}
            incidentalItems={incidentalItems}
            rankingMode="grouped"
          />
        </section>
      )}

      {/* Exercise list */}
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="text-xs uppercase tracking-wide text-muted font-semibold mb-3">
          Exercises performed ({orderedLogs.length})
        </h2>
        {orderedLogs.length === 0 ? (
          <div className="text-sm text-muted italic">
            No exercises logged.
          </div>
        ) : (
          <ol className="space-y-1.5">
            {orderedLogs.map((log, idx) => {
              const exercise = getExercise(log.exerciseId);
              return (
                <li
                  key={log.id}
                  className="flex items-baseline gap-3 text-sm"
                >
                  <span className="text-xs text-faint tabular-nums w-5 flex-shrink-0">
                    {idx + 1}.
                  </span>
                  <span className="flex-1">
                    {exercise?.name ?? (
                      <em className="text-faint">Unknown exercise</em>
                    )}
                  </span>
                  {exercise && (
                    <span className="text-xs text-faint tabular-nums flex-shrink-0">
                      {log.sets ?? 3}
                      {log.reps ? ` × ${log.reps}` : ' sets'}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Actions */}
      <div className="flex items-center justify-between flex-wrap gap-3 pt-2">
        <Link
          href="/"
          className="text-sm text-muted hover:text-content"
        >
          ← Back to Train
        </Link>
        <Link
          href="/"
          className="px-5 py-2 bg-accent text-accent-foreground text-sm rounded-md font-medium"
        >
          Done
        </Link>
      </div>
    </div>
  );
}

// ============================================================
// TOP MUSCLE ROW
// ============================================================

function TopMuscleRow({
  muscle,
  score,
  threshold,
}: {
  muscle: Muscle;
  score: number;
  threshold: number;
}) {
  const pct = Math.min(100, (score / threshold) * 100);
  const covered = score >= threshold;
  const barColor = covered
    ? '#d1f43c'
    : pct >= 50
    ? '#bfe83a'
    : pct >= 25
    ? '#8ba83a'
    : '#5c6b32';

  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-32 sm:w-40 truncate font-medium">
        {MUSCLE_LABEL[muscle]}
      </span>
      <div className="flex-1 h-2.5 bg-surface-muted rounded-full overflow-hidden">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${pct}%`, background: barColor }}
        />
      </div>
      <span className="text-sm tabular-nums font-semibold">
        {score.toFixed(1)}
        <span className="text-xs text-faint font-normal">
          /{threshold.toFixed(1)}
        </span>
      </span>
    </div>
  );
}

// ============================================================
// HELPERS
// ============================================================

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

function formatDuration(session: WorkoutSession): string {
  if (!session.endedAt) return 'In progress';
  const ms = session.endedAt - session.startedAt;
  const totalMinutes = Math.round(ms / 60000);
  if (totalMinutes < 1) return '<1m';
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
