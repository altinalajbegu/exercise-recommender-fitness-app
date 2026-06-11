'use client';

import { useState, useMemo } from 'react';
// @ts-ignore - react-body-highlighter types are inconsistent across versions
import Model from 'react-body-highlighter';
import type { Muscle, MuscleRegion, ActivationLevel } from '@/types';
import { MUSCLE_LABEL } from '@/data/muscles';
import {
  MUSCLE_TO_SLUG,
  SLUG_TO_MUSCLES,
  type BodyHighlighterSlug,
} from '@/lib/muscleSlugMap';

/**
 * BODY MAP
 * ========
 *
 * Wraps react-body-highlighter with:
 *   - Anterior/posterior toggle
 *   - Weighted-average aggregation (multiple sub-muscles → one slug color)
 *   - Click handler exposing the underlying internal muscles
 *   - "Zoom available" hint for slugs that have detail views (e.g., upper-back)
 *
 * AGGREGATION CHANGE FROM v1:
 * Previously we used MAX activation across sub-muscles. That misled users:
 * if biceps_long_head was primary but brachialis was cold, "biceps"
 * looked fully trained. Now we compute a progress ratio per sub-muscle
 * (currentScore / threshold), AVERAGE those ratios, and bucket the result.
 * A region that's half-trained looks half-trained.
 */

// Color palette: blue→violet→pink heatmap, emerald for covered.
// Two tiers of brightness:
//   - Vivid colors for IN-TARGET muscles (full attention)
//   - Muted darker shades for INCIDENTAL muscles (background signal)
// The user reads vivid as "today's goal" and muted as "you also hit this."
const HIGHLIGHT_COLORS = [
  '#3b82f6', // freq 1 — blue (target, < 25%)
  '#8b5cf6', // freq 2 — violet (target, 25-50%)
  '#ec4899', // freq 3 — pink (target, 50%+)
] as const;
const COVERED_COLOR = '#10b981'; // emerald-500 — target, all covered

// Incidental slugs: same hues, ~40% saturation, conveys "secondary
// signal." Designed to stay readable on dark background while
// definitely looking calmer than target colors.
const HIGHLIGHT_COLORS_INCIDENTAL = [
  '#2c3e5c', // muted blue
  '#3a2f56', // muted violet
  '#56293f', // muted pink
] as const;
const COVERED_COLOR_INCIDENTAL = '#1f4d3e'; // muted emerald

export interface BodyMapMuscleData {
  muscle: Muscle;
  region?: MuscleRegion; // optional — improves UX hints
  bestActivation?: ActivationLevel;
  /** Weighted score from coverage engine. Used for aggregation. */
  coverageScore: number;
  /** Per-muscle threshold from coverage engine. */
  threshold: number;
  isWellCovered: boolean;
  /** True if this muscle's region is in the user's session targets.
   *  Target muscles render at full opacity; non-target (incidental
   *  stimulus from compounds) render at half opacity to communicate
   *  "you hit this, but it wasn't today's goal." */
  isInTarget?: boolean;
}

interface BodyMapProps {
  data?: BodyMapMuscleData[];
  onMuscleClick?: (slug: BodyHighlighterSlug, internalMuscles: Muscle[]) => void;
  size?: number;
  /** Slugs that have a zoom-detail view available. We render a small
   *  hint icon on these regions so users know to click them. */
  zoomableSlugs?: BodyHighlighterSlug[];
}

/**
 * WEIGHTED AGGREGATION:
 * For each slug, compute the average progress ratio across its sub-muscles.
 * Bucket the result into a frequency tier (1-4) for the library.
 *
 * Why this matters: if "biceps" maps to long-head + short-head + brachialis,
 * and only long-head is covered, the average is 33% — render as tertiary
 * (light blue), NOT as primary. Honest signal: this region is one-third
 * trained, even though one specific muscle inside it is fully trained.
 */
function aggregateBySlug(
  data: BodyMapMuscleData[]
): Map<
  BodyHighlighterSlug,
  { avgRatio: number; allCovered: boolean; isTarget: boolean }
