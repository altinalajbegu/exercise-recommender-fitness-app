'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'motion/react';
import { getTrainingLog } from '@/repositories/workout';
import {
  computeWeeklyTrend,
  trainedWeekAverage,
  type WeekBucket,
} from '@/lib/trends';
import { ALL_GROUPS, GOALS, MUSCLE_GROUPS, type MuscleGroup } from '@/lib/goals';
import { zoneOf, type RangeZone } from '@/lib/volume';
import type { TrainingGoal } from '@/types';

/**
 * VOLUME TREND — weekly working sets over the last 8 weeks.
 *
 * Answers "is my volume trending up, holding, or slipping?" — the
 * closest a name-only logger gets to a progressive-overload readout.
 * "All" shows total weekly sets; pick a muscle group to see that
 * group's weekly sets against the range for your goal, so you can see
 * how many weeks you actually spent in it.
 *
 * Collapsed by default — this lives on the opening page, so it stays
 * out of the way until you ask for it.
 */

const WEEKS = 8;
const CHART_H = 132; // px
type Series = 'all' | MuscleGroup;

const hasTarget = (g: MuscleGroup) => MUSCLE_GROUPS[g].target === true;

const ZONE_FILL: Record<RangeZone, string> = {
  below: 'bg-accent/35',
  in: 'bg-accent',
  above: 'bg-accent/70',
};
const ZONE_LABEL: Record<RangeZone, string> = {
  below: 'below range',
  in: 'in range',
  above: 'above range',
};

