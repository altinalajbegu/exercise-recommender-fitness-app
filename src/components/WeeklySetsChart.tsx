'use client';

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ALL_GROUPS,
  ALL_MAIN_LIFTS,
  GOALS,
  MAIN_LIFTS,
  MUSCLE_GROUPS,
  type SetRange,
} from '@/lib/goals';
import {
  countGroupSets,
  countLiftSets,
  countSectionSets,
  zoneOf,
  type RangeZone,
} from '@/lib/volume';
import { MUSCLE_LABEL } from '@/data/muscles';
import type { LoggedExercise, Muscle, TrainingGoal } from '@/types';

/**
 * WEEKLY SETS — "where is each muscle group this week, and what needs work?"
 *
 * One bar per muscle GROUP with a target, measured against the weekly range
 * for the user's goal (lib/goals.ts), counted the way the recommender counts.
 * The range is shaded. Sorted most-behind first, so the top of the list is
 * your punch list. A strength goal shows its main lifts, with the muscles
 * behind a tap.
 *
 * Tap a group with several sections to see how its sets are spread (spotting
 * a neglected head, e.g. all mid-chest, no upper). Sections have no target.
 */

interface RowStat {
  label: string;
  sets: number;
  range: SetRange;
  sections: Array<{ muscle: Muscle; sets: number }>;
}

const FILL: Record<RangeZone, string> = {
  below: 'bg-accent/40',
  in: 'bg-accent',
  above: 'bg-accent/70',
};

export function WeeklySetsChart({
  weekLogs,
  goal,
}: {
  weekLogs: LoggedExercise[];
  goal: TrainingGoal;
}) {
  const { group: groupRange, mainLift: liftRange } = GOALS[goal];
  const [showGroups, setShowGroups] = useState(!liftRange);

  const { lifts, groups, untargeted } = useMemo(() => {
    const groupSets = countGroupSets(weekLogs);
    const sectionSets = countSectionSets(weekLogs);
    const liftSets = countLiftSets(weekLogs);
    const mostBehindFirst = (a: RowStat, b: RowStat) => a.sets - b.sets;

    const lifts = liftRange
      ? ALL_MAIN_LIFTS.map((lift) => ({
          label: MAIN_LIFTS[lift].label,
          sets: liftSets.get(lift) ?? 0,
          range: liftRange,
          sections: [],
        })).sort(mostBehindFirst)
      : [];
    const groups = ALL_GROUPS.filter((g) => MUSCLE_GROUPS[g].target === true)
      .map((g) => {
        const { label, muscles } = MUSCLE_GROUPS[g];
        return {
          label,
          sets: groupSets.get(g) ?? 0,
          range: groupRange,
          sections:
            muscles.length > 1
              ? muscles.map((muscle) => ({ muscle, sets: sectionSets.get(muscle) ?? 0 }))
              : [],
        };
      })
      .sort(mostBehindFirst);
    const untargeted = ALL_GROUPS.filter((g) => MUSCLE_GROUPS[g].target !== true && groupSets.has(g))
      .sort((a, b) => groupSets.get(b)! - groupSets.get(a)!)
      .map((g) => `${MUSCLE_GROUPS[g].label} ${groupSets.get(g)}`);
    return { lifts, groups, untargeted };
  }, [weekLogs, groupRange, liftRange]);

  const anyVolume = weekLogs.length > 0;
  const behind = (rows: RowStat[]) => rows.filter((r) => zoneOf(r.sets, r.range) === 'below').length;
  const summary = (rows: RowStat[]) => (behind(rows) > 0 ? `${behind(rows)} below range` : 'targets met');

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-mono text-xs uppercase tracking-label text-faint">
          Last 7 days · sets
        </h2>
        {anyVolume && (
          <span className="font-mono text-[10px] uppercase tracking-label text-faint">
            {summary(liftRange ? lifts : groups)}
          </span>
        )}
      </div>

      {!anyVolume ? (
        <p className="text-sm text-muted">
          Log a few sessions and your weekly sets per muscle group show up here,
          measured against the range for your goal, so you can see what still
          needs work before the week ends.
        </p>
      ) : (
        <>
          <div className="space-y-2">
            {lifts.map((row) => (
              <SetsRow key={row.label} stat={row} />
            ))}
            {liftRange && (
              <button
                onClick={() => setShowGroups((s) => !s)}
                aria-expanded={showGroups}
                className="w-full flex items-baseline justify-between px-4 py-2 text-xs text-muted"
              >
                <span>Muscle groups · {summary(groups)}</span>
                <span className="text-faint">{showGroups ? '▾' : '▸'}</span>
              </button>
            )}
            {showGroups && groups.map((row) => <SetsRow key={row.label} stat={row} />)}
          </div>
          <p className="text-xs text-faint leading-relaxed">
            A set counts 1 for the muscle it mainly trains and ½ for each muscle
            it assists. Shaded: the weekly range for{' '}
            {GOALS[goal].label.toLowerCase()},{' '}
            {liftRange && `${liftRange.min}–${liftRange.max} sets per main lift and `}
            {groupRange.min}–{groupRange.max} per muscle group.
            {untargeted.length > 0 && ` Also trained, no target: ${untargeted.join(', ')}.`}
          </p>
        </>
      )}
    </section>
  );
}

