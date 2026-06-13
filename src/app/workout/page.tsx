'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ensureActiveSplit, getTodayTargets } from '@/repositories/split';
import {
  getTodaySession,
  getSessionLogs,
  getWeekLogs,
  startSession,
  logExercise,
  unlogExercise,
  clearSessionLogs,
  endSession,
  updateSessionTargets,
} from '@/repositories/workout';
import { regionCoverage, globalCoverage } from '@/lib/coverage';
import { recommend, recommendForMuscle } from '@/lib/recommender';
import { suggestedSchemeFor } from '@/lib/schemes';
import { FULL_GYM_EQUIPMENT } from '@/lib/equipment';
import { EXERCISES, getExercise } from '@/data/exercises';
import { REGION_LABEL, MUSCLE_LABEL } from '@/data/muscles';
import { CoverageView } from '@/components/CoverageView';
import type { Muscle, MuscleRegion, ExerciseRecommendation } from '@/types';
import type { MuscleRankingItem } from '@/components/MuscleRankingList';

/**
 * WORKOUT PAGE — three states
 *
 *   PRE-SESSION:  no session today, or last session ended
 *                 → show region picker (pre-filled from split)
 *                 → "Start session" button
 *
 *   IN-PROGRESS:  active session today
 *                 → body map (live coverage)
 *                 → recommendations panel (taps log exercise)
 *                 → logged exercises list (with un-log)
 *                 → "Search exercises" override
 *                 → "End session" button
 *
 *   ENDED:        session marked endedAt today
 *                 → read-only summary
 *                 → "Start new session" button
 *
 * Design decision: the recommendation panel IS the primary log
 * mechanism. Tap a recommendation card to log it. The panel updates
 * live as you log. This makes the recommender the centerpiece
 * interaction — exactly what the product thesis demands. Search is
 * the fallback for overrides.
 */

const ALL_REGIONS: MuscleRegion[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'legs',
  'core',
];

export default function WorkoutPage() {
  // Seed default split if needed (idempotent, safe outside liveQuery).
  useEffect(() => {
    ensureActiveSplit().catch(console.error);
  }, []);

  // Pull all the data we need in one liveQuery so updates are atomic.
  const data = useLiveQuery(async () => {
    const session = await getTodaySession();
    const todayTargets = await getTodayTargets();
    const logs = session ? await getSessionLogs(session.id) : [];
    const weekLogs = await getWeekLogs();
    return { session, todayTargets, logs, weekLogs };
  });

  if (data === undefined) {
    return <div className="text-slate-500">Loading...</div>;
  }

  const { session, todayTargets, logs, weekLogs } = data;

  // Branch by session state
  if (!session || session.endedAt) {
    return (
      <PreSessionView
        plannedTargets={todayTargets}
        previousEndedSession={session?.endedAt ? session : null}
        previousLogs={session?.endedAt ? logs : []}
      />
    );
  }

  return (
    <ActiveSessionView
      session={session}
      logs={logs}
      weekLogs={weekLogs}
    />
  );
}

