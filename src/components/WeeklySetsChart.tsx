'use client';

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  computeWeeklyGroupVolume,
  computeWeeklyVolume,
  REGION_VOLUME_LANDMARKS,
  MUSCLE_VOLUME_LANDMARKS,
  classifyVolume,
  type VolumeZone,
  type VolumeLandmarks,
} from '@/lib/coverage';
import { musclesInRegion, MUSCLE_LABEL, REGION_LABEL } from '@/data/muscles';
import type { LoggedExercise, Muscle, MuscleRegion } from '@/types';

/**
 * WEEKLY SETS — "where is each muscle group this week, and what needs work?"
 *
 * One bar per muscle GROUP, measured against its volume LANDMARKS
 * (Renaissance Periodization / Israetel):
 *   MEV — growth floor   MAV — sweet-spot target   MRV — recoverable ceiling
 * The productive band (MEV→MRV) is shaded; a tick marks MAV ("aim here").
 * Sorted most-behind first, so the top of the list is your punch list.
 * Tap a group to see how its sets are distributed across the individual
 * muscles (spotting a neglected head, e.g. all mid-chest, no upper).
 *
 * "Direct" sets only (primary movers), counted once per group per
 * exercise — the unit lifters count and the unit landmarks are defined in.
 */

const GROUP_ORDER: MuscleRegion[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'legs',
  'core',
];

const ZONE_LABEL: Record<VolumeZone, string> = {
  under: 'below MEV',
  productive: 'productive',
  over: 'over MRV',
};

interface GroupStat {
  region: MuscleRegion;
  sets: number;
  lm: VolumeLandmarks;
  zone: VolumeZone;
  muscles: Array<{ muscle: Muscle; sets: number }>;
}

export function WeeklySetsChart({ weekLogs }: { weekLogs: LoggedExercise[] }) {
  const groups = useMemo<GroupStat[]>(() => {
    const groupVolume = computeWeeklyGroupVolume(weekLogs);
    const muscleVolume = computeWeeklyVolume(weekLogs, { includeSecondary: false });
    return GROUP_ORDER.map((region) => {
      const sets = groupVolume.get(region) ?? 0;
      const lm = REGION_VOLUME_LANDMARKS[region];
      const muscles = musclesInRegion(region).map((muscle) => ({
        muscle,
        sets: muscleVolume.get(muscle) ?? 0,
      }));
      return { region, sets, lm, zone: classifyVolume(sets, lm), muscles };
    }).sort((a, b) => a.sets - a.lm.mev - (b.sets - b.lm.mev)); // most below MEV first
  }, [weekLogs]);

  const anyVolume = groups.some((g) => g.sets > 0);
  const belowMev = groups.filter((g) => g.zone === 'under').length;

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-mono text-xs uppercase tracking-label text-faint">
          This week · sets
        </h2>
        {anyVolume && (
          <span className="font-mono text-[10px] uppercase tracking-label text-faint">
            {belowMev > 0 ? `${belowMev} below MEV` : 'all in range'}
          </span>
        )}
      </div>

      {!anyVolume ? (
        <p className="text-sm text-muted">
          Log a few sessions and your weekly sets per muscle group show up here —
          measured against research-backed volume landmarks, so you can see what
          still needs work before the week ends.
        </p>
      ) : (
        <div className="space-y-2">
          {groups.map((g) => (
            <GroupRow key={g.region} stat={g} />
          ))}
        </div>
      )}

      {anyVolume && (
        <p className="text-xs text-faint leading-relaxed">
          Direct sets only. Bars span 0→<span className="text-muted">MRV</span>; the
          shaded band is the productive range{' '}
          <span className="text-muted">MEV→MRV</span> with a tick at the{' '}
          <span className="text-muted">MAV</span> target. Landmarks per Renaissance
          Periodization (Israetel). Legs rolls up quads, hamstrings, glutes &amp;
          calves — tap it for each muscle&apos;s own landmarks.
        </p>
      )}
    </section>
  );
}

