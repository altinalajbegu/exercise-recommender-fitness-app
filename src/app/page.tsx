'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import { getProfile, computeTargets } from '@/repositories/profile';
import { readActiveSplit, ensureActiveSplit, getTodayTargets } from '@/repositories/split';
import {
  getTodaySession,
  getSessionLogs,
  getWeekLogs,
  getRecentSessions,
  todayDate,
  dateNDaysAgo,
} from '@/repositories/workout';
import { getDailyTotals } from '@/repositories/nutrition';
import { computeWeeklyVolume } from '@/lib/coverage';
import { REGION_LABEL, MUSCLE_LABEL } from '@/data/muscles';
import type { Muscle, MuscleRegion, DayOfWeek } from '@/types';

/**
 * DASHBOARD — quick-glance daily snapshot.
 *
 * Layout (desktop):
 *   Row 1: Calorie ring (left, hero) + macro bars (right)
 *   Row 2: Today's training card (full width)
 *   Row 3: Weekly mini-calendar (full width)
 *   Row 4: Weekly volume snapshot (top muscles by sets this week)
 *
 * The calorie ring is intentionally large — calories are the most
 * meaningful daily signal for a tracker. Macro bars are secondary.
 *
 * Pattern: useLiveQuery is read-only. ensureActiveSplit() runs in
 * a separate useEffect so the seed-on-first-run write is allowed.
 */

export default function DashboardPage() {
  useEffect(() => {
    ensureActiveSplit().catch(console.error);
  }, []);

  const data = useLiveQuery(async () => {
    const profile = await getProfile();
    if (!profile) return { profile: null };

    const targets = computeTargets(profile);
    const split = await readActiveSplit();
    const todayTargets = await getTodayTargets();
    const session = await getTodaySession();
    const logs = session ? await getSessionLogs(session.id) : [];
    const weekLogs = await getWeekLogs();
    const recentSessions = await getRecentSessions(7);
    const dailyNutrition = await getDailyTotals(todayDate());

    return {
      profile,
      targets,
      split,
      todayTargets,
      session,
      logs,
      weekLogs,
      recentSessions,
      dailyNutrition,
    };
  });

  if (data === undefined) return <div className="text-slate-500">Loading...</div>;

  if (!data.profile) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold mb-2">Welcome to Stimulus</h1>
        <p className="text-slate-500">
          Set up your profile to compute calorie and macro targets.
        </p>
        <Link
          href="/onboarding"
          className="inline-block px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm"
        >
          Get started →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">
          {greetingForTime()}
          {data.profile.name && data.profile.name.trim()
            ? `, ${data.profile.name.trim().split(/\s+/)[0]}`
            : ''}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {todayDateFormatted()}
        </p>
      </header>

      {/* Hero: calorie ring + macro stack */}
      <CalorieHero
        calories={data.dailyNutrition.caloriesKcal}
        targetCalories={data.targets!.calorieTargetKcal}
        protein={data.dailyNutrition.proteinG}
        targetProtein={data.targets!.proteinG}
        carbs={data.dailyNutrition.carbsG}
        targetCarbs={data.targets!.carbsG}
        fat={data.dailyNutrition.fatG}
        targetFat={data.targets!.fatG}
      />

      {/* Today's training */}
      <TodaysTrainingCard
        todayTargets={data.todayTargets}
        session={data.session}
        loggedCount={data.logs.length}
      />

      {/* Week-at-a-glance */}
      <WeekCalendar
        recentSessions={data.recentSessions}
        split={data.split}
      />

      {/* Weekly volume snapshot */}
      <WeeklyVolumeCard weekLogs={data.weekLogs} />
    </div>
  );
}

// ============================================================
// CALORIE RING + MACROS
// ============================================================