// ============================================================
// PRE-SESSION VIEW
// ============================================================
function PreSessionView({
  plannedTargets,
  previousEndedSession,
  previousLogs,
}: {
  plannedTargets: MuscleRegion[];
  previousEndedSession: import('@/types').WorkoutSession | null;
  previousLogs: import('@/types').LoggedExercise[];
}) {
  // Initialize selected regions from the user's split. They can override.
  const [selected, setSelected] = useState<Set<MuscleRegion>>(
    new Set(plannedTargets)
  );

  // If the planned targets change after mount (e.g., user edits split in
  // another tab), reflect that in the UI — but only if user hasn't started
  // making their own selection yet. Heuristic: same set means "still default."
  useEffect(() => {
    if (plannedTargets.length > 0 && selected.size === 0) {
      setSelected(new Set(plannedTargets));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plannedTargets.join(',')]);

  const toggle = (region: MuscleRegion) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(region)) next.delete(region);
      else next.add(region);
      return next;
    });
  };

  const onStart = async () => {
    if (selected.size === 0) return;
    await startSession(Array.from(selected));
    // useLiveQuery picks up the new session on next tick; no manual nav needed
  };

  const isRestDay = plannedTargets.length === 0;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Start a workout</h1>
        {isRestDay ? (
          <p className="text-slate-500 text-sm">
            Today's a rest day in your split. You can still train if you want — pick the muscle groups you'll hit.
          </p>
        ) : (
          <p className="text-slate-500 text-sm">
            Your split has{' '}
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {plannedTargets.map((r) => REGION_LABEL[r]).join(', ')}
            </span>{' '}
            planned for today. Adjust if you want.
          </p>
        )}
      </header>

      {previousEndedSession && previousLogs.length > 0 && (
        <div className="rounded-md bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3 text-sm">
          <span className="text-slate-500 dark:text-slate-400">
            Previous session today:
          </span>{' '}
          <span className="text-slate-700 dark:text-slate-200">
            {previousLogs.length} {previousLogs.length === 1 ? 'exercise' : 'exercises'} logged ·
            {' '}
            {previousEndedSession.targetRegions.map((r) => REGION_LABEL[r]).join(', ')}
          </span>
        </div>
      )}

      <section>
        <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-3">
          Target muscle groups
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {ALL_REGIONS.map((region) => {
            const isOn = selected.has(region);
            return (
              <button
                key={region}
                onClick={() => toggle(region)}
                className={
                  'px-4 py-3 rounded-md border text-sm font-medium transition-colors ' +
                  (isOn
                    ? 'border-blue-500 bg-blue-500 text-white'
                    : 'border-slate-300 dark:border-slate-600 hover:border-slate-400 text-slate-700 dark:text-slate-300')
                }
              >
                {REGION_LABEL[region]}
              </button>
            );
          })}
        </div>
      </section>

      <button
        onClick={onStart}
        disabled={selected.size === 0}
        className="w-full px-5 py-3 bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-md font-medium transition-colors"
      >
        Start session →
      </button>
    </div>
  );
}

