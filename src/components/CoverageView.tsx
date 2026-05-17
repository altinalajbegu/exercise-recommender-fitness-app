'use client';

import { useState, useEffect } from 'react';
import { BodyMap, type BodyMapMuscleData, describeSlugClick } from './BodyMap';
import { BackZoomView } from './BackZoomView';
import { MuscleRankingList, type MuscleRankingItem } from './MuscleRankingList';
import { SLUG_NOTES, type BodyHighlighterSlug } from '@/lib/muscleSlugMap';
import type { Muscle } from '@/types';

/**
 * COVERAGE VIEW
 * =============
 *
 * Combines the body map (broad visual) with the muscle ranking list
 * (granular detail) into one section. Adds zoom-modal support: when
 * the user clicks a region with an available zoom view (currently:
 * back-related slugs only), a modal opens showing the detailed
 * sub-muscle diagram.
 *
 * Layout:
 *   - Desktop: side-by-side, body map left, list right
 *   - Mobile: stacked
 *
 * Zoom interaction:
 *   - Slugs WITH a zoom view: clicking opens the modal
 *   - Slugs WITHOUT: clicking shows the existing info banner
 */

// Slugs that have a zoom-detail view built. Currently: back only.
const BACK_SLUGS = new Set<BodyHighlighterSlug>([
  'trapezius',     // upper traps + mid traps
  'upper-back',    // lower traps + rhomboids + lats
  'lower-back',    // erectors
  'back-deltoids', // rear delts (sits next to traps)
]);

const ZOOMABLE_SLUGS: BodyHighlighterSlug[] = Array.from(BACK_SLUGS);

interface CoverageViewProps {
  rankingItems: MuscleRankingItem[];
  bodyData?: BodyMapMuscleData[];
  rankingMode?: 'flat' | 'grouped';
  rankingLimit?: number;
  /** Optional: when provided, ranking-list rows become clickable and
   *  emit the clicked muscle. Use this to drive a "show me exercises
   *  for this specific muscle" filter on the recommendations panel. */
  onMuscleListClick?: (muscle: Muscle) => void;
  /** Currently-focused muscle, highlighted in the list. */
  focusedMuscle?: Muscle | null;
  /** Muscles outside target that received some stimulus — shown in
   *  the collapsible "incidentally hit" section. */
  incidentalItems?: MuscleRankingItem[];
}

export function CoverageView({
  rankingItems,
  bodyData,
  rankingMode = 'flat',
  rankingLimit,
  onMuscleListClick,
  focusedMuscle,
  incidentalItems,
}: CoverageViewProps) {
  // Body data is either provided directly (with isInTarget flags
  // baked in) or derived from rankingItems. When derived from
  // rankingItems, we treat all entries as in-target since the ranking
  // list IS target-only by design.
  const derivedBodyData: BodyMapMuscleData[] =
    bodyData ??
    rankingItems.map((r) => ({
      muscle: r.muscle,
      region: r.region,
      bestActivation: r.bestActivation,
      coverageScore: r.coverageScore,
      threshold: r.threshold,
      isWellCovered: r.isWellCovered,
      isInTarget: true,
    }));

  // Click info banner state (for slugs without a zoom view)
  const [clickInfo, setClickInfo] = useState<{
    title: string;
    detail: string;
    note?: string;
  } | null>(null);

  // Zoom-modal state
  const [zoomOpen, setZoomOpen] = useState(false);

  // Close modal on Escape key
  useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomOpen]);

  const handleMuscleClick = (slug: string, internalMuscles: Muscle[]) => {
    const typedSlug = slug as BodyHighlighterSlug;

    if (BACK_SLUGS.has(typedSlug)) {
      // Open the zoom modal — this is a region with a detail view
      setClickInfo(null);
      setZoomOpen(true);
      return;
    }

    // Otherwise show the existing info banner
    setClickInfo({
      title: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      detail: describeSlugClick(internalMuscles, derivedBodyData),
      note: SLUG_NOTES[typedSlug],
    });
  };

  // The zoom view shows BACK muscles only — filter the body data accordingly
  const backOnlyData = derivedBodyData.filter((d) =>
    ['lats', 'upper_traps', 'mid_traps', 'lower_traps', 'rhomboids', 'erectors'].includes(d.muscle)
  );

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <BodyMap
            data={derivedBodyData}
            onMuscleClick={handleMuscleClick}
            zoomableSlugs={ZOOMABLE_SLUGS}
          />
        </div>

        <div className="space-y-3">
          {clickInfo && (
            <div className="rounded-md bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3 text-sm">
              <div className="flex items-baseline justify-between mb-1">
                <span className="font-medium">{clickInfo.title}</span>
                <button
                  onClick={() => setClickInfo(null)}
                  className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {clickInfo.detail}
              </div>
              {clickInfo.note && (
                <div className="text-xs text-slate-400 dark:text-slate-500 mt-1.5 italic">
                  {clickInfo.note}
                </div>
              )}
            </div>
          )}
          <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
            Muscle detail
          </h3>
          <MuscleRankingList
            items={rankingItems}
            mode={rankingMode}
            limit={rankingLimit}
            onMuscleClick={onMuscleListClick}
            focusedMuscle={focusedMuscle}
            incidentalItems={incidentalItems}
          />
        </div>
      </div>

      {/* Zoom modal — overlays everything when a back region is clicked */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm"
          onClick={() => setZoomOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Upper back detail view"
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-lg shadow-2xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <BackZoomView
              data={backOnlyData}
              onClose={() => setZoomOpen(false)}
            />
          </div>
        </div>
      )}
    </>
  );
}
