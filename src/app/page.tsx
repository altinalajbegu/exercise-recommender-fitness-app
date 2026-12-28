'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { getProfile } from '@/repositories/profile';
import { ensureActiveSplit, getTodayTargets, readActiveSplit } from '@/repositories/split';
import {
  getTodaySession,
  getSessionLogs,
  getDayLogs,
  getWeekLogs,
  getTrainedDates,
  startSession,
  logExercise,
  unlogExercise,
  updateLoggedExercise,
  getLastEntryForExercise,
  clearSessionLogs,
  endSession,
  setSkipped,
  swapExercise,
  updateSessionTargets,
  todayDate,
} from '@/repositories/workout';
import { computeStreak, localDateStr } from '@/lib/streak';
import { previewSession, recommend, recommendForMuscle } from '@/lib/recommender';
import { sessionCoverage } from '@/lib/coverage';
import { planSettings } from '@/lib/sessionPlan';
import { setsOf } from '@/lib/volume';
import { GROUP_OF, mainLiftOf, MUSCLE_GROUPS } from '@/lib/goals';
import { suggestedSchemeFor, defaultSetsFor, defaultRepsFor, repsToLog } from '@/lib/schemes';
import { EXERCISES, getExercise } from '@/data/exercises';
import { REGION_LABEL, MUSCLE_LABEL } from '@/data/muscles';
import { CoverageView } from '@/components/CoverageView';
import { RecentSessions } from '@/components/RecentSessions';
import { TrainDial, type DialDay } from '@/components/TrainDial';
import { WeeklySetsChart } from '@/components/WeeklySetsChart';
import { VolumeTrend } from '@/components/VolumeTrend';
import type {
  Muscle,
  MuscleRegion,
  ExerciseRecommendation,
  WeeklySplit,
  WorkoutSession,
  LoggedExercise,
  DayOfWeek,
  TrainingGoal,
  UserProfile,
} from '@/types';