function CalorieHero({
  calories,
  targetCalories,
  protein,
  targetProtein,
  carbs,
  targetCarbs,
  fat,
  targetFat,
}: {
  calories: number;
  targetCalories: number;
  protein: number;
  targetProtein: number;
  carbs: number;
  targetCarbs: number;
  fat: number;
  targetFat: number;
}) {
  const pct = Math.min(100, targetCalories > 0 ? (calories / targetCalories) * 100 : 0);
  const remaining = Math.max(0, targetCalories - calories);

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
      <div className="flex items-center gap-4 sm:gap-6 flex-wrap justify-center sm:justify-start">
        {/* Ring */}
        <div className="flex-shrink-0">
          <CalorieRing pct={pct} consumed={calories} target={targetCalories} />
        </div>

        {/* Right side */}
        <div className="flex-1 min-w-full sm:min-w-[240px] space-y-3">
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 font-semibold mb-1">
              Calories today
            </div>
            <div className="text-sm">
              <span className="text-slate-700 dark:text-slate-300">
                {Math.round(remaining)} kcal left
              </span>
              <span className="text-slate-400 mx-2">·</span>
              <span className="text-slate-500">
                Target {Math.round(targetCalories).toLocaleString()}
              </span>
            </div>
          </div>

          <MacroBar label="Protein" value={protein} target={targetProtein} color="bg-pink-500" />
          <MacroBar label="Carbs" value={carbs} target={targetCarbs} color="bg-amber-500" />
          <MacroBar label="Fat" value={fat} target={targetFat} color="bg-emerald-500" />

          <Link
            href="/nutrition"
            className="inline-block text-sm text-blue-500 hover:text-blue-600 mt-1"
          >
            Log a meal →
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * SVG ring renderer. Target = full circle. Consumed fills clockwise.
 * Color shifts gracefully:
 *   < 50%: slate    (haven't really started)
 *   50-90%: blue    (good progress)
 *   90-105%: green  (target zone)
 *   > 105%: amber   (over target)
 */
function CalorieRing({ pct, consumed, target }: { pct: number; consumed: number; target: number }) {
  const SIZE = 140;
  const STROKE = 12;
  const radius = (SIZE - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  // Clamp to 105% so a slight over doesn't overflow visually
  const visualPct = Math.min(105, pct);
  const dashOffset = circumference * (1 - visualPct / 100);

  const color = (() => {
    if (pct >= 90 && pct <= 105) return '#10b981'; // emerald
    if (pct > 105) return '#f59e0b'; // amber
    if (pct >= 50) return '#3b82f6'; // blue
    return '#94a3b8'; // slate
  })();

  return (
    <div className="relative" style={{ width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        {/* Background ring */}
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={STROKE}
          className="text-slate-100 dark:text-slate-800"
        />
        {/* Progress ring (rotated -90deg to start at top) */}
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          style={{ transition: 'stroke-dashoffset 600ms, stroke 300ms' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-2xl font-bold tabular-nums">
          {Math.round(consumed).toLocaleString()}
        </div>
        <div className="text-xs text-slate-500">/ {Math.round(target).toLocaleString()}</div>
      </div>
    </div>
  );
}

function MacroBar({
  label,
  value,
  target,
  color,
}: {
  label: string;
  value: number;
  target: number;
  color: string;
}) {
  const pct = Math.min(100, target > 0 ? (value / target) * 100 : 0);
  return (
    <div>
      <div className="flex items-baseline justify-between mb-0.5 text-xs">
        <span className="font-medium">{label}</span>
        <span className="text-slate-500 tabular-nums">
          {Math.round(value)} / {Math.round(target)} g
        </span>
      </div>
      <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full ${color} transition-all duration-300`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

// ============================================================
// TODAY'S TRAINING
// ============================================================

function TodaysTrainingCard({
  todayTargets,
  session,
  loggedCount,
}: {
  todayTargets: MuscleRegion[];
  session: import('@/types').WorkoutSession | null;
  loggedCount: number;
}) {
  // Three states: in-progress, ended, not started.
  if (session && !session.endedAt) {
    return (
      <section className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-4 flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-blue-700 dark:text-blue-300 font-semibold mb-1">
            Workout in progress
          </div>
          <div className="text-sm text-slate-700 dark:text-slate-200">
            <span className="font-medium">
              {session.targetRegions.map((r) => REGION_LABEL[r]).join(', ')}
            </span>
            <span className="text-slate-500 dark:text-slate-400 mx-2">·</span>
            <span>
              {loggedCount} {loggedCount === 1 ? 'exercise' : 'exercises'} logged
            </span>
          </div>
        </div>
        <Link
          href="/workout"
          className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm rounded-md font-medium"
        >
          Continue →
        </Link>
      </section>
    );
  }

  if (session && session.endedAt) {
    return (
      <section className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-emerald-700 dark:text-emerald-300 font-semibold mb-1">
            Today's workout — done ✓
          </div>
          <div className="text-sm text-slate-700 dark:text-slate-200">
            {session.targetRegions.map((r) => REGION_LABEL[r]).join(', ')} ·{' '}
            {loggedCount} {loggedCount === 1 ? 'exercise' : 'exercises'}
          </div>
        </div>
        <Link
          href={`/workout/summary/${session.id}`}
          className="px-4 py-2 text-sm border border-slate-300 dark:border-slate-600 rounded-md hover:bg-white dark:hover:bg-slate-800"
        >
          Review →
        </Link>
      </section>
    );
  }

  // Not started — different copy depending on whether today is rest or train day
  const isRestDay = todayTargets.length === 0;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex items-center justify-between flex-wrap gap-3">
      <div>
        <div className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 font-semibold mb-1">
          Today's training
        </div>
        {isRestDay ? (
          <div className="text-sm text-slate-700 dark:text-slate-200">
            <span className="font-medium">Rest day</span>
            <span className="text-slate-500 dark:text-slate-400">
              {' '}— take it easy or train if you want
            </span>
          </div>
        ) : (
          <div className="text-sm text-slate-700 dark:text-slate-200">
            Planned:{' '}
            <span className="font-medium">
              {todayTargets.map((r) => REGION_LABEL[r]).join(', ')}
            </span>
          </div>
        )}
      </div>
      <Link
        href="/workout"
        className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm rounded-md font-medium"
      >
        {isRestDay ? 'Train anyway →' : 'Start workout →'}
      </Link>
    </section>
  );
}

// ============================================================
// WEEK CALENDAR — 7 day pills showing trained vs rest
// ============================================================

function WeekCalendar({
  recentSessions,
  split,
}: {
  recentSessions: import('@/types').WorkoutSession[];
  split: import('@/types').WeeklySplit | null;
}) {
  // Build a 7-day window: 6 days ago through today.
  // Each entry: date string, day-of-week, planned regions, actual session if any.
  const days = useMemo(() => {
    const out: Array<{
      date: string;
      dow: DayOfWeek;
      isToday: boolean;
      isFuture: boolean;
      plannedRegions: MuscleRegion[];
      session: import('@/types').WorkoutSession | null;
    }> = [];
    const today = todayDate();
    for (let i = 6; i >= 0; i--) {
      const date = dateNDaysAgo(i);
      const dow = new Date(date + 'T00:00:00').getDay() as DayOfWeek;
      const planned =
        split?.days.find((d) => d.day === dow)?.targetRegions ?? [];
      const session = recentSessions.find((s) => s.date === date) ?? null;
      out.push({
        date,
        dow,
        isToday: date === today,
        isFuture: false, // we never show future days in this 7-day window
        plannedRegions: planned,
        session,
      });
    }
    return out;
  }, [recentSessions, split]);

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
      <div className="flex items-baseline justify-between mb-3 flex-wrap gap-x-3 gap-y-1">
        <h2 className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 font-semibold">
          Last 7 days
        </h2>
        <div className="flex items-baseline gap-3">
          <Link
            href="/history"
            className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
          >
            View all →
          </Link>
          <Link
            href="/split"
            className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
          >
            Edit split →
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {days.map((d) => (
          <DayPill key={d.date} {...d} />
        ))}
      </div>
    </section>
  );
}

function DayPill({
  date,
  dow,
  isToday,
  plannedRegions,
  session,
}: {
  date: string;
  dow: DayOfWeek;
  isToday: boolean;
  plannedRegions: MuscleRegion[];
  session: import('@/types').WorkoutSession | null;
}) {
  const dayLetter = ['S', 'M', 'T', 'W', 'T', 'F', 'S'][dow];
  const dayNum = parseInt(date.slice(8, 10), 10);

  // Three states: trained (green), planned not done (slate), rest day (faded)
  const trained = !!session && session.endedAt !== undefined;
  const inProgress = !!session && session.endedAt === undefined;
  const isRest = plannedRegions.length === 0;

  const baseClass =
    'rounded-lg p-1.5 sm:p-2 text-center text-xs transition-colors flex flex-col items-center justify-center min-h-[48px] sm:min-h-[52px]';

  let stateClass: string;
  let label: string;
  if (trained) {
    stateClass = 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400';
    label = '✓';
  } else if (inProgress) {
    stateClass = 'bg-blue-500/10 border border-blue-500/30 text-blue-700 dark:text-blue-400';
    label = '...';
  } else if (isRest) {
    stateClass = 'bg-slate-50 dark:bg-slate-800/30 border border-transparent text-slate-400';
    label = 'rest';
  } else {
    stateClass = 'bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-slate-500';
    label = '';
  }

  const todayClass = isToday ? 'ring-2 ring-blue-500' : '';

  return (
    <div className={`${baseClass} ${stateClass} ${todayClass}`}>
      <div className="text-[10px] font-semibold uppercase opacity-70">{dayLetter}</div>
      <div className="text-sm font-semibold tabular-nums">{dayNum}</div>
      {label && <div className="text-[10px] mt-0.5">{label}</div>}
    </div>
  );
}

// ============================================================
// WEEKLY VOLUME SNAPSHOT
// ============================================================

function WeeklyVolumeCard({
  weekLogs,
}: {
  weekLogs: import('@/types').LoggedExercise[];
}) {
  // Default mode: direct only. Aligns with research literature
  // (Schoenfeld 2017 "10 sets/week" = direct sets) and matches how
  // most lifters mentally count their volume.
  const [mode, setMode] = useState<'direct' | 'total'>('direct');

  const topMuscles = useMemo(() => {
    const volume = computeWeeklyVolume(weekLogs, {
      includeSecondary: mode === 'total',
    });
    const entries = Array.from(volume.entries())
      .filter(([, sets]) => sets > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    return entries;
  }, [weekLogs, mode]);

  if (weekLogs.length === 0) {
    return (
      <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
        <h2 className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 font-semibold mb-3">
          Weekly volume
        </h2>
        <p className="text-sm text-slate-500 mb-3">
          Log a workout and your top muscles by weekly sets will appear here.
        </p>
        <Link
          href="/workout"
          className="inline-block px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm font-medium"
        >
          Start a workout →
        </Link>
      </section>
    );
  }

  // Schoenfeld 2017: 10 direct sets/week is the typical hypertrophy
  // floor. We use 10 in direct mode to match that exactly. In total
  // mode we use 12 since secondary contributions inflate the count.
  const FLOOR_SETS = mode === 'direct' ? 10 : 12;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
      <div className="flex items-baseline justify-between mb-3 flex-wrap gap-2">
        <h2 className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 font-semibold">
          Weekly volume — top muscles
        </h2>
        {/* Mode toggle */}
        <div className="flex items-center gap-0 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
          <button
            onClick={() => setMode('direct')}
            className={
              'px-2.5 py-1 transition-colors ' +
              (mode === 'direct'
                ? 'bg-blue-500 text-white'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800')
            }
          >
            Direct
          </button>
          <button
            onClick={() => setMode('total')}
            className={
              'px-2.5 py-1 transition-colors ' +
              (mode === 'total'
                ? 'bg-blue-500 text-white'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800')
            }
          >
            + Incidental
          </button>
        </div>
      </div>
      <div className="space-y-2">
        {topMuscles.map(([muscle, sets]) => (
          <VolumeRow key={muscle} muscle={muscle} sets={sets} floor={FLOOR_SETS} />
        ))}
      </div>
      <div className="text-xs text-slate-400 dark:text-slate-500 mt-3 leading-relaxed">
        {mode === 'direct' ? (
          <>
            Counts only sets where the muscle is the primary mover.
            Bars compare to 10 sets/week — Schoenfeld 2017&apos;s
            hypertrophy floor.
          </>
        ) : (
          <>
            Includes incidental stimulus from compounds (secondary
            movers count as ½ a set). Bars compare to ~12 fractional
            sets.
          </>
        )}
      </div>
    </section>
  );
}

function VolumeRow({ muscle, sets, floor }: { muscle: Muscle; sets: number; floor: number }) {
  const pct = Math.min(100, (sets / floor) * 100);
  const overFloor = sets >= floor;

  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-32 sm:w-36 truncate text-slate-700 dark:text-slate-200 font-medium">
        {MUSCLE_LABEL[muscle]}
      </span>
      <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${overFloor ? 'bg-emerald-500' : 'bg-blue-500'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-sm tabular-nums w-16 text-right font-semibold">
        {sets.toFixed(1)}
        <span className="text-xs text-slate-400 font-normal"> sets</span>
      </span>
    </div>
  );
}

// ============================================================
// HELPERS
// ============================================================

function greetingForTime(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function todayDateFormatted(): string {
  // "Friday, May 1" — locale-agnostic but readable
  return new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}