> {
  // Group sub-muscle scores by slug. We track both the avg coverage
  // ratio (for color tier) and how many sub-muscles are in-target
  // (for opacity).
  const grouped = new Map<
    BodyHighlighterSlug,
    {
      ratios: number[];
      coveredCount: number;
      total: number;
      targetCount: number;
    }
  >();
  for (const m of data) {
    const slug = MUSCLE_TO_SLUG[m.muscle];
    const ratio = m.coverageScore / Math.max(0.01, m.threshold);
    const entry =
      grouped.get(slug) ?? { ratios: [], coveredCount: 0, total: 0, targetCount: 0 };
    entry.ratios.push(ratio);
    if (m.isWellCovered) entry.coveredCount += 1;
    if (m.isInTarget) entry.targetCount += 1;
    entry.total += 1;
    grouped.set(slug, entry);
  }

  const out = new Map<
    BodyHighlighterSlug,
    { avgRatio: number; allCovered: boolean; isTarget: boolean }
  >();
  grouped.forEach((value, slug) => {
    const avg =
      value.ratios.reduce((sum, r) => sum + r, 0) / value.ratios.length;
    // A slug is "target" if at least half of its sub-muscles are in
    // target regions. This handles edge cases like 'trapezius' where
    // upper traps could be in shoulders region (target) and mid traps
    // in back region (non-target) on a hypothetical day.
    const isTarget = value.targetCount * 2 >= value.total;
    out.set(slug, {
      avgRatio: avg,
      allCovered: value.coveredCount === value.total && value.total > 0,
      isTarget,
    });
  });
  return out;
}

/** Bucket an average ratio into a library frequency tier (1-4). */
/**
 * Bucket an average progress ratio into a library frequency tier (1-4).
 *
 * Tier boundaries chosen to match user perception of effort:
 *   < 25% → blue (lightly hit)
 *   25-50% → violet (moderate work done)
 *   50-99% → pink (heavy work done, even if not yet "covered")
 *   100%+ → green (covered, recommender stops pushing)
 *
 * The 50% pink bucket is deliberate. With one primary exercise (score 3.0)
 * against a HIGH-tier threshold (4.0), the muscle sits at 75% — a state the
 * user FEELS as "I worked this a lot." The body map should reflect that
 * effort visually, even though the recommender will still suggest more
 * volume to cross the threshold. The user sees "I'm at 75% — I could keep
 * going OR move on to fresh muscles, my call." Honest signal, no false
 * "done" message, but no nagging at violet either.
 */
function ratioToFrequency(ratio: number, allCovered: boolean): number | null {
  if (allCovered) return 4;       // green — every sub-muscle covered
  if (ratio >= 0.5) return 3;     // pink — heavy work done (50%+)
  if (ratio >= 0.25) return 2;    // violet — moderate (25-50%)
  if (ratio > 0.0) return 1;      // blue — lightly trained (1-25%)
  return null;                    // gray — nothing hit
}