function GroupRow({ stat }: { stat: GroupStat }) {
  const [open, setOpen] = useState(false);
  const { lm, sets, zone } = stat;
  const pct = Math.min(sets / lm.mrv, 1) * 100;
  const mevPct = (lm.mev / lm.mrv) * 100;
  const mavPct = (lm.mav / lm.mrv) * 100;
  // Legs (and any future group with per-muscle landmarks) show each
  // muscle against its own MEV/MAV/MRV instead of a flat distribution.
  const hasMuscleLandmarks = stat.muscles.some(
    (m) => MUSCLE_VOLUME_LANDMARKS[m.muscle]
  );

  const fillClass =
    zone === 'productive'
      ? 'bg-accent'
      : zone === 'over'
      ? 'bg-rose-400/80'
      : 'bg-accent/40';
  const labelClass =
    zone === 'productive'
      ? 'text-accent'
      : zone === 'over'
      ? 'text-rose-400'
      : 'text-muted';

  return (
    <div className="rounded-xl border border-line bg-surface overflow-hidden">
      <motion.button
        onClick={() => setOpen((o) => !o)}
        whileTap={{ scale: 0.99 }}
        className="w-full px-4 py-3 text-left"
      >
        <div className="flex items-baseline justify-between mb-2">
          <span className="font-semibold text-sm">{REGION_LABEL[stat.region]}</span>
          <span className="font-mono text-[11px] tabular-nums text-muted">
            <span className="text-content">{sets}</span>
            <span className="text-faint"> sets · </span>
            <span className={labelClass}>{ZONE_LABEL[zone]}</span>
            <span className="text-faint"> {open ? '▾' : '▸'}</span>
          </span>
        </div>
        {/* Landmark track: full width = MRV */}
        <div className="relative h-2.5 bg-surface-muted rounded-pill overflow-hidden">
          {/* productive band MEV→MRV */}
          <div
            className="absolute inset-y-0 bg-accent/10"
            style={{ left: `${mevPct}%`, right: 0 }}
          />
          {/* fill */}
          <motion.div
            className={'absolute inset-y-0 left-0 rounded-pill ' + fillClass}
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ type: 'spring', stiffness: 200, damping: 30 }}
          />
          {/* MAV target tick */}
          <div
            className="absolute inset-y-0 w-px bg-content/50"
            style={{ left: `${mavPct}%` }}
          />
        </div>
      </motion.button>

      {open && (
        <div className="px-4 pb-3 pt-1 space-y-2.5 border-t border-line">
          <p className="text-[11px] text-faint pt-2">
            {hasMuscleLandmarks
              ? 'Each muscle vs its own MEV→MRV band (MAV tick)'
              : `Sets by muscle · group MEV ${lm.mev} · MAV ${lm.mav} · MRV ${lm.mrv}`}
          </p>
          {[...stat.muscles]
            .sort((a, b) => a.sets - b.sets)
            .map((m) => {
              const mlm = MUSCLE_VOLUME_LANDMARKS[m.muscle];
              return mlm ? (
                <MuscleLandmarkRow
                  key={m.muscle}
                  muscle={m.muscle}
                  sets={m.sets}
                  lm={mlm}
                />
              ) : (
                <MuscleSetRow
                  key={m.muscle}
                  muscle={m.muscle}
                  sets={m.sets}
                  groupMax={Math.max(lm.mav, ...stat.muscles.map((x) => x.sets))}
                />
              );
            })}
        </div>
      )}
    </div>
  );
}

function MuscleSetRow({
  muscle,
  sets,
  groupMax,
}: {
  muscle: Muscle;
  sets: number;
  groupMax: number;
}) {
  const pct = groupMax > 0 ? Math.min(100, (sets / groupMax) * 100) : 0;
  const neglected = sets === 0;
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-28 truncate text-xs text-content">{MUSCLE_LABEL[muscle]}</span>
      <div className="flex-1 h-2 bg-surface-muted rounded-pill overflow-hidden min-w-0">
        <motion.div
          className={'h-full rounded-pill ' + (neglected ? '' : 'bg-accent/70')}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ type: 'spring', stiffness: 200, damping: 30 }}
        />
      </div>
      <span className="font-mono text-[11px] tabular-nums w-12 text-right">
        {neglected ? (
          <span className="text-faint">none</span>
        ) : (
          <span className="text-muted">{sets} set{sets === 1 ? '' : 's'}</span>
        )}
      </span>
    </div>
  );
}

/**
 * A single muscle measured against ITS OWN volume landmarks — a compact
 * echo of the group bar. Used in the legs drilldown so each leg muscle
 * (quads/hams/glutes/calves) reads against its real MEV→MRV band instead
 * of being averaged into the aggregate legs bar.
 */
function MuscleLandmarkRow({
  muscle,
  sets,
  lm,
}: {
  muscle: Muscle;
  sets: number;
  lm: VolumeLandmarks;
}) {
  const zone = classifyVolume(sets, lm);
  const pct = Math.min(sets / lm.mrv, 1) * 100;
  const mevPct = (lm.mev / lm.mrv) * 100;
  const mavPct = (lm.mav / lm.mrv) * 100;
  const fillClass =
    zone === 'productive'
      ? 'bg-accent'
      : zone === 'over'
      ? 'bg-rose-400/80'
      : 'bg-accent/40';
  const labelClass =
    zone === 'productive'
      ? 'text-accent'
      : zone === 'over'
      ? 'text-rose-400'
      : 'text-muted';

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-content">{MUSCLE_LABEL[muscle]}</span>
        <span className="font-mono text-[11px] tabular-nums text-muted">
          <span className="text-content">{sets}</span>
          <span className="text-faint">
            {' '}/ {lm.mev}–{lm.mrv} ·{' '}
          </span>
          <span className={labelClass}>{ZONE_LABEL[zone]}</span>
        </span>
      </div>
      <div className="relative h-2 bg-surface-muted rounded-pill overflow-hidden">
        {/* productive band MEV→MRV */}
        <div
          className="absolute inset-y-0 bg-accent/10"
          style={{ left: `${mevPct}%`, right: 0 }}
        />
        {/* fill */}
        <motion.div
          className={'absolute inset-y-0 left-0 rounded-pill ' + fillClass}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ type: 'spring', stiffness: 200, damping: 30 }}
        />
        {/* MAV target tick */}
        <div
          className="absolute inset-y-0 w-px bg-content/50"
          style={{ left: `${mavPct}%` }}
        />
      </div>
    </div>
  );
}