function SetsRow({ stat: { label, sets, range, sections } }: { stat: RowStat }) {
  const [open, setOpen] = useState(false);
  const zone = zoneOf(sets, range);
  const status = { below: `${range.min - sets} to go`, in: 'in range', above: 'above range' }[zone];
  const canOpen = sections.length > 0;

  return (
    <div className="rounded-xl border border-line bg-surface overflow-hidden">
      <motion.button
        onClick={() => setOpen((o) => !o)}
        disabled={!canOpen}
        aria-expanded={canOpen ? open : undefined}
        whileTap={canOpen ? { scale: 0.99 } : undefined}
        className="w-full px-4 py-3 text-left"
      >
        <div className="flex items-baseline justify-between mb-2">
          <span className="font-semibold text-sm">{label}</span>
          <span className="font-mono text-[11px] tabular-nums text-muted">
            <span className="text-content">{sets}</span>
            <span className="text-faint"> sets · </span>
            <span className={zone === 'in' ? 'text-accent' : 'text-muted'}>{status}</span>
            {canOpen && <span className="text-faint"> {open ? '▾' : '▸'}</span>}
          </span>
        </div>
        {/* Full width = top of the range */}
        <div className="relative h-2.5 bg-surface-muted rounded-pill overflow-hidden">
          <div
            className="absolute inset-y-0 right-0 bg-accent/10"
            style={{ left: `${(range.min / range.max) * 100}%` }}
          />
          <motion.div
            className={'absolute inset-y-0 left-0 rounded-pill ' + FILL[zone]}
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(sets / range.max, 1) * 100}%` }}
            transition={{ type: 'spring', stiffness: 200, damping: 30 }}
          />
        </div>
      </motion.button>

      {open && (
        <div className="px-4 pb-3 pt-1 space-y-2.5 border-t border-line">
          <p className="text-[11px] text-faint pt-2">
            Sets by section. One exercise often trains several, so these
            don&apos;t add up to {sets}.
          </p>
          {[...sections]
            .sort((a, b) => a.sets - b.sets)
            .map((s) => (
              <SectionRow
                key={s.muscle}
                muscle={s.muscle}
                sets={s.sets}
                most={Math.max(...sections.map((x) => x.sets))}
              />
            ))}
        </div>
      )}
    </div>
  );
}

function SectionRow({ muscle, sets, most }: { muscle: Muscle; sets: number; most: number }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-28 truncate text-xs text-content">{MUSCLE_LABEL[muscle]}</span>
      <div className="flex-1 h-2 bg-surface-muted rounded-pill overflow-hidden min-w-0">
        <motion.div
          className="h-full rounded-pill bg-accent/70"
          initial={{ width: 0 }}
          animate={{ width: `${most > 0 ? (sets / most) * 100 : 0}%` }}
          transition={{ type: 'spring', stiffness: 200, damping: 30 }}
        />
      </div>
      <span className="font-mono text-[11px] tabular-nums w-14 text-right">
        {sets === 0 ? (
          <span className="text-faint">none</span>
        ) : (
          <span className="text-muted">{sets} {sets === 1 ? 'set' : 'sets'}</span>
        )}
      </span>
    </div>
  );
}