export function BodyMap({
  data = [],
  onMuscleClick,
  size = 280,
  zoomableSlugs = [],
}: BodyMapProps) {
  const [view, setView] = useState<'anterior' | 'posterior'>('anterior');

  const libraryData = useMemo(() => {
    const aggregated = aggregateBySlug(data);
    const entries: Array<{ name: string; muscles: string[]; frequency: number }> = [];
    aggregated.forEach((value, slug) => {
      const baseFreq = ratioToFrequency(value.avgRatio, value.allCovered);
      if (baseFreq === null) return;
      // Frequencies 1-4 → target colors. 5-8 → incidental (muted) colors.
      // The aggregateBySlug function determines isTarget by majority
      // sub-muscle membership in target regions.
      const freq = value.isTarget ? baseFreq : baseFreq + 4;
      entries.push({ name: `_${slug}`, muscles: [slug], frequency: freq });
    });
    return entries;
  }, [data]);

  // Combined palette: indices 0-3 = target tiers, 4-7 = incidental tiers.
  // The library indexes by frequency-1.
  const highlightedColors = [
    ...HIGHLIGHT_COLORS,
    COVERED_COLOR,
    ...HIGHLIGHT_COLORS_INCIDENTAL,
    COVERED_COLOR_INCIDENTAL,
  ];
  const zoomable = new Set(zoomableSlugs);

  const handleClick = ({ muscle }: { muscle: string }) => {
    if (!onMuscleClick) return;
    const slug = muscle as BodyHighlighterSlug;
    onMuscleClick(slug, SLUG_TO_MUSCLES[slug] ?? []);
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-center">
        <div className="inline-flex rounded-md border border-slate-300 dark:border-slate-600 overflow-hidden text-sm">
          {(['anterior', 'posterior'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={
                'px-4 py-1.5 transition-colors ' +
                (view === v
                  ? 'bg-blue-500 text-white'
                  : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800')
              }
            >
              {v === 'anterior' ? 'Front' : 'Back'}
            </button>
          ))}
        </div>
      </div>

      <div className="relative flex justify-center" style={{ minHeight: size * 1.6 }}>
        <Model
          data={libraryData as never[]}
          type={view}
          highlightedColors={highlightedColors}
          bodyColor="#475569"
          style={{ width: size, height: 'auto' }}
          onClick={handleClick}
        />
      </div>

      {/* Zoom hint — informs the user that detail views exist.
          Sits below the figure so it never overlaps the body, even
          on narrow viewports. */}
      {view === 'posterior' && zoomable.size > 0 && (
        <div className="text-xs text-slate-500 dark:text-slate-400 italic text-center">
          Tap upper back for detail →
        </div>
      )}

      <Legend />
    </div>
  );
}

function Legend() {
  // Action-oriented labels — what should the user DO when they see
  // this color, not what's the number behind it. Tooltips on each
  // swatch carry the precise meaning for users who want detail.
  const items = [
    {
      color: '#475569',
      label: 'Not yet',
      tooltip: 'No stimulus this session',
    },
    {
      color: HIGHLIGHT_COLORS[0],
      label: 'Light',
      tooltip: 'Lightly worked (< 25% of session target)',
    },
    {
      color: HIGHLIGHT_COLORS[1],
      label: 'Moderate',
      tooltip: 'Moderate work done (25–50%)',
    },
    {
      color: HIGHLIGHT_COLORS[2],
      label: 'Heavy',
      tooltip: 'Substantial work done (50%+) — fine to move on',
    },
    {
      color: COVERED_COLOR,
      label: 'Goal hit',
      tooltip: 'Session target reached — recommender stops pushing this muscle',
    },
  ];
  return (
    <div className="space-y-1.5">
      <div className="flex justify-center flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        {items.map(({ color, label, tooltip }) => (
          <div
            key={label}
            className="flex items-center gap-1.5 cursor-help"
            title={tooltip}
          >
            <span
              className="inline-block w-3 h-3 rounded-sm border border-slate-400/50"
              style={{ background: color }}
            />
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-center text-xs text-slate-400 dark:text-slate-500 italic text-center px-4">
        Heavy and goal-hit both mean &quot;fine to move on.&quot; Only
        goal-hit stops the recommender from suggesting more.
      </div>
    </div>
  );
}

/** Format a slug click into "Upper Chest: covered · Mid Chest: not hit" */
export function describeSlugClick(
  internalMuscles: Muscle[],
  data: BodyMapMuscleData[]
): string {
  const byMuscle = new Map(data.map((d) => [d.muscle, d]));
  return internalMuscles
    .map((m) => {
      const d = byMuscle.get(m);
      if (!d || (d.coverageScore === 0 && !d.isWellCovered)) return `${MUSCLE_LABEL[m]}: not hit`;
      if (d.isWellCovered) return `${MUSCLE_LABEL[m]}: covered ✓`;
      const pct = Math.round((d.coverageScore / d.threshold) * 100);
      return `${MUSCLE_LABEL[m]}: ${pct}%`;
    })
    .join(' · ');
}