/**
 * TRAIN — the home tab and the app's centerpiece.
 *
 * One surface, three states driven by today's session:
 *   PRE-SESSION  → today's plan + region picker + "Start session",
 *                  then RECENT HISTORY folded in below the fold.
 *   IN-PROGRESS  → live coverage + recommender (tap to log) + end.
 *   ENDED        → falls back to PRE-SESSION ("Start new session").
 *
 * The recommendation panel IS the primary logging mechanism — tapping a
 * recommendation logs it, the panel updates live. That makes the
 * recommender the central interaction, exactly the product thesis.
 *
 * This page absorbed the former /workout and /history routes (both now
 * redirect here) so training and its record live in one place.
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

export default function TrainHome() {
  // Seed default split if needed (idempotent, safe outside liveQuery).
  useEffect(() => {
    ensureActiveSplit().catch(console.error);
  }, []);

  const data = useLiveQuery(async () => {
    const profile = await getProfile();
    const session = await getTodaySession();
    const todayTargets = await getTodayTargets();
    const logs = session ? await getSessionLogs(session.id) : [];
    const dayLogs = await getDayLogs(session?.date);
    const weekLogs = await getWeekLogs();
    const split = await readActiveSplit();
    const trainedDates = await getTrainedDates();
    return { profile, session, todayTargets, logs, dayLogs, weekLogs, split, trainedDates };
  });

  if (data === undefined) {
    return <div className="text-muted">Loading...</div>;
  }

  if (!data.profile) {
    return <WelcomeGate />;
  }

  const { profile, session, todayTargets, logs, dayLogs, weekLogs, split, trainedDates } = data;

  if (!session || session.endedAt) {
    return (
      <PreSessionView
        plannedTargets={todayTargets}
        previousEndedSession={session?.endedAt ? session : null}
        previousLogs={session?.endedAt ? logs : []}
        profile={profile}
        split={split}
        trainedDates={trainedDates}
        dayLogs={dayLogs}
        weekLogs={weekLogs}
      />
    );
  }

  return (
    <ActiveSessionView
      session={session}
      logs={logs}
      dayLogs={dayLogs}
      weekLogs={weekLogs}
      profile={profile}
      split={split}
    />
  );
}

// ============================================================
// WELCOME GATE — no profile yet
// ============================================================
function WelcomeGate() {
  return (
    <div className="space-y-4 pt-8">
      <h1 className="font-display text-5xl font-black tracking-tight">
        Stimulus<span className="text-accent">.</span>
      </h1>
      <p className="text-muted">
        Know what to do next, every set. Tell us where you train and
        we'll recommend exercises that fill your gaps.
      </p>
      <Link
        href="/onboarding"
        className="inline-block px-5 py-3 bg-accent text-accent-foreground rounded-pill text-sm font-semibold active:scale-[0.97] transition-transform"
      >
        Get started →
      </Link>
    </div>
  );
}

// ============================================================
// PRE-SESSION VIEW
// ============================================================
const REGION_CODE: Record<MuscleRegion, string> = {
  chest: 'CH',
  back: 'BA',
  shoulders: 'SH',
  biceps: 'BI',
  triceps: 'TR',
  forearms: 'FO',
  legs: 'LE',
  core: 'CO',
};
const WEEK_DOW_ORDER: DayOfWeek[] = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun
const DOW_LETTER: Record<DayOfWeek, string> = {
  0: 'S', 1: 'M', 2: 'T', 3: 'W', 4: 'T', 5: 'F', 6: 'S',
};

function PreSessionView({
  plannedTargets,
  previousEndedSession,
  previousLogs,
  profile,
  split,
  trainedDates,
  dayLogs,
  weekLogs,
}: {
  plannedTargets: MuscleRegion[];
  previousEndedSession: WorkoutSession | null;
  previousLogs: LoggedExercise[];
  profile: UserProfile;
  split: WeeklySplit | null;
  trainedDates: Set<string>;
  dayLogs: LoggedExercise[];
  weekLogs: LoggedExercise[];
}) {
  const [selected, setSelected] = useState<Set<MuscleRegion>>(
    new Set(plannedTargets)
  );
  const [pickerOpen, setPickerOpen] = useState(false);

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
  };

  // ---- Dial + week data ----
  const today = new Date(todayDate() + 'T00:00:00');
  const todayDow = today.getDay() as DayOfWeek;
  const todayLabel = split?.days.find((d) => d.day === todayDow)?.label;

  const week = useMemo<DialDay[]>(() => {
    const mondayOffset = todayDow === 0 ? -6 : 1 - todayDow;
    return WEEK_DOW_ORDER.map((dow, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() + mondayOffset + i);
      const dateStr = localDateStr(d);
      const planned = split?.days.find((sd) => sd.day === dow)?.targetRegions ?? [];
      let state: DialDay['state'];
      if (trainedDates.has(dateStr)) state = 'trained';
      else if (dateStr === todayDate()) state = 'today';
      else if (planned.length === 0) state = 'rest';
      else state = 'planned';
      return { letter: DOW_LETTER[dow], state };
    });
  }, [trainedDates, split, todayDow]); // eslint-disable-line react-hooks/exhaustive-deps

  const streak = useMemo(() => computeStreak(trainedDates, today), [trainedDates]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedArr = Array.from(selected);
  const focus = useMemo(() => {
    if (selected.size === 0) return 'Rest';
    if (todayLabel && setsEqual(selected, new Set(plannedTargets))) return todayLabel;
    if (selected.size === 1) return REGION_LABEL[selectedArr[0]];
    return todayLabel ?? 'Custom';
  }, [selected, todayLabel, plannedTargets]); // eslint-disable-line react-hooks/exhaustive-deps

  const chips = selectedArr.map((r) => REGION_CODE[r]);
  // What the app would really suggest from here, start to finish.
  const plannedSets = useMemo(
    () =>
      previewSession({
        ...planSettings(profile, split),
        targetRegions: Array.from(selected),
        logged: dayLogs,
        weekLogged: weekLogs,
      }).reduce((sum, log) => sum + setsOf(log), 0),
    [selected, dayLogs, weekLogs, profile, split]
  );
  const estMin = Math.round(plannedSets * 3.5);

  const todayStr = todayDate();
  const headerDate = today
    .toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
    .toUpperCase();

  return (
    <div className="space-y-7">
      <header className="flex items-baseline justify-between">
        <div className="font-mono text-[11px] uppercase tracking-label text-faint">
          {headerDate}
        </div>
        <motion.button
          onClick={() => setPickerOpen((o) => !o)}
          whileTap={{ scale: 0.95 }}
          className="font-mono text-[11px] uppercase tracking-label text-accent"
        >
          {pickerOpen ? 'Done ✓' : 'Swap →'}
        </motion.button>
      </header>

      <TrainDial focus={focus} chips={chips} days={week} />

      {/* Stats row */}
      <div className="flex items-stretch justify-between text-center">
        <Stat value={String(streak)} label="Day streak" />
        <Divider />
        <Stat value={`${estMin}`} suffix="m" label="Est. time" />
        <Divider />
        <Stat value={String(plannedSets)} label="Planned sets" />
      </div>

      {/* Swap picker */}
      <AnimatePresence initial={false}>
        {pickerOpen && (
          <motion.section
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
            className="overflow-hidden"
          >
            <h2 className="font-mono text-xs uppercase tracking-label text-faint mb-3">
              Today&apos;s muscle groups
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {ALL_REGIONS.map((region) => {
                const isOn = selected.has(region);
                return (
                  <motion.button
                    key={region}
                    onClick={() => toggle(region)}
                    whileTap={{ scale: 0.95 }}
                    className={
                      'px-4 py-3 rounded-xl border text-sm font-medium transition-colors ' +
                      (isOn
                        ? 'border-accent bg-accent text-accent-foreground'
                        : 'border-line bg-surface text-content hover:border-line-strong')
                    }
                  >
                    {REGION_LABEL[region]}
                  </motion.button>
                );
              })}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <motion.button
        onClick={onStart}
        disabled={selected.size === 0}
        whileTap={{ scale: 0.97 }}
        className="w-full px-5 py-4 bg-accent text-accent-foreground rounded-pill font-semibold text-base disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {selected.size === 0 ? 'Pick a muscle group' : 'Start session →'}
      </motion.button>

      {previousEndedSession && previousLogs.length > 0 && (
        <div className="rounded-xl bg-surface border border-line p-3 text-sm">
          <span className="text-muted">Earlier today:</span>{' '}
          <span className="text-content">
            {previousLogs.length}{' '}
            {previousLogs.length === 1 ? 'exercise' : 'exercises'} ·{' '}
            {previousEndedSession.targetRegions.map((r) => REGION_LABEL[r]).join(', ')}
          </span>
        </div>
      )}

      {/* Weekly sets — what to focus on this week */}
      <WeeklySetsChart weekLogs={weekLogs} goal={profile.goal} />

      {/* Volume over time — progress signal, collapsed by default */}
      <VolumeTrend goal={profile.goal} />

      {/* History folded under today's view — scroll to reach it. */}
      <RecentSessions />
    </div>
  );
}