export function VolumeTrend({ goal }: { goal: TrainingGoal }) {
  const [open, setOpen] = useState(false);
  const entries = useLiveQuery(() => getTrainingLog(WEEKS * 7), []);

  const buckets = useMemo(
    () => (entries ? computeWeeklyTrend(entries, WEEKS) : []),
    [entries]
  );

  if (entries === undefined) return null;

  const trainedWeeks = buckets.filter((b) => b.totalSets > 0).length;

  return (
    <section>
      <motion.button
        onClick={() => setOpen((o) => !o)}
        whileTap={{ scale: 0.99 }}
        className="w-full flex items-center justify-between py-1"
      >
        <span className="font-mono text-xs uppercase tracking-label text-faint">
          Volume trend
          <span className="text-muted"> · {WEEKS} weeks</span>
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
            {trainedWeeks < 2 ? (
              <p className="text-sm text-muted pt-3">
                Train across a couple of weeks and your volume trend shows up here
                — so you can see whether you&apos;re progressing, holding steady, or
                slipping.
              </p>
            ) : (
              <TrendChart buckets={buckets} goal={goal} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function TrendChart({ buckets, goal }: { buckets: WeekBucket[]; goal: TrainingGoal }) {
  const [series, setSeries] = useState<Series>('all');
  // Default the readout to the current (last) week.
  const [selIdx, setSelIdx] = useState(buckets.length - 1);

  const seriesList: Series[] = [
    'all',
    ...ALL_GROUPS.filter((g) => hasTarget(g) || buckets.some((b) => b.groupSets.has(g))),
  ];
  const valueOf = (b: WeekBucket) =>
    series === 'all' ? b.totalSets : b.groupSets.get(series) ?? 0;
  const range = series !== 'all' && hasTarget(series) ? GOALS[goal].group : null;

  const values = buckets.map(valueOf);
  const maxValue = Math.max(...values, 1);
  // Scales to the top of the range so its lines are always on-screen.
  const scaleMax = range
    ? Math.max(maxValue, range.max) * 1.1
    : maxValue * 1.15;
  const avg = trainedWeekAverage(buckets, valueOf);

  const sel = buckets[Math.min(selIdx, buckets.length - 1)];
  const selValue = valueOf(sel);
  const selZone = range && zoneOf(selValue, range);

  return (
    <div className="pt-3 space-y-3">
      {/* Series selector */}
      <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1 scrollbar-none">
        {seriesList.map((s) => {
          const on = s === series;
          return (
            <button
              key={s}
              onClick={() => setSeries(s)}
              className={
                'flex-shrink-0 px-3 py-1 rounded-pill text-xs font-medium transition-colors ' +
                (on
                  ? 'bg-accent text-accent-foreground'
                  : 'bg-surface-muted text-muted hover:text-content')
              }
            >
              {s === 'all' ? 'All' : MUSCLE_GROUPS[s].label}
            </button>
          );
        })}
      </div>

      {/* Readout */}
      <div className="flex items-baseline justify-between">
        <div className="font-mono text-[11px] uppercase tracking-label text-faint">
          Week of {sel.label}
          {sel.isCurrent && <span className="text-accent"> · now</span>}
        </div>
        <div className="font-mono text-[11px] tabular-nums">
          <span className="text-content font-semibold">{selValue}</span>
          <span className="text-faint"> sets</span>
          {selZone && (
            <span className={selZone === 'in' ? 'text-accent' : 'text-muted'}>
              {' '}
              · {ZONE_LABEL[selZone]}
            </span>
          )}
        </div>
      </div>

      {/* Chart */}
      <div className="relative" style={{ height: CHART_H }}>
        {/* The goal's weekly range (groups with a target only) */}
        {range && (
          <>
            <div
              className="absolute inset-x-0 bg-accent/5"
              style={{
                bottom: `${(range.min / scaleMax) * 100}%`,
                height: `${((range.max - range.min) / scaleMax) * 100}%`,
              }}
            />
            {(['min', 'max'] as const).map((k) => (
              <div
                key={k}
                className="absolute inset-x-0 border-t border-dashed border-line-strong"
                style={{ bottom: `${(range[k] / scaleMax) * 100}%` }}
              >
                <span className="absolute right-0 -top-2 font-mono text-[8px] uppercase tracking-label text-faint bg-bg/80 px-1">
                  {k} {range[k]}
                </span>
              </div>
            ))}
          </>
        )}

        {/* Average line (no range to compare with) */}
        {!range && avg > 0 && (
          <div
            className="absolute inset-x-0 border-t border-dashed border-line-strong"
            style={{ bottom: `${(avg / scaleMax) * 100}%` }}
          >
            <span className="absolute right-0 -top-2 font-mono text-[8px] uppercase tracking-label text-faint bg-bg/80 px-1">
              avg {avg.toFixed(0)}
            </span>
          </div>
        )}

        {/* Bars */}
        <div className="absolute inset-0 flex items-end gap-1.5">
          {buckets.map((b, i) => {
            const v = valueOf(b);
            const h = v > 0 ? Math.max((v / scaleMax) * 100, 3) : 0;
            const fill = range
              ? ZONE_FILL[zoneOf(v, range)]
              : b.isCurrent
              ? 'bg-accent'
              : 'bg-accent/45';
            const selected = i === selIdx;
            return (
              <button
                key={b.weekStart}
                onClick={() => setSelIdx(i)}
                className="flex-1 h-full flex items-end min-w-0"
                aria-label={`Week of ${b.label}: ${v} sets`}
              >
                <motion.div
                  className={
                    'w-full rounded-t-sm ' +
                    fill +
                    (selected ? ' ring-1 ring-content/50' : '') +
                    (v === 0 ? ' bg-surface-muted' : '')
                  }
                  initial={{ height: 0 }}
                  animate={{ height: `${h}%` }}
                  transition={{
                    type: 'spring',
                    stiffness: 220,
                    damping: 26,
                    delay: i * 0.02,
                  }}
                  style={{ minHeight: v === 0 ? 2 : undefined }}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Axis endpoints */}
      <div className="flex items-baseline justify-between font-mono text-[9px] uppercase tracking-label text-faint">
        <span>{buckets[0].label}</span>
        <span className="text-muted">this week →</span>
      </div>

      <p className="text-xs text-faint leading-relaxed">
        {series === 'all'
          ? goal === 'growth'
            ? 'Total working sets logged each week. More hard sets over time is the main growth driver, so keep the trend flat or rising.'
            : 'Total working sets logged each week. Strength needs few of them, so a flat trend is fine: add weight, not sets.'
          : range
          ? `${MUSCLE_GROUPS[series].label} sets per week. The shaded band is the range for your goal, ${range.min}–${range.max} sets.`
          : `${MUSCLE_GROUPS[series].label} sets per week. Counted, but it has no target.`}
      </p>
    </div>
  );
}
