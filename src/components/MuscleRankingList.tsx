'use client';

import { useState } from 'react';
import type { Muscle, MuscleRegion, ActivationLevel } from '@/types';
import { MUSCLE_LABEL, REGION_LABEL } from '@/data/muscles';

/**
 * MUSCLE RANKING LIST
 * ===================
 *
 * The granular companion to the BodyMap. Where the map collapses
 * upper/mid/lower chest into one "chest" region for visualization,
 * this list shows every muscle individually with its actual
 * coverage score and threshold.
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
  muscle: Muscle;
  region: MuscleRegion;
  bestActivation?: ActivationLevel;
  coverageScore: number;
  threshold: number;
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
  /** Currently-focused muscle, highlighted in the list. */
  focusedMuscle?: Muscle | null;
  /** Muscles outside target regions that received some stimulus from
   *  logged exercises. Rendered in a separate collapsible section so
   *  the user can see incidental work without it polluting target
   *  coverage signals. */
  incidentalItems?: MuscleRankingItem[];
}

// Activation level → CSS class for the small badge
const BADGE_BY_ACTIVATION: Record<ActivationLevel, string> = {
  tertiary: 'bg-blue-500/15 text-blue-300 dark:text-blue-300',
  secondary: 'bg-violet-500/15 text-violet-300 dark:text-violet-300',
  primary: 'bg-pink-500/15 text-pink-300 dark:text-pink-300',
};

const COVERED_BADGE = 'bg-emerald-500/15 text-emerald-400 dark:text-emerald-400';

export function MuscleRankingList({
  items,
  mode = 'flat',
  hideUnhit = false,
  limit,
  onMuscleClick,
  focusedMuscle,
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
      />
    ) : (
      <FlatView
        items={filtered}
        limit={limit}
        onMuscleClick={onMuscleClick}
        focusedMuscle={focusedMuscle}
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
}: {
  items: MuscleRankingItem[];
  onMuscleClick?: (muscle: Muscle) => void;
  focusedMuscle?: Muscle | null;
}) {
  const [open, setOpen] = useState(false);

  // Sort by score descending — most-hit incidental muscles first.
  const sorted = [...items].sort((a, b) => b.coverageScore - a.coverageScore);

  return (
    <div className="border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-slate-600 dark:text-slate-400"
      >
        <span>
          Incidentally hit{' '}
          <span className="text-xs text-slate-400 font-normal">
            ({items.length} muscles outside today's target)
          </span>
        </span>
        <span className="text-xs text-slate-500">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-1 space-y-1.5 border-t border-slate-100 dark:border-slate-800">
          {sorted.map((item) => (
            <MuscleRow
              key={item.muscle}
              item={item}
              onClick={onMuscleClick}
              isFocused={focusedMuscle === item.muscle}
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
}: {
  items: MuscleRankingItem[];
  limit?: number;
  onMuscleClick?: (muscle: Muscle) => void;
  focusedMuscle?: Muscle | null;
}) {
  const sorted = [...items].sort((a, b) => {
    if (a.isWellCovered && !b.isWellCovered) return 1;
    if (!a.isWellCovered && b.isWellCovered) return -1;
    const gapA = a.threshold - a.coverageScore;
    const gapB = b.threshold - b.coverageScore;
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
        />
      ))}
      {hidden > 0 && (
        <div className="text-xs text-slate-500 dark:text-slate-500 pt-1">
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
}: {
  items: MuscleRankingItem[];
  onMuscleClick?: (muscle: Muscle) => void;
  focusedMuscle?: Muscle | null;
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
            (a, b) => b.threshold - b.coverageScore - (a.threshold - a.coverageScore)
          )}
          onMuscleClick={onMuscleClick}
          focusedMuscle={focusedMuscle}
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
}: {
  region: MuscleRegion;
  items: MuscleRankingItem[];
  onMuscleClick?: (muscle: Muscle) => void;
  focusedMuscle?: Muscle | null;
}) {
  const [open, setOpen] = useState(true);
  const covered = items.filter((i) => i.isWellCovered).length;
  return (
    <div className="border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
      >
        <span>{REGION_LABEL[region]}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {covered}/{items.length} covered {open ? '▾' : '▸'}
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-1 space-y-1.5 border-t border-slate-100 dark:border-slate-800">
          {items.map((item) => (
            <MuscleRow
              key={item.muscle}
              item={item}
              onClick={onMuscleClick}
              isFocused={focusedMuscle === item.muscle}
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
}: {
  item: MuscleRankingItem;
  onClick?: (muscle: Muscle) => void;
  isFocused?: boolean;
}) {
  const fillPct = Math.min(
    100,
    (item.coverageScore / Math.max(0.01, item.threshold)) * 100
  );

  const badgeClass = item.isWellCovered
    ? COVERED_BADGE
    : item.bestActivation
    ? BADGE_BY_ACTIVATION[item.bestActivation]
    : 'bg-slate-500/10 text-slate-500 dark:text-slate-500';

  const badgeText = item.isWellCovered
    ? 'covered'
    : item.bestActivation
    ? item.bestActivation
    : 'not hit';

  const barColor = item.isWellCovered
    ? '#10b981'
    : item.bestActivation === 'primary'
    ? '#ec4899'
    : item.bestActivation === 'secondary'
    ? '#8b5cf6'
    : item.bestActivation === 'tertiary'
    ? '#3b82f6'
    : '#475569';

  const interactive = !!onClick;
  const focusClass = isFocused
    ? 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-950/30'
    : '';
  const hoverClass = interactive
    ? 'hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer'
    : '';

  return (
    <div
      className={`flex items-center gap-3 text-sm rounded px-1 py-0.5 transition-colors ${hoverClass} ${focusClass}`}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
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
      <span className="w-24 sm:w-36 truncate text-slate-700 dark:text-slate-200 font-medium text-xs sm:text-sm">
        {MUSCLE_LABEL[item.muscle]}
      </span>
      <div className="flex-1 h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden min-w-0">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${fillPct}%`, background: barColor }}
        />
      </div>
      <span className={`hidden sm:inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap font-medium ${badgeClass}`}>
        {badgeText}
      </span>
      <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums w-12 sm:w-14 text-right font-semibold">
        {item.coverageScore.toFixed(1)}
        <span className="text-[10px] sm:text-xs text-slate-400 font-normal">
          /{item.threshold.toFixed(1)}
        </span>
      </span>
    </div>
  );
}