function Stat({ value, label, suffix }: { value: string; label: string; suffix?: string }) {
  return (
    <div className="flex-1">
      <div className="text-2xl font-extrabold tabular-nums leading-none">
        {value}
        {suffix && <span className="text-sm text-muted font-semibold">{suffix}</span>}
      </div>
      <div className="font-mono text-[10px] uppercase tracking-label text-faint mt-1">
        {label}
      </div>
    </div>
  );
}

function Divider() {
  return <div className="w-px self-stretch bg-line mx-1" />;
}

function setsEqual<T>(a: Set<T>, b: Set<T>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

// ============================================================
// ACTIVE SESSION VIEW
// ============================================================
function ActiveSessionView({
  session,
  logs,
  dayLogs,
  weekLogs,
  profile,
  split,
}: {
  session: import('@/types').WorkoutSession;
  logs: import('@/types').LoggedExercise[];
  dayLogs: import('@/types').LoggedExercise[];
  weekLogs: import('@/types').LoggedExercise[];
  profile: import('@/types').UserProfile;
  split: WeeklySplit | null;
}) {
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [editingTargets, setEditingTargets] = useState(false);
  const [focusedMuscle, setFocusedMuscle] = useState<Muscle | null>(null);

  const options = useMemo(
    () => ({
      ...planSettings(profile, split),
      targetRegions: session.targetRegions,
      swaps: session.swaps,
      skipped: session.skipped,
      logged: dayLogs,
      weekLogged: weekLogs,
    }),
    [session, dayLogs, weekLogs, profile, split]
  );
  const { rankingItems, bodyData, incidentalItems, isComplete } = useMemo(
    () => sessionCoverage(options),
    [options]
  );
  const recommendations = useMemo<ExerciseRecommendation[]>(
    () =>
      focusedMuscle
        ? recommendForMuscle(focusedMuscle, options)
        : recommend({ ...options, limit: isComplete ? 3 : 5 }),
    [options, focusedMuscle, isComplete]
  );
  const focusLabel = focusedMuscle && MUSCLE_GROUPS[GROUP_OF[focusedMuscle]].label;
  const showComplete = isComplete && !focusedMuscle;

  const onMuscleListClick = (muscle: Muscle) => {
    setFocusedMuscle((prev) => (prev === muscle ? null : muscle));
  };

  const lastLogAt = useRef(0);
  const onLog = async (exerciseId: string, plannedSets?: number) => {
    // A logged card can still be tapped while it animates out, so a double
    // tap would count its sets twice.
    if (Date.now() - lastLogAt.current < 600) return;
    lastLogAt.current = Date.now();
    const ex = getExercise(exerciseId);
    const scheme = ex ? suggestedSchemeFor(ex, profile.goal) : null;
    // Pre-fill sets/reps so logging stays one tap. A recommendation logs
    // the sets its card shows; a search result uses last time's.
    const last = await getLastEntryForExercise(exerciseId);
    const sets = plannedSets ?? last?.sets ?? (scheme ? defaultSetsFor(scheme) : undefined);
    const reps = scheme ? repsToLog(scheme, last?.reps) : last?.reps;
    await logExercise(session.id, exerciseId, { sets, reps });
    setFocusedMuscle(null);
  };

  const onUnlog = async (logId: string) => {
    if (!confirm('Remove this exercise from the session?')) return;
    await unlogExercise(logId);
  };

  const onClearAll = async () => {
    const count = logs.length;
    if (count === 0) return;
    const msg =
      count === 1
        ? 'Remove the logged exercise from this session?'
        : `Remove all ${count} logged exercises from this session?`;
    if (!confirm(msg)) return;
    await clearSessionLogs(session.id);
    setFocusedMuscle(null);
  };

  const onEnd = async () => {
    if (logs.length === 0) {
      if (!confirm('No exercises logged. Discard this session?')) return;
      const { deleteSession } = await import('@/repositories/workout');
      await deleteSession(session.id);
      router.push('/');
      return;
    }
    if (!confirm('End this workout session?')) return;
    await endSession(session.id);
    router.push(`/workout/summary/${session.id}`);
  };

  return (
    <div className="space-y-6">
      <header className="flex items-baseline justify-between flex-wrap gap-2">
        <div>
          <div className="font-mono text-xs uppercase tracking-label text-accent">
            ● Live
          </div>
          <h1 className="font-display text-3xl font-black tracking-tight">In progress</h1>
          <div className="flex items-baseline gap-3 flex-wrap mt-1">
            <button
              onClick={() => setEditingTargets((v) => !v)}
              className="text-sm text-muted hover:text-content"
            >
              Training:{' '}
              <span className="text-content font-medium">
                {session.targetRegions.map((r) => REGION_LABEL[r]).join(', ')}
              </span>{' '}
              <span className="text-accent underline">change for today</span>
            </button>
            <Link
              href="/profile"
              className="text-sm text-faint hover:text-muted"
            >
              Edit split →
            </Link>
          </div>
        </div>
        <motion.button
          onClick={onEnd}
          whileTap={{ scale: 0.95 }}
          className="px-4 py-2 text-sm border border-line rounded-pill hover:bg-surface"
        >
          End session
        </motion.button>
      </header>

      {editingTargets && (
        <EditTargetsInline
          session={session}
          onClose={() => setEditingTargets(false)}
        />
      )}

      {session.targetRegions.length > 0 && (
        <CoverageView
          rankingItems={rankingItems}
          logs={options.logged}
          bodyData={bodyData}
          incidentalItems={incidentalItems}
          rankingMode="grouped"
          onMuscleListClick={onMuscleListClick}
          focusedMuscle={focusedMuscle}
        />
      )}

      <section>
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="font-mono text-xs uppercase tracking-label text-faint">
            {focusLabel ? `Best for ${focusLabel}` : 'What to do next'}
          </h2>
          {!searchOpen && (
            <button
              onClick={() => setSearchOpen(true)}
              className="text-sm text-accent hover:underline"
            >
              Search →
            </button>
          )}
        </div>

        {focusedMuscle && (
          <div className="rounded-xl bg-surface border border-line px-3 py-2 mb-3 text-sm flex items-center justify-between">
            <span className="text-content">
              Showing exercises that target {focusLabel}
            </span>
            <button
              onClick={() => setFocusedMuscle(null)}
              className="text-xs text-accent hover:underline"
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
        ) : (
          <div className="space-y-2">
            {showComplete && (
              <motion.div
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="rounded-xl bg-surface border border-accent/40 p-4 text-sm"
              >
                <div className="font-semibold text-accent mb-1">Session complete ✓</div>
                <div className="text-muted">
                  {session.skipped?.length
                    ? 'Everything you didn\'t skip is done.'
                    : 'Every target muscle has its sets for today.'}{' '}
                  Tap End session
                  {recommendations.length > 0 && ', or add one of these if you have more in you'}.
                </div>
              </motion.div>
            )}
            {recommendations.length === 0 && !showComplete && (
              <div className="text-sm text-muted italic">
                Nothing left to suggest{focusLabel && ` for ${focusLabel}`} today. Try Search.
              </div>
            )}
            <AnimatePresence mode="popLayout" initial={false}>
              {recommendations.map((rec) => (
                <RecommendationCard
                  key={(rec.swappedFrom ?? rec.exercise).id}
                  rec={rec}
                  goal={profile.goal}
                  onLog={onLog}
                  onSwap={(fromId, toId) => swapExercise(session.id, fromId, toId)}
                  onSkip={(id) => setSkipped(session.id, id, true)}
                />
              ))}
            </AnimatePresence>
            {session.skipped?.map((id) => (
              <div key={id} className="flex items-center justify-between px-1 text-xs text-muted">
                Skipped today: {getExercise(id)?.name ?? id}
                <button
                  onClick={() => setSkipped(session.id, id, false)}
                  className="p-2 -m-2 text-accent hover:underline"
                >
                  Undo
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {logs.length > 0 && (
        <section>
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="font-mono text-xs uppercase tracking-label text-faint">
              Logged this session ({logs.length})
            </h2>
            {logs.length >= 2 && (
              <button
                onClick={onClearAll}
                className="text-xs text-muted hover:text-rose-400 transition-colors"
              >
                Clear all
              </button>
            )}
          </div>
          <div className="space-y-2">
            {logs.map((log) => (
              <LoggedExerciseRow key={log.id} log={log} goal={profile.goal} onUnlog={onUnlog} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ============================================================
// SUBCOMPONENTS
// ============================================================

/**
 * A logged exercise with inline sets × reps steppers. Local state gives
 * instant feedback on tap; each change persists via updateLoggedExercise
 * (Dexie liveQuery then refreshes the weekly-volume views). Defaults are
 * already baked into the log by onLog, so the steppers open on the right
 * numbers and most users never touch them.
 */
function LoggedExerciseRow({
  log,
  goal,
  onUnlog,
}: {
  log: LoggedExercise;
  goal: TrainingGoal;
  onUnlog: (logId: string) => void;
}) {
  const ex = getExercise(log.exerciseId);
  const scheme = ex ? suggestedSchemeFor(ex, goal) : null;
  const [sets, setSets] = useState(
    log.sets ?? (scheme ? defaultSetsFor(scheme) : 3)
  );
  const [reps, setReps] = useState(
    log.reps ?? (scheme ? defaultRepsFor(scheme) : 10)
  );

  const commitSets = (v: number) => {
    const n = Math.max(1, v);
    setSets(n);
    updateLoggedExercise(log.id, { sets: n }).catch(console.error);
  };
  const commitReps = (v: number) => {
    const n = Math.max(1, v);
    setReps(n);
    updateLoggedExercise(log.id, { reps: n }).catch(console.error);
  };

  const name = ex?.name ?? log.exerciseId;

  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className={`text-sm font-medium ${ex ? '' : 'italic text-faint'}`}>
          {ex ? name : `Unknown: ${name}`}
        </span>
        <button
          onClick={() => onUnlog(log.id)}
          className="text-faint hover:text-rose-400 text-lg leading-none px-1 -mr-1"
          aria-label={ex ? `Remove ${ex.name}` : 'Remove unknown exercise'}
        >
          ×
        </button>
      </div>
      <div className="flex items-center gap-3">
        <Stepper label="sets" value={sets} onChange={commitSets} />
        <span className="text-faint text-xs">×</span>
        <Stepper label="reps" value={reps} onChange={commitReps} />
        {scheme && (
          <span
            className="ml-auto font-mono text-[10px] uppercase tracking-label text-faint whitespace-nowrap"
            title={scheme.effort}
          >
            aim {scheme.reps} reps
          </span>
        )}
      </div>
    </div>
  );
}

/** Compact −/+ stepper for a single integer (sets or reps). */
function Stepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <motion.button
        whileTap={{ scale: 0.85 }}
        onClick={() => onChange(value - 1)}
        className="w-7 h-7 rounded-lg border border-line text-content hover:border-line-strong flex items-center justify-center text-lg leading-none"
        aria-label={`Decrease ${label}`}
      >
        −
      </motion.button>
      <div className="min-w-[1.75rem] text-center tabular-nums leading-none">
        <div className="text-base font-semibold">{value}</div>
        <div className="font-mono text-[9px] uppercase tracking-label text-faint mt-0.5">
          {label}
        </div>
      </div>
      <motion.button
        whileTap={{ scale: 0.85 }}
        onClick={() => onChange(value + 1)}
        className="w-7 h-7 rounded-lg border border-line text-content hover:border-line-strong flex items-center justify-center text-lg leading-none"
        aria-label={`Increase ${label}`}
      >
        +
      </motion.button>
    </div>
  );
}

function RecommendationCard({
  rec,
  goal,
  onLog,
  onSwap,
  onSkip,
}: {
  rec: ExerciseRecommendation;
  goal: TrainingGoal;
  onLog: (exerciseId: string, plannedSets: number) => void;
  onSwap: (fromId: string, toId: string) => void;
  onSkip: (exerciseId: string) => void;
}) {
  const [swapOpen, setSwapOpen] = useState(false);
  const scheme = suggestedSchemeFor(rec.exercise, goal);
  const original = rec.swappedFrom ?? rec.exercise;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 500, damping: 34 }}
      className="rounded-xl border border-line bg-surface p-4 hover:border-line-strong transition-colors"
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold">{rec.exercise.name}</h3>
            <span className="font-mono text-xs text-accent-foreground bg-accent px-2 py-0.5 rounded-pill tabular-nums">
              {rec.matchScore}
            </span>
          </div>
          <div className="text-xs text-muted mt-0.5">
            {rec.swappedFrom
              ? `Instead of ${rec.swappedFrom.name}`
              : `${rec.exercise.type} · ${rec.exercise.pattern.replace(/_/g, ' ')}`}
          </div>
          <div
            className="inline-flex items-center gap-1.5 mt-1.5 text-xs cursor-help"
            title={scheme.effort}
          >
            <span className="text-faint font-mono uppercase tracking-label text-[10px]">
              Suggested
            </span>
            <span className="text-content font-medium tabular-nums">
              {rec.sets} × {scheme.reps}
            </span>
            <span className="text-faint text-[10px]">ⓘ</span>
          </div>
        </div>
        <motion.button
          onClick={() => onLog(rec.exercise.id, rec.sets)}
          whileTap={{ scale: 0.9 }}
          className="px-4 py-2 bg-accent text-accent-foreground text-sm font-semibold rounded-pill whitespace-nowrap"
        >
          Log it
        </motion.button>
      </div>
      {rec.reasons.length > 0 && (
        <ul className="text-xs text-muted space-y-0.5 mt-2">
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
              className="font-mono text-[10px] uppercase tracking-label bg-surface-muted text-muted px-2 py-0.5 rounded-pill"
            >
              {MUSCLE_LABEL[m]}
            </span>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between mt-2">
        <a
          href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
            rec.exercise.name + ' proper form'
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
        >
          Learn how →
        </a>
        <button
          onClick={() => setSwapOpen((v) => !v)}
          aria-expanded={swapOpen}
          className="p-2 -m-2 text-xs text-accent hover:underline"
        >
          {swapOpen ? 'Close' : 'Taken? Swap or skip'}
        </button>
      </div>
      {swapOpen && (
        <div className="mt-3 border-t border-line pt-2">
          {goal === 'strength' && mainLiftOf(original.id) && (
            <p className="text-xs text-muted mb-1">
              Main lift: you get strongest at the version you practice, so a short wait beats a swap.
            </p>
          )}
          {rec.swaps.map((ex) => (
            <button
              key={ex.id}
              onClick={() => {
                onSwap(original.id, ex.id);
                setSwapOpen(false);
              }}
              className="w-full flex items-baseline justify-between gap-3 py-2.5 text-left text-sm hover:text-accent"
            >
              <span className="font-medium">{ex.name}</span>
              <span className="text-xs text-muted text-right">
                {ex.id === original.id
                  ? 'Back to the original'
                  : ex.activations
                      .filter((a) => a.level === 'primary')
                      .map((a) => MUSCLE_LABEL[a.muscle])
                      .join(', ')}
              </span>
            </button>
          ))}
          <button
            onClick={() => onSkip(original.id)}
            className="w-full py-2.5 text-left text-sm text-muted hover:text-content"
          >
            {rec.swaps.length === 0 && 'No close swap here. '}Skip for today
          </button>
        </div>
      )}
    </motion.div>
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
    return pool.filter((e) => e.name.toLowerCase().includes(q)).slice(0, 20);
  }, [query, excludeIds]);

  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="flex items-center gap-2 mb-3">
        <input
          type="text"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name..."
          className="flex-1 px-3 py-2 rounded-xl border border-line bg-surface-muted text-sm focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <button
          onClick={onClose}
          className="text-sm text-muted hover:text-content px-2"
        >
          Cancel
        </button>
      </div>
      {matches.length === 0 ? (
        <div className="text-sm text-muted italic py-2">No matches.</div>
      ) : (
        <div className="space-y-1 max-h-80 overflow-y-auto">
          {matches.map((ex) => (
            <button
              key={ex.id}
              onClick={() => onLog(ex.id)}
              className="w-full flex items-center justify-between px-2 py-2 rounded-lg text-sm text-left hover:bg-surface-muted"
            >
              <span>{ex.name}</span>
              <span className="text-xs text-faint">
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
    <div className="rounded-xl bg-surface border border-line p-4 space-y-3">
      <div className="text-sm font-medium">Edit target muscle groups</div>
      <div className="flex flex-wrap gap-2">
        {ALL_REGIONS.map((region) => {
          const isOn = selected.has(region);
          return (
            <button
              key={region}
              onClick={() => toggle(region)}
              className={
                'px-3 py-1.5 rounded-pill border text-sm transition-colors active:scale-[0.96] transition-transform ' +
                (isOn
                  ? 'border-accent bg-accent text-accent-foreground'
                  : 'border-line hover:border-line-strong')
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
          className="px-4 py-1.5 bg-accent text-accent-foreground text-sm font-semibold rounded-pill disabled:opacity-40"
        >
          Save
        </button>
        <button
          onClick={onClose}
          className="px-4 py-1.5 text-sm text-muted hover:text-content"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
