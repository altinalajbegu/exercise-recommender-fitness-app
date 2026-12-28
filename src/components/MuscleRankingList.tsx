'use client';

import { useState } from 'react';
import { motion } from 'motion/react';
import type { Muscle, MuscleRegion, ActivationLevel } from '@/types';
import { REGION_LABEL } from '@/data/muscles';
import { GROUP_OF } from '@/lib/goals';
import type { SetLog } from '@/lib/volume';
import { MuscleDetail } from './MuscleDetail';

/**
 * MUSCLE RANKING LIST
 * ===================
 *
 * The granular companion to the BodyMap. Where the map collapses
 * whole regions, this list shows one row per muscle GROUP with a set
 * target: sets done today against today's share of the week.
 *
 * Two display modes:
 *   - 'flat'    — all target-region muscles in one list, sorted by gap
 *   - 'grouped' — collapsible sections per region (chest, back, etc.)
 *
 * Default is 'flat' for sessions in progress (you want to see what's
 * cold first, no clicking required) and 'grouped' for an overview
 * mode (a profile/dashboard where region-organization helps).
 *
 * Why surface coverageScore + threshold numerically? Because a coach
 * can answer "why did the algorithm recommend X" by reading these
 * numbers. A user new to the app sees the bars and gets it instantly.
 */

export interface MuscleRankingItem {
  /** Emitted on tap; stands for its whole group. */
  muscle: Muscle;
  label: string;
  region: MuscleRegion;
  bestActivation?: ActivationLevel;
  /** Sets today. */
  coverageScore: number;
  /** Sets to aim for today. Absent when the group has no target. */
  threshold?: number;
  isWellCovered: boolean;
}

interface MuscleRankingListProps {
  items: MuscleRankingItem[];
  /** 'flat' mode shows everything sorted by gap ascending (worst first).
   *  'grouped' shows collapsible region sections. */
  mode?: 'flat' | 'grouped';
  /** Hide muscles with bestActivation undefined AND coverageScore=0?
   *  Useful when a user just wants to see what they DID hit. */
  hideUnhit?: boolean;
  /** Cap items shown when in flat mode (e.g., "show top 5 cold spots"). */
  limit?: number;
  /** When provided, muscle rows become clickable and emit the muscle. */
  onMuscleClick?: (muscle: Muscle) => void;
  /** Today's logs, for the detail under the focused row. */
  logs: SetLog[];
  /** Currently-focused muscle: highlighted, with its detail open. */
  focusedMuscle?: Muscle | null;
  /** Muscles outside target regions that received some stimulus from
   *  logged exercises. Rendered in a separate collapsible section so
   *  the user can see incidental work without it polluting target
   *  coverage signals. */
  incidentalItems?: MuscleRankingItem[];
}

// Activation level → CSS class for the small badge
const BADGE_BY_ACTIVATION: Record<ActivationLevel, string> = {
  tertiary: 'bg-accent/10 text-accent/70',
  secondary: 'bg-accent/15 text-accent/90',
  primary: 'bg-accent/15 text-accent',
};

const COVERED_BADGE = 'bg-accent/15 text-accent dark:text-accent';

export function MuscleRankingList({
  items,
  mode = 'flat',
  hideUnhit = false,
  limit,
  onMuscleClick,
  focusedMuscle,
  logs,
  incidentalItems,
}: MuscleRankingListProps) {
  const filtered = hideUnhit
    ? items.filter((i) => i.coverageScore > 0 || i.isWellCovered)
    : items;

  const main =
    mode === 'grouped' ? (
      <GroupedView
        items={filtered}
        onMuscleClick={onMuscleClick}
        focusedMuscle={focusedMuscle}
        logs={logs}
      />
    ) : (
      <FlatView
        items={filtered}
        limit={limit}
        onMuscleClick={onMuscleClick}
        focusedMuscle={focusedMuscle}
        logs={logs}
      />
    );

  // Render incidental section only if we have some — otherwise quiet UI
  return (
    <div className="space-y-3">
      {main}
      {incidentalItems && incidentalItems.length > 0 && (
        <IncidentalSection
          items={incidentalItems}
          onMuscleClick={onMuscleClick}
          focusedMuscle={focusedMuscle}
          logs={logs}
        />
      )}
    </div>
  );
}

