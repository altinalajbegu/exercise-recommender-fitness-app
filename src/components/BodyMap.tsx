'use client';

import { useState, useMemo } from 'react';
// @ts-ignore - react-body-highlighter types are inconsistent across versions
import Model from 'react-body-highlighter';
import type { Muscle, MuscleRegion, ActivationLevel } from '@/types';
import { GROUP_OF, MUSCLE_GROUPS, type MuscleGroup } from '@/lib/goals';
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
 *   - Weighted-average aggregation (multiple muscles → one slug color)
 *   - Click handler exposing the underlying internal muscles
 *   - "Zoom available" hint for slugs that have detail views (e.g., upper-back)
 *
 * Progress is sets done ÷ sets to do today, counted per muscle GROUP: upper
 * and mid chest share one number (see lib/coverage.ts).
 */

// Color palette: blue→violet→pink heatmap, emerald for covered.
// Two tiers of brightness:
//   - Vivid colors for IN-TARGET muscles (full attention)
//   - Muted darker shades for INCIDENTAL muscles (background signal)
// The user reads vivid as "today's goal" and muted as "you also hit this."
const HIGHLIGHT_COLORS = [
  '#7f9b3a', // freq 1 — blue (target, < 25%)
  '#a9cf2f', // freq 2 — violet (target, 25-50%)
  '#c6f23a', // freq 3 — pink (target, 50%+)
] as const;
const COVERED_COLOR = '#e6ff66'; // lime — target, all covered

// Incidental slugs: same hues, ~40% saturation, conveys "secondary
// signal." Designed to stay readable on dark background while
// definitely looking calmer than target colors.
const HIGHLIGHT_COLORS_INCIDENTAL = [
  '#3e4a26', // muted blue
  '#586a2c', // muted violet
  '#6f8a30', // muted pink
] as const;
const COVERED_COLOR_INCIDENTAL = '#5a6a24'; // muted emerald

export interface BodyMapMuscleData {
  muscle: Muscle;
  region?: MuscleRegion; // optional — improves UX hints
  bestActivation?: ActivationLevel;
  /** Sets this muscle's group had today. */
  coverageScore: number;
  /** Sets that group should get today. */
  threshold: number;
  isWellCovered: boolean;
  /** True if this muscle's group has a target today. Target muscles render
   *  in vivid colors; the rest (incidental stimulus from compounds) are
   *  muted to say "you hit this, but it wasn't today's goal." */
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
 * A slug takes the average progress of its muscles that have a target today.
 * Only when none do is it colored (muted) by the rest. Otherwise upper traps,
 * which nobody is chasing, would keep a finished back day from turning green.
 */
function aggregateBySlug(
  data: BodyMapMuscleData[]
): Map<
  BodyHighlighterSlug,
  { avgRatio: number; allCovered: boolean; isTarget: boolean }
> {
  const grouped = new Map<BodyHighlighterSlug, BodyMapMuscleData[]>();
  for (const m of data) {
    const slug = MUSCLE_TO_SLUG[m.muscle];
    grouped.set(slug, [...(grouped.get(slug) ?? []), m]);
  }

  const out = new Map<
    BodyHighlighterSlug,
    { avgRatio: number; allCovered: boolean; isTarget: boolean }
  >();
  grouped.forEach((muscles, slug) => {
    const targets = muscles.filter((m) => m.isInTarget);
    const shown = targets.length > 0 ? targets : muscles;
    const ratios = shown.map((m) => m.coverageScore / Math.max(0.01, m.threshold));
    out.set(slug, {
      avgRatio: ratios.reduce((sum, r) => sum + r, 0) / ratios.length,
      allCovered: shown.every((m) => m.isWellCovered),
      isTarget: targets.length > 0,
    });
  });
  return out;
}

/**
 * Bucket an average progress ratio into a library frequency tier (1-4).
 *
 * Tier boundaries chosen to match user perception of effort:
 *   < 25% → blue (lightly hit)
 *   25-50% → violet (moderate work done)
 *   50-99% → pink (heavy work done, even if not yet "covered")
 *   100%+ → green (covered, recommender stops pushing)
 *
 * The 50% pink bucket is deliberate. After 3 of today's 5 sets a muscle sits
 * at 60%, a state the user FEELS as "I worked this a lot." The body map
 * should reflect that effort visually, even though the recommender will
 * still suggest the rest.
 */
function ratioToFrequency(ratio: number, allCovered: boolean): number | null {
  if (allCovered) return 4;       // green — every muscle covered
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
        <div className="inline-flex rounded-md border border-line overflow-hidden text-sm">
          {(['anterior', 'posterior'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={
                'px-4 py-1.5 transition-colors ' +
                (view === v
                  ? 'bg-accent text-accent-foreground'
                  : 'bg-surface hover:bg-surface-muted')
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
          bodyColor="#2a2e35"
          style={{ width: size, height: 'auto' }}
          onClick={handleClick}
        />
      </div>

      {/* Zoom hint — informs the user that detail views exist.
          Sits below the figure so it never overlaps the body, even
          on narrow viewports. */}
      {view === 'posterior' && zoomable.size > 0 && (
        <div className="text-xs text-muted italic text-center">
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
      color: '#2a2e35',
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
      <div className="flex justify-center flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {items.map(({ color, label, tooltip }) => (
          <div
            key={label}
            className="flex items-center gap-1.5 cursor-help"
            title={tooltip}
          >
            <span
              className="inline-block w-3 h-3 rounded-sm border border-line-strong"
              style={{ background: color }}
            />
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-center text-xs text-faint italic text-center px-4">
        Heavy and goal-hit both mean &quot;fine to move on.&quot; Only
        goal-hit stops the recommender from suggesting more.
      </div>
    </div>
  );
}

/** "Chest: 3 of 5 sets", or "Front Delts: 1.5 sets" when it has no target. */
export function describeGroup(group: MuscleGroup, data: BodyMapMuscleData[]): string {
  const { label } = MUSCLE_GROUPS[group];
  const d = data.find((x) => GROUP_OF[x.muscle] === group);
  if (!d || d.coverageScore === 0) return `${label}: not hit`;
  if (!d.isInTarget) return `${label}: ${d.coverageScore} ${d.coverageScore === 1 ? 'set' : 'sets'}`;
  return `${label}: ${d.coverageScore} of ${d.threshold} sets${d.isWellCovered ? ' ✓' : ''}`;
}

/** Format a slug click into "Front Delts: 1.5 sets · Side Delts: not hit" */
export function describeSlugClick(
  internalMuscles: Muscle[],
  data: BodyMapMuscleData[]
): string {
  const groups = new Set(internalMuscles.map((m) => GROUP_OF[m]));
  return [...groups].map((group) => describeGroup(group, data)).join(' · ');
}
