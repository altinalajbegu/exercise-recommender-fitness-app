'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ActivationLevel, Muscle, MuscleRegion } from '@/types';
import {
  MUSCLE_TO_REGIONS,
  REGIONS_TO_MUSCLES,
  type BodyMusclesRegionId,
} from '@/lib/muscleRegionMap';

/**
 * BODY MAP — visual layer
 * ========================
 *
 * Wraps the `body-muscles` npm package. Two big things this component
 * does on top of the library:
 *
 *   1. Maps OUR coverage data (per internal muscle, target/incidental)
 *      to the library's bodyState (per region ID, intensity 0-10).
 *   2. OVERRIDES the library's red/orange/yellow gradient with our
 *      app palette (blue/violet/pink/emerald for target, muted for
 *      incidental) by walking the SVG after each render and setting
 *      `fill` directly. Cleaner than fighting CSS specificity.
 *
 * The library is mounted imperatively (class instance, not React).
 * We manage its lifecycle with refs and effects.
 */

// === Our 4-tier color palette ===
// Same colors as MuscleRankingList for consistency. Pink at 50%+
// is deliberate — the user reads "almost there" as the urgent signal.
const COLOR_TARGET_LOW = '#3b82f6'; // blue (< 25%)
const COLOR_TARGET_MID = '#8b5cf6'; // violet (25-50%)
const COLOR_TARGET_HIGH = '#ec4899'; // pink (50%+)
const COLOR_TARGET_DONE = '#10b981'; // emerald (covered)

// Muted versions for incidental — same hues, lower saturation.
// Reads as "background work" without disappearing.
const COLOR_INCIDENTAL_LOW = '#2c3e5c'; // muted blue
const COLOR_INCIDENTAL_MID = '#3a2f56'; // muted violet
const COLOR_INCIDENTAL_HIGH = '#56293f'; // muted pink
const COLOR_INCIDENTAL_DONE = '#1f4d3e'; // muted emerald

// Default fill for muscles with no activation (gray).
// Library probably renders these in slate/gray already, but we
// override for consistency.
const COLOR_INACTIVE = '#475569';

// We use library intensity values purely as TIERS — what color
// each value maps to is decided by us in the post-render override.
// 1-4 = target tiers (low → high → done)
// 5-8 = incidental tiers
const INTENSITY_TARGET_LOW = 1;
const INTENSITY_TARGET_MID = 2;
const INTENSITY_TARGET_HIGH = 3;
const INTENSITY_TARGET_DONE = 4;
const INTENSITY_INCIDENTAL_LOW = 5;
const INTENSITY_INCIDENTAL_MID = 6;
const INTENSITY_INCIDENTAL_HIGH = 7;
const INTENSITY_INCIDENTAL_DONE = 8;

// Our intensity → fill color lookup. The post-render pass uses this.
const INTENSITY_TO_COLOR: Record<number, string> = {
  [INTENSITY_TARGET_LOW]: COLOR_TARGET_LOW,
  [INTENSITY_TARGET_MID]: COLOR_TARGET_MID,
  [INTENSITY_TARGET_HIGH]: COLOR_TARGET_HIGH,
  [INTENSITY_TARGET_DONE]: COLOR_TARGET_DONE,
  [INTENSITY_INCIDENTAL_LOW]: COLOR_INCIDENTAL_LOW,
  [INTENSITY_INCIDENTAL_MID]: COLOR_INCIDENTAL_MID,
  [INTENSITY_INCIDENTAL_HIGH]: COLOR_INCIDENTAL_HIGH,
  [INTENSITY_INCIDENTAL_DONE]: COLOR_INCIDENTAL_DONE,
};

/** Public-facing data shape. */
export interface BodyMapMuscleData {
  muscle: Muscle;
  region?: MuscleRegion;
  bestActivation?: ActivationLevel;
  coverageScore: number;
  threshold: number;
  isWellCovered: boolean;
  isInTarget?: boolean;
}

interface BodyMapProps {
  data?: BodyMapMuscleData[];
  onMuscleClick?: (regionId: BodyMusclesRegionId, muscles: Muscle[]) => void;
  onMuscleHover?: (muscleSet: Muscle[] | null) => void;
}