/**
 * Incidental muscles section — outside target regions, but stimulated
 * by logged compound exercises. Collapsed by default so it doesn't
 * compete with the target coverage signal. Click to expand.
 */
function IncidentalSection({
  items,
  onMuscleClick,
  focusedMuscle,
  logs,
}: {
  items: MuscleRankingItem[];
  onMuscleClick?: (muscle: Muscle) => void;
  focusedMuscle?: Muscle | null;
  logs: SetLog[];
}) {
  const [open, setOpen] = useState(false);

  // Sort by score descending — most-hit incidental muscles first.
  const sorted = [...items].sort((a, b) => b.coverageScore - a.coverageScore);

  return (
    <div className="border border-line rounded-md overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium hover:bg-surface-muted transition-colors text-muted"
      >
        <span>
          Incidentally hit{' '}
          <span className="text-xs text-faint font-normal">
            ({items.length} without a target today)
          </span>
        </span>
        <span className="text-xs text-muted">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-1 space-y-1.5 border-t border-line">
          {sorted.map((item) => (
            <MuscleRow
              key={item.muscle}
              item={item}
              onClick={onMuscleClick}
              isFocused={focusedMuscle === item.muscle}
              logs={logs}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// FLAT VIEW — sorted by "needs work most" first
// ============================================================
function FlatView({
  items,
  limit,
  onMuscleClick,
  focusedMuscle,
  logs,
}: {
  items: MuscleRankingItem[];
  limit?: number;
  onMuscleClick?: (muscle: Muscle) => void;
  focusedMuscle?: Muscle | null;
  logs: SetLog[];
}) {
  const sorted = [...items].sort((a, b) => {
    if (a.isWellCovered && !b.isWellCovered) return 1;
    if (!a.isWellCovered && b.isWellCovered) return -1;
    const gapA = (a.threshold ?? 0) - a.coverageScore;
    const gapB = (b.threshold ?? 0) - b.coverageScore;
    return gapB - gapA;
  });

  const shown = limit ? sorted.slice(0, limit) : sorted;
  const hidden = limit ? sorted.length - limit : 0;

  return (
    <div className="space-y-1.5">
      {shown.map((item) => (
        <MuscleRow
          key={item.muscle}
          item={item}
          onClick={onMuscleClick}
          isFocused={focusedMuscle === item.muscle}
          logs={logs}
        />
      ))}
      {hidden > 0 && (
        <div className="text-xs text-faint pt-1">
          + {hidden} more muscles
        </div>
      )}
    </div>
  );
}

// ============================================================
// GROUPED VIEW — collapsible per region
// ============================================================
function GroupedView({
  items,
  onMuscleClick,
  focusedMuscle,
  logs,
}: {
  items: MuscleRankingItem[];
  onMuscleClick?: (muscle: Muscle) => void;
  focusedMuscle?: Muscle | null;
  logs: SetLog[];
}) {
  const byRegion = new Map<MuscleRegion, MuscleRankingItem[]>();
  for (const item of items) {
    (byRegion.get(item.region) ?? byRegion.set(item.region, []).get(item.region)!).push(item);
  }

  const regionOrder: MuscleRegion[] = Array.from(byRegion.keys()).sort((a, b) => {
    const aUncov = (byRegion.get(a) ?? []).filter((i) => !i.isWellCovered).length;
    const bUncov = (byRegion.get(b) ?? []).filter((i) => !i.isWellCovered).length;
    return bUncov - aUncov;
  });

  return (
    <div className="space-y-3">
      {regionOrder.map((region) => (
        <RegionGroup
          key={region}
          region={region}
          items={(byRegion.get(region) ?? []).sort(
            (a, b) => (b.threshold ?? 0) - b.coverageScore - ((a.threshold ?? 0) - a.coverageScore)
          )}
          onMuscleClick={onMuscleClick}
          focusedMuscle={focusedMuscle}
          logs={logs}
        />
      ))}
    </div>
  );
}

function RegionGroup({
  region,
  items,
  onMuscleClick,
  focusedMuscle,
  logs,
}: {
  region: MuscleRegion;
  items: MuscleRankingItem[];
  onMuscleClick?: (muscle: Muscle) => void;
  focusedMuscle?: Muscle | null;
  logs: SetLog[];
}) {
  const [open, setOpen] = useState(true);
  const covered = items.filter((i) => i.isWellCovered).length;
  return (
    <div className="border border-line rounded-md overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium hover:bg-surface-muted transition-colors"
      >
        <span>{REGION_LABEL[region]}</span>
        <span className="text-xs text-muted">
          {covered}/{items.length} covered {open ? '▾' : '▸'}
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-1 space-y-1.5 border-t border-line">
          {items.map((item) => (
            <MuscleRow
              key={item.muscle}
              item={item}
              onClick={onMuscleClick}
              isFocused={focusedMuscle === item.muscle}
              logs={logs}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// SINGLE ROW
// ============================================================
function MuscleRow({
  item,
  onClick,
  isFocused,
  logs,
}: {
  item: MuscleRankingItem;
  onClick?: (muscle: Muscle) => void;
  isFocused?: boolean;
  logs: SetLog[];
}) {
  // A target of 0 means earlier days already covered the week.
  const fillPct = item.threshold
    ? Math.min(100, (item.coverageScore / item.threshold) * 100)
    : 100;

  const badgeClass = item.isWellCovered
    ? COVERED_BADGE
    : item.bestActivation
    ? BADGE_BY_ACTIVATION[item.bestActivation]
    : 'bg-surface-muted text-faint';

  const badgeText = item.isWellCovered
    ? 'covered'
    : item.bestActivation
    ? item.bestActivation
    : 'not hit';

  const barColor = item.isWellCovered
    ? '#e6ff66'
    : item.bestActivation === 'primary'
    ? '#c6f23a'
    : item.bestActivation === 'secondary'
    ? '#a9cf2f'
    : item.bestActivation === 'tertiary'
    ? '#7f9b3a'
    : '#2a2e35';

  const interactive = !!onClick;
  const focusClass = isFocused
    ? 'ring-2 ring-accent bg-accent/10'
    : '';
  const hoverClass = interactive
    ? 'hover:bg-surface-muted cursor-pointer'
    : '';

  return (
    <div className={`rounded-md transition-colors ${focusClass}`}>
      <div
        className={`rounded-md px-2 py-1.5 transition-colors ${hoverClass}`}
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-expanded={interactive ? !!isFocused : undefined}
        onClick={interactive ? () => onClick?.(item.muscle) : undefined}
        onKeyDown={
          interactive
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClick?.(item.muscle);
                }
              }
            : undefined
        }
      >
        {/* Name + score share the top line — the label is shown in full,
            never truncated, so "Triceps (long head)" etc. stay legible. */}
        <div className="flex items-baseline justify-between gap-2 mb-1.5">
          <span className="text-content font-medium text-sm leading-tight">
            {item.label}
          </span>
          <span className="text-xs text-content tabular-nums font-semibold shrink-0">
            {item.coverageScore}
            <span className="text-[10px] text-faint font-normal">
              {item.threshold ? `/${item.threshold}` : ''} sets
            </span>
          </span>
        </div>
        {/* Coverage bar + status badge sit below on their own full-width
            line, so the row breathes instead of cramming four columns. */}
        {item.threshold !== undefined && (
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 bg-surface-muted rounded-full overflow-hidden min-w-0">
              <motion.div
                className="h-full rounded-full"
                style={{ background: barColor }}
                initial={{ width: 0 }}
                animate={{ width: `${fillPct}%` }}
                transition={{ type: 'spring', stiffness: 200, damping: 30 }}
              />
            </div>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full whitespace-nowrap font-medium shrink-0 ${badgeClass}`}>
              {badgeText}
            </span>
          </div>
        )}
      </div>
      {isFocused && (
        <div className="px-2 pb-2 pt-1">
          <MuscleDetail group={GROUP_OF[item.muscle]} logs={logs} />
        </div>
      )}
    </div>
  );
}