// ============================================================
// ACTIVE SESSION VIEW
// ============================================================
function ActiveSessionView({
  session,
  logs,
  weekLogs,
}: {
  session: import('@/types').WorkoutSession;
  logs: import('@/types').LoggedExercise[];
  weekLogs: import('@/types').LoggedExercise[];
}) {
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [editingTargets, setEditingTargets] = useState(false);
  // When non-null, recommendations are filtered to "exercises that
  // primarily hit this muscle." Click a muscle row in the ranking
  // list to focus; click again or use "show all" to clear.
  const [focusedMuscle, setFocusedMuscle] = useState<Muscle | null>(null);

  // Compute session coverage (drives the body map AND recommender input).
  // `coverage` = target-region muscles only (drives the muscle ranking
  // list and recommender input).
  const coverage = useMemo(
    () => (session.targetRegions.length > 0 ? regionCoverage(session.targetRegions, logs) : []),
    [session.targetRegions, logs]
  );

  // `bodyMapData` includes target muscles AT FULL OPACITY plus
  // incidental muscles (touched by logged exercises but outside target
  // regions) AT MUTED OPACITY. Lets the body map honestly show
  // every muscle getting stimulus, while keeping target coverage
  // visually distinct.
  const bodyMapData = useMemo(() => {
    if (session.targetRegions.length === 0) return [];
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
  }, [session.targetRegions, logs]);

  // Recommendations: either session-wide (default) or muscle-focused.
  // Both use the same scoring pipeline, just with different filters.
  const recommendations = useMemo<ExerciseRecommendation[]>(() => {
    if (session.targetRegions.length === 0) return [];
    const opts = {
      targetRegions: session.targetRegions,
      logged: logs,
      available: FULL_GYM_EQUIPMENT,
      weekLogged: weekLogs,
      limit: 5,
    };
    return focusedMuscle
      ? recommendForMuscle(focusedMuscle, opts)
      : recommend(opts);
  }, [session.targetRegions, logs, weekLogs, focusedMuscle]);

  // Convert coverage into MuscleRankingList format (already does the work)
  const rankingItems: MuscleRankingItem[] = coverage;

  // Incidental items: muscles that got SOME stimulus from logged
  // exercises but live outside the user's target regions. Filter
  // bodyMapData (which already has both target and non-target) to
  // just the non-target ones with non-zero coverage. This is what
  // the "Incidentally hit" collapsed section in the ranking list
  // displays.
  const incidentalItems: MuscleRankingItem[] = useMemo(() => {
    return bodyMapData
      .filter((d) => !d.isInTarget && d.coverageScore > 0)
      .map((d) => ({
        muscle: d.muscle,
        region: d.region!,
        bestActivation: d.bestActivation,
        coverageScore: d.coverageScore,
        threshold: d.threshold,
        isWellCovered: d.isWellCovered,
      }));
  }, [bodyMapData]);

  // Toggle focus on click — if clicking the already-focused muscle,
  // clear the filter (so the user can easily get back to default).
  const onMuscleListClick = (muscle: Muscle) => {
    setFocusedMuscle((prev) => (prev === muscle ? null : muscle));
  };

  const onLog = async (exerciseId: string) => {
    await logExercise(session.id, exerciseId);
    // Clear focus on log so the user returns to the full session view
    // for their next pick. Keeps the workflow flowing.
    setFocusedMuscle(null);
  };

  const onUnlog = async (logId: string) => {
    if (!confirm('Remove this exercise from the session?')) return;
    await unlogExercise(logId);
  };

  // Bulk clear — explicit confirmation with count, since this can
  // erase a lot of work in one tap.
  const onClearAll = async () => {
    const count = logs.length;
    if (count === 0) return;
    const msg =
      count === 1
        ? 'Remove the logged exercise from this session?'
        : `Remove all ${count} logged exercises from this session?`;
    if (!confirm(msg)) return;
    await clearSessionLogs(session.id);
    // Also clear focused-muscle filter — they're starting fresh
    setFocusedMuscle(null);
  };

  const onEnd = async () => {
    if (logs.length === 0) {
      // No exercises logged — skip confirmation, just delete the
      // empty session and go back to dashboard. We don't want
      // empty sessions polluting history.
      if (!confirm('No exercises logged. Discard this session?')) return;
      // Use deleteSession to clean up rather than ending
      const { deleteSession } = await import('@/repositories/workout');
      await deleteSession(session.id);
      router.push('/');
      return;
    }
    if (!confirm('End this workout session?')) return;
    await endSession(session.id);
    // Navigate to the summary page so the user gets closure and a
    // visual record of what they just did. Without this, the workout
    // page snaps back to the setup screen and the session feels
    // unceremonious.
    router.push(`/workout/summary/${session.id}`);
  };

  const allCovered = coverage.length > 0 && coverage.every((c) => c.isWellCovered);

  return (
    <div className="space-y-6">
      <header className="flex items-baseline justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Workout in progress</h1>
          <div className="flex items-baseline gap-3 flex-wrap">
            <button
              onClick={() => setEditingTargets((v) => !v)}
              className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            >
              Training:{' '}
              <span className="text-slate-800 dark:text-slate-200 font-medium">
                {session.targetRegions.map((r) => REGION_LABEL[r]).join(', ')}
              </span>
              {' '}<span className="text-blue-500 underline">change for today</span>
            </button>
            <Link
              href="/split"
              className="text-sm text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
            >
              Edit weekly split →
            </Link>
          </div>
        </div>
        <button
          onClick={onEnd}
          className="px-4 py-2 text-sm border border-slate-300 dark:border-slate-600 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          End session
        </button>
      </header>

      {editingTargets && (
        <EditTargetsInline
          session={session}
          onClose={() => setEditingTargets(false)}
        />
      )}

      {/* Coverage view: body map + ranked muscle list */}
      {session.targetRegions.length > 0 && (
        <CoverageView
          rankingItems={rankingItems}
          bodyData={bodyMapData}
          incidentalItems={incidentalItems}
          rankingMode="grouped"
          onMuscleListClick={onMuscleListClick}
          focusedMuscle={focusedMuscle}
        />
      )}

      {/* Recommendations panel */}
      <section>
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
            {focusedMuscle ? `Best for ${MUSCLE_LABEL[focusedMuscle]}` : 'What to do next'}
          </h2>
          {!searchOpen && (
            <button
              onClick={() => setSearchOpen(true)}
              className="text-sm text-blue-500 hover:text-blue-600"
            >
              Search exercises →
            </button>
          )}
        </div>

        {focusedMuscle && (
          <div className="rounded-md bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 px-3 py-2 mb-3 text-sm flex items-center justify-between">
            <span className="text-blue-700 dark:text-blue-300">
              Showing exercises that target {MUSCLE_LABEL[focusedMuscle]}
            </span>
            <button
              onClick={() => setFocusedMuscle(null)}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
            >
              Show all
            </button>
          </div>
        )}

        {searchOpen ? (
          <ExerciseSearch
            onLog={async (id) => {
              await onLog(id);
              setSearchOpen(false);
            }}
            onClose={() => setSearchOpen(false)}
            excludeIds={new Set(logs.map((l) => l.exerciseId))}
          />
        ) : allCovered ? (
          <div className="rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-4 text-sm">
            <div className="font-medium text-emerald-700 dark:text-emerald-300 mb-1">
              Session complete ✓
            </div>
            <div className="text-emerald-600 dark:text-emerald-400">
              Every target muscle is covered. Tap End session, or keep going if you have more in you.
            </div>
          </div>
        ) : recommendations.length === 0 ? (
          <div className="text-sm text-slate-500 italic">
            No recommendations available. Try Search exercises.
          </div>
        ) : (
          <div className="space-y-2">
            {recommendations.map((rec) => (
              <RecommendationCard key={rec.exercise.id} rec={rec} onLog={onLog} />
            ))}
          </div>
        )}
      </section>

      {/* Logged exercises list */}
      {logs.length > 0 && (
        <section>
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              Logged this session ({logs.length})
            </h2>
            {logs.length >= 2 && (
              <button
                onClick={onClearAll}
                className="text-xs text-slate-400 hover:text-rose-500 transition-colors"
              >
                Clear all
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {logs.map((log) => {
              const ex = getExercise(log.exerciseId);
              // If the referenced exercise no longer exists in the
              // database (theoretical future-proof case — we don't
              // currently remove exercises), still show the row so
              // the user can remove the orphaned log.
              const name = ex?.name ?? log.exerciseId;
              const ariaLabel = ex ? `Remove ${ex.name}` : 'Remove unknown exercise';
              return (
                <div
                  key={log.id}
                  className="flex items-center justify-between rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                >
                  <span className={ex ? '' : 'italic text-slate-400'}>
                    {ex ? name : `Unknown: ${name}`}
                  </span>
                  <button
                    onClick={() => onUnlog(log.id)}
                    className="text-xs text-slate-400 hover:text-rose-500"
                    aria-label={ariaLabel}
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

// ============================================================
// SUBCOMPONENTS
// ============================================================

function RecommendationCard({
  rec,
  onLog,
}: {
  rec: ExerciseRecommendation;
  onLog: (exerciseId: string) => void;
}) {
  const tierColor = {
    strong: 'bg-pink-500',
    good: 'bg-violet-500',
    decent: 'bg-blue-500',
  }[rec.matchTier];

  const scheme = suggestedSchemeFor(rec.exercise);

  return (
    <div className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-medium">{rec.exercise.name}</h3>
            <span className={`text-xs text-white px-2 py-0.5 rounded-full ${tierColor}`}>
              {rec.matchScore}
            </span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {rec.exercise.type} · {rec.exercise.pattern.replace(/_/g, ' ')}
          </div>
          {/* Suggested scheme: shown as a small pill with tooltip
              explaining the effort hint. Labeled "Suggested" so a
              serious lifter knows it's not gospel. */}
          <div
            className="inline-flex items-center gap-1.5 mt-1.5 text-xs cursor-help"
            title={scheme.effort}
          >
            <span className="text-slate-400 dark:text-slate-500 uppercase tracking-wide font-semibold text-[10px]">
              Suggested
            </span>
            <span className="text-slate-700 dark:text-slate-300 font-medium tabular-nums">
              {scheme.display}
            </span>
            <span className="text-slate-400 text-[10px]">ⓘ</span>
          </div>
        </div>
        <button
          onClick={() => onLog(rec.exercise.id)}
          className="px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white text-sm rounded-md whitespace-nowrap"
        >
          Log it
        </button>
      </div>
      {rec.reasons.length > 0 && (
        <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5 mt-2">
          {rec.reasons.map((r, i) => (
            <li key={i}>· {r}</li>
          ))}
        </ul>
      )}
      {rec.fillsMuscles.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {rec.fillsMuscles.map((m) => (
            <span
              key={m}
              className="text-xs bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full"
            >
              {MUSCLE_LABEL[m]}
            </span>
          ))}
        </div>
      )}
      {rec.variantIds.length > 0 && (
        <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">
          Or try:{' '}
          {rec.variantIds
            .slice(0, 3)
            .map((id) => getExercise(id)?.name ?? id)
            .join(' · ')}
        </div>
      )}
      {/* External how-to link. Opens a YouTube search for the exercise
          name in a new tab. We deliberately don't host or curate
          videos — they go stale, copyright is messy, and the user
          gets fresher content via YouTube anyway. */}
      <a
        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
          rec.exercise.name + ' proper form'
        )}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-xs text-blue-500 hover:text-blue-600 mt-2"
      >
        Learn how →
      </a>
    </div>
  );
}

function ExerciseSearch({
  onLog,
  onClose,
  excludeIds,
}: {
  onLog: (id: string) => void;
  onClose: () => void;
  excludeIds: Set<string>;
}) {
  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = EXERCISES.filter((e) => !excludeIds.has(e.id));
    if (!q) return pool.slice(0, 12);
    return pool
      .filter((e) => e.name.toLowerCase().includes(q))
      .slice(0, 20);
  }, [query, excludeIds]);

  return (
    <div className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
      <div className="flex items-center gap-2 mb-3">
        <input
          type="text"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name..."
          className="flex-1 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={onClose}
          className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 px-2"
        >
          Cancel
        </button>
      </div>
      {matches.length === 0 ? (
        <div className="text-sm text-slate-500 italic py-2">No matches.</div>
      ) : (
        <div className="space-y-1 max-h-80 overflow-y-auto">
          {matches.map((ex) => (
            <button
              key={ex.id}
              onClick={() => onLog(ex.id)}
              className="w-full flex items-center justify-between px-2 py-1.5 rounded text-sm text-left hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span>{ex.name}</span>
              <span className="text-xs text-slate-400">
                {ex.type} · {ex.pattern.replace(/_/g, ' ')}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function EditTargetsInline({
  session,
  onClose,
}: {
  session: import('@/types').WorkoutSession;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<Set<MuscleRegion>>(
    new Set(session.targetRegions)
  );

  const toggle = (region: MuscleRegion) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(region)) next.delete(region);
      else next.add(region);
      return next;
    });
  };

  const onSave = async () => {
    await updateSessionTargets(session.id, Array.from(selected));
    onClose();
  };

  return (
    <div className="rounded-md bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
      <div className="text-sm font-medium">Edit target muscle groups</div>
      <div className="flex flex-wrap gap-2">
        {ALL_REGIONS.map((region) => {
          const isOn = selected.has(region);
          return (
            <button
              key={region}
              onClick={() => toggle(region)}
              className={
                'px-3 py-1.5 rounded-md border text-sm transition-colors ' +
                (isOn
                  ? 'border-blue-500 bg-blue-500 text-white'
                  : 'border-slate-300 dark:border-slate-600 hover:border-slate-400')
              }
            >
              {REGION_LABEL[region]}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <button
          onClick={onSave}
          disabled={selected.size === 0}
          className="px-4 py-1.5 bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-sm rounded-md"
        >
          Save
        </button>
        <button
          onClick={onClose}
          className="px-4 py-1.5 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