type ViewSide = 'FRONT' | 'BACK';

export function BodyMap({ data = [], onMuscleClick, onMuscleHover }: BodyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<unknown>(null);
  const [view, setView] = useState<ViewSide>('FRONT');
  const [error, setError] = useState<string | null>(null);

  // Tracks our region → intensity assignments, so the recolor effect
  // doesn't have to recompute. Keyed by library region ID.
  const intensityByRegion = useMemo(() => buildIntensityMap(data), [data]);

  // Library bodyState (what we feed BodyChart). Same intensity values
  // we use in the recolor pass — keeps both in sync.
  const bodyState = useMemo(() => {
    const out: Record<string, { intensity: number; selected: boolean }> = {};
    intensityByRegion.forEach((intensity, regionId) => {
      out[regionId] = { intensity, selected: false };
    });
    return out;
  }, [intensityByRegion]);

  // Mount / unmount the library
  useEffect(() => {
    let cancelled = false;
    let chart: { update: (opts: unknown) => void; destroy: () => void } | null = null;

    (async () => {
      try {
        const mod = (await import('body-muscles')) as {
          BodyChart: new (
            container: HTMLElement,
            options: unknown
          ) => { update: (opts: unknown) => void; destroy: () => void };
          ViewSide: { FRONT: 'FRONT'; BACK: 'BACK' };
        };
        if (cancelled || !containerRef.current) return;

        chart = new mod.BodyChart(containerRef.current, {
          view: mod.ViewSide.FRONT,
          bodyState,
          enableTransitions: false, // we'll do our own visuals
          onMuscleClick: (id: string) => {
            const muscles = REGIONS_TO_MUSCLES.get(id) ?? [];
            if (muscles.length === 0) {
              // eslint-disable-next-line no-console
              console.warn('[BodyMap] Unmapped region clicked:', id);
            }
            onMuscleClick?.(id, muscles);
          },
          onMuscleHover: (id: string | null) => {
            if (!onMuscleHover) return;
            if (id === null) return onMuscleHover(null);
            const muscles = REGIONS_TO_MUSCLES.get(id) ?? [];
            onMuscleHover(muscles);
          },
        });
        chartRef.current = chart;
        // Initial recolor pass after mount
        applyCustomColors(containerRef.current, intensityByRegion);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('[BodyMap] Failed to load body-muscles library:', err);
        setError(
          err instanceof Error
            ? `Failed to load body map: ${err.message}`
            : 'Failed to load body map'
        );
      }
    })();

    return () => {
      cancelled = true;
      try {
        chart?.destroy();
      } catch {
        // ignore
      }
      chartRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push library state changes + recolor whenever data or view changes
  useEffect(() => {
    const chart = chartRef.current as
      | { update: (opts: unknown) => void }
      | null;
    if (!chart || !containerRef.current) return;
    chart.update({ bodyState, view });
    // The library's update() may async-render. Wait one frame, then
    // walk the SVG and apply our colors. This catches both the
    // initial paint and view-toggle re-renders.
    requestAnimationFrame(() => {
      if (containerRef.current) {
        applyCustomColors(containerRef.current, intensityByRegion);
      }
    });
  }, [bodyState, view, intensityByRegion]);

  if (error) {
    return (
      <div className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* View toggle */}
      <div className="flex justify-center gap-2">
        <button
          onClick={() => setView('FRONT')}
          className={
            'px-3 py-1 text-sm rounded-md ' +
            (view === 'FRONT'
              ? 'bg-blue-500 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700')
          }
        >
          Front
        </button>
        <button
          onClick={() => setView('BACK')}
          className={
            'px-3 py-1 text-sm rounded-md ' +
            (view === 'BACK'
              ? 'bg-blue-500 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700')
          }
        >
          Back
        </button>
      </div>

      <div
        ref={containerRef}
        className="flex justify-center w-full min-h-[420px]"
      />

      <Legend />
    </div>
  );
}

// ============================================================
// COLOR APPLICATION — walk SVG, override fills
// ============================================================

/**
 * After the library renders, find each path with a known data
 * attribute and set its fill to our color. The library uses
 * `data-id` (or similar) to identify each muscle region.
 *
 * Defensive: tries multiple attribute names since I haven't seen
 * the actual rendered DOM. Whichever attribute matches gets used.
 */
function applyCustomColors(
  container: HTMLElement,
  intensityByRegion: Map<string, number>
): void {
  const svg = container.querySelector('svg');
  if (!svg) return;

  // Library probably uses one of these attributes per muscle path
  const candidateAttrs = ['data-id', 'data-muscle-id', 'data-muscle', 'id'];

  // Walk all elements that might carry a muscle ID
  const elements = svg.querySelectorAll<SVGElement>('path, polygon, g');
  let appliedCount = 0;
  let inactiveCount = 0;
  elements.forEach((el) => {
    let regionId: string | null = null;
    for (const attr of candidateAttrs) {
      const val = el.getAttribute(attr);
      if (val) {
        regionId = val;
        break;
      }
    }
    if (!regionId) return;

    const intensity = intensityByRegion.get(regionId);
    const color =
      intensity !== undefined && INTENSITY_TO_COLOR[intensity]
        ? INTENSITY_TO_COLOR[intensity]
        : COLOR_INACTIVE;

    // Set on the element itself
    el.style.fill = color;
    // Also set on any path/polygon descendants — handles the case
    // where a <g> carries the ID but its child paths render the fill.
    const childShapes = el.querySelectorAll<SVGElement>('path, polygon');
    childShapes.forEach((child) => {
      child.style.fill = color;
    });

    if (intensity !== undefined) appliedCount++;
    else inactiveCount++;
  });

  // One-time debug log on initial render — helps verify the recolor
  // pass actually finds elements. Comment out once stable.
  if (appliedCount === 0 && inactiveCount === 0) {
    // eslint-disable-next-line no-console
    console.warn(
      '[BodyMap] applyCustomColors found no muscle elements. SVG may use a different attribute pattern.'
    );
  }
}

// ============================================================
// AGGREGATION — coverage data → region intensity map
// ============================================================

function buildIntensityMap(data: BodyMapMuscleData[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of data) {
    const ratio = m.coverageScore / Math.max(0.01, m.threshold);
    const intensity = mapRatioToIntensity(ratio, m.isWellCovered, m.isInTarget !== false);
    if (intensity === 0) continue;
    const regions = MUSCLE_TO_REGIONS[m.muscle];
    if (!regions) continue;
    for (const regionId of regions) {
      // If a region is hit by multiple internal muscles, take MAX
      // intensity. "Primary mover wins."
      const existing = out.get(regionId);
      if (existing === undefined || existing < intensity) {
        out.set(regionId, intensity);
      }
    }
  }
  return out;
}

function mapRatioToIntensity(
  ratio: number,
  isCovered: boolean,
  isInTarget: boolean
): number {
  if (ratio <= 0) return 0;
  if (isInTarget) {
    if (isCovered) return INTENSITY_TARGET_DONE;
    if (ratio >= 0.5) return INTENSITY_TARGET_HIGH;
    if (ratio >= 0.25) return INTENSITY_TARGET_MID;
    return INTENSITY_TARGET_LOW;
  }
  if (isCovered) return INTENSITY_INCIDENTAL_DONE;
  if (ratio >= 0.5) return INTENSITY_INCIDENTAL_HIGH;
  if (ratio >= 0.25) return INTENSITY_INCIDENTAL_MID;
  return INTENSITY_INCIDENTAL_LOW;
}

// ============================================================
// LEGEND
// ============================================================

function Legend() {
  const items = [
    { color: COLOR_INACTIVE, label: 'Not hit' },
    { color: COLOR_TARGET_LOW, label: '< 25%' },
    { color: COLOR_TARGET_MID, label: '25–50%' },
    { color: COLOR_TARGET_HIGH, label: '50%+' },
    { color: COLOR_TARGET_DONE, label: 'Covered' },
  ];
  return (
    <div className="space-y-1.5">
      <div className="flex justify-center flex-wrap gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
        {items.map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-3 rounded-sm border border-slate-400/30"
              style={{ background: color }}
            />
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="text-xs text-slate-400 dark:text-slate-500 italic text-center">
        Muted colors = incidental work outside today's target
      </div>
    </div>
  );
}
