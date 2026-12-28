'use client';

import { useEffect, useRef, useState } from 'react';
import { BodyMap, type BodyMapMuscleData } from './BodyMap';
import { BackZoomView } from './BackZoomView';
import { MuscleDetail } from './MuscleDetail';
import { MuscleRankingList, type MuscleRankingItem } from './MuscleRankingList';
import { GROUP_OF, MUSCLE_GROUPS, type MuscleGroup } from '@/lib/goals';
import type { BodyHighlighterSlug } from '@/lib/muscleSlugMap';
import type { SetLog } from '@/lib/volume';
import type { Muscle } from '@/types';

/**
 * COVERAGE VIEW
 * =============
 *
 * The body map next to the muscle list (stacked on mobile). Tapping a muscle
 * in either one opens the same detail: sets per small muscle and the
 * exercises that hit it. In the list it opens under the tapped row; from the
 * map it opens above the list, since one region can hold several groups.
 */

// Slugs that also have a drawn close-up. Currently: back only.
const BACK_SLUGS = new Set<BodyHighlighterSlug>([
  'trapezius',     // upper traps + mid traps
  'upper-back',    // lower traps + rhomboids + lats
  'lower-back',    // erectors
  'back-deltoids', // rear delts (sits next to traps)
]);

interface CoverageViewProps {
  rankingItems: MuscleRankingItem[];
  /** The day's logs, for the detail of a tapped muscle. */
  logs: SetLog[];
  bodyData?: BodyMapMuscleData[];
  rankingMode?: 'flat' | 'grouped';
  rankingLimit?: number;
  /** Pass this with focusedMuscle to control which list row is open, e.g.
   *  to also filter the recommendations. Without it the view keeps track. */
  onMuscleListClick?: (muscle: Muscle) => void;
  /** The open list row, when controlled. */
  focusedMuscle?: Muscle | null;
  /** Muscles outside target that received some stimulus — shown in
   *  the collapsible "incidentally hit" section. */
  incidentalItems?: MuscleRankingItem[];
}

export function CoverageView({
  rankingItems,
  logs,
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
      threshold: r.threshold ?? 0,
      isWellCovered: r.isWellCovered,
      isInTarget: true,
    }));

  const [localFocus, setLocalFocus] = useState<Muscle | null>(null);
  const openRow = onMuscleListClick ? focusedMuscle : localFocus;

  // The body-map region that was tapped, if any
  const [tapped, setTapped] = useState<{ slug: BodyHighlighterSlug; groups: MuscleGroup[] } | null>(null);
  const tappedRef = useRef<HTMLDivElement>(null);
  // On a phone the detail opens below the map, often off screen.
  useEffect(() => {
    if (tapped) tappedRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [tapped]);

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

  const toggleRow = (muscle: Muscle) => {
    setTapped(null);
    if (onMuscleListClick) onMuscleListClick(muscle);
    else setLocalFocus((prev) => (prev === muscle ? null : muscle));
  };

  const handleMapClick = (slug: BodyHighlighterSlug, muscles: Muscle[]) => {
    if (muscles.length === 0) return; // head and neck aren't tracked
    if (openRow) toggleRow(openRow); // one detail open at a time
    setTapped({ slug, groups: [...new Set(muscles.map((m) => GROUP_OF[m]))] });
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
            onMuscleClick={handleMapClick}
          />
        </div>

        <div className="space-y-3">
          {tapped && (
            <div
              ref={tappedRef}
              className="relative scroll-mb-28 rounded-md bg-surface border border-line p-3 space-y-4"
            >
              {tapped.groups.map((group) => (
                <div key={group}>
                  <div className="text-sm font-medium mb-2 pr-6">{MUSCLE_GROUPS[group].label}</div>
                  <MuscleDetail group={group} logs={logs} />
                </div>
              ))}
              {BACK_SLUGS.has(tapped.slug) && (
                <button
                  onClick={() => setZoomOpen(true)}
                  className="text-xs text-accent hover:underline"
                >
                  See the back up close →
                </button>
              )}
              <button
                onClick={() => setTapped(null)}
                className="!mt-0 absolute top-1 right-1 p-2 text-xs text-faint hover:text-content"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
          )}
          <h3 className="text-sm font-semibold text-muted uppercase tracking-wide">
            Muscle detail
          </h3>
          <MuscleRankingList
            items={rankingItems}
            mode={rankingMode}
            limit={rankingLimit}
            onMuscleClick={toggleRow}
            focusedMuscle={openRow}
            logs={logs}
            incidentalItems={incidentalItems}
          />
        </div>
      </div>

      {/* Zoom modal — overlays everything when a back region is clicked */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setZoomOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Upper back detail view"
        >
          <div
            className="bg-surface rounded-lg shadow-2xl max-w-md w-full p-6"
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
