'use client';

import { useState } from 'react';
import type { Muscle, ActivationLevel } from '@/types';
import { MUSCLE_LABEL } from '@/data/muscles';
import type { BodyMapMuscleData } from './BodyMap';

/**
 * BACK ZOOM VIEW
 * ==============
 *
 * Detailed posterior upper-back diagram showing 6 individually-fillable
 * muscles that the main body map collapses into 'trapezius' + 'upper-back'
 * + 'back-deltoids':
 *
 *   - Upper traps  (left/right of neck)
 *   - Mid traps    (between scapulae, broad)
 *   - Lower traps  (V descending below mid traps)
 *   - Rhomboids    (overlay between scapulae)
 *   - Lats         (broad wings outside the spine)
 *   - Erectors     (vertical strip down the spine)
 *
 * Each muscle is a single path with its own fill. Color logic identical
 * to the main body map's per-muscle activation→color mapping.
 *
 * Why hand-drawn: react-body-highlighter doesn't have these sub-muscles
 * and no polished free library does. The shapes are deliberately rounded
 * (bezier curves, not polygons) and positioned with rough anatomical
 * accuracy. Not photorealistic; clear and recognizable.
 *
 * Coordinate system: 360×460 viewBox. Body upper torso roughly centered.
 */

// === Color palette (matches BodyMap) ===
const COLOR_NONE = '#1e293b';        // slate-800 — base muscle color
const COLOR_NONE_LIGHT = '#cbd5e1';  // for light mode
const COLOR_TERTIARY = '#3b82f6';
const COLOR_SECONDARY = '#8b5cf6';
const COLOR_PRIMARY = '#ec4899';
const COLOR_COVERED = '#10b981';
const STROKE = 'rgba(15, 23, 42, 0.4)';
const STROKE_DARK = 'rgba(248, 250, 252, 0.15)';

interface BackZoomViewProps {
  data: BodyMapMuscleData[];
  onClose?: () => void;
}

/**
 * Resolve fill color for a given muscle. Tier boundaries match BodyMap:
 *   < 25%   → not-hit gray
 *   25-50%  → violet (moderate)
 *   50-99%  → pink (heavy work, even if not yet "covered")
 *   100%+   → green (covered)
 */
function muscleFill(muscle: Muscle, data: BodyMapMuscleData[]): string {
  const d = data.find((x) => x.muscle === muscle);
  if (!d) return COLOR_NONE;
  if (d.isWellCovered) return COLOR_COVERED;
  const ratio = d.coverageScore / Math.max(0.01, d.threshold);
  if (ratio >= 0.5) return COLOR_PRIMARY;
  if (ratio >= 0.25) return COLOR_SECONDARY;
  if (ratio > 0) return COLOR_TERTIARY;
  return COLOR_NONE;
}

/**
 * Single muscle path component — handles hover state + click. Wrapped
 * here so the SVG below stays readable.
 */
function MusclePath({
  muscle,
  d,
  data,
  onHover,
  isHovered,
}: {
  muscle: Muscle;
  d: string;
  data: BodyMapMuscleData[];
  onHover: (m: Muscle | null) => void;
  isHovered: boolean;
}) {
  return (
    <path
      d={d}
      fill={muscleFill(muscle, data)}
      stroke={STROKE}
      strokeWidth={isHovered ? 2 : 1}
      style={{
        cursor: 'pointer',
        transition: 'stroke-width 150ms, fill 200ms',
        filter: isHovered ? 'brightness(1.15)' : undefined,
      }}
      onMouseEnter={() => onHover(muscle)}
      onMouseLeave={() => onHover(null)}
      data-muscle={muscle}
    />
  );
}

export function BackZoomView({ data, onClose }: BackZoomViewProps) {
  const [hovered, setHovered] = useState<Muscle | null>(null);

  // What to display in the hover/info area below the SVG
  const hoverData = hovered ? data.find((d) => d.muscle === hovered) : null;
  const hoverDescription = (() => {
    if (!hovered) return null;
    if (!hoverData || (hoverData.coverageScore === 0 && !hoverData.isWellCovered)) {
      return 'Not hit yet';
    }
    if (hoverData.isWellCovered) return `Covered ✓ (${hoverData.coverageScore.toFixed(1)} / ${hoverData.threshold.toFixed(1)})`;
    const pct = Math.round((hoverData.coverageScore / hoverData.threshold) * 100);
    return `${pct}% covered (${hoverData.coverageScore.toFixed(1)} / ${hoverData.threshold.toFixed(1)})`;
  })();

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h3 className="text-base font-semibold">Upper back — detail</h3>
        {onClose && (
          <button
            onClick={onClose}
            className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
          >
            ← Back to body
          </button>
        )}
      </div>

      <div className="flex justify-center">
        <svg
          viewBox="0 0 360 460"
          width="320"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Upper back detail view"
          className="select-none"
        >
          {/* Backdrop body silhouette - just the upper torso outline.
              This is decorative; the muscle paths sit inside it. */}
          <path
            d="
              M 130 30
              Q 120 50 122 75
              Q 90 78 70 100
              Q 55 130 60 175
              Q 65 220 80 260
              Q 95 300 110 340
              L 110 380
              Q 120 400 140 405
              L 220 405
              Q 240 400 250 380
              L 250 340
              Q 265 300 280 260
              Q 295 220 300 175
              Q 305 130 290 100
              Q 270 78 238 75
              Q 240 50 230 30
              Q 200 20 180 20
              Q 160 20 130 30
              Z"
            fill="rgba(71, 85, 105, 0.15)"
            stroke={STROKE}
            strokeWidth={1.2}
          />

          {/* Head silhouette (decorative, behind everything) */}
          <ellipse cx="180" cy="-5" rx="38" ry="50" fill="rgba(71, 85, 105, 0.15)" stroke={STROKE} strokeWidth={1} />
          {/* Neck */}
          <path
            d="M 155 30 Q 150 45 152 65 L 208 65 Q 210 45 205 30 Z"
            fill="rgba(71, 85, 105, 0.15)"
            stroke={STROKE}
            strokeWidth={0.8}
          />

          {/* === UPPER TRAPS === */}
          {/* Left upper trap: from base of skull to outer shoulder */}
          <MusclePath
            muscle="upper_traps"
            d="M 152 65 Q 130 75 110 100 Q 105 115 115 130 L 175 110 Q 175 90 170 75 Z"
            data={data}
            onHover={setHovered}
            isHovered={hovered === 'upper_traps'}
          />
          {/* Right upper trap (mirror) */}
          <MusclePath
            muscle="upper_traps"
            d="M 208 65 Q 230 75 250 100 Q 255 115 245 130 L 185 110 Q 185 90 190 75 Z"
            data={data}
            onHover={setHovered}
            isHovered={hovered === 'upper_traps'}
          />

          {/* === MID TRAPS === */}
          {/* Broad diamond between the scapulae */}
          <MusclePath
            muscle="mid_traps"
            d="
              M 115 130 
              Q 130 145 140 165 
              L 220 165 
              Q 230 145 245 130
              L 180 145
              Z"
            data={data}
            onHover={setHovered}
            isHovered={hovered === 'mid_traps'}
          />

          {/* === RHOMBOIDS === */}
          {/* Inset diamond beneath/within mid traps - rendered with reduced
              opacity to visually convey "underneath" */}
          <MusclePath
            muscle="rhomboids"
            d="
              M 145 145
              L 215 145
              L 220 195
              L 140 195
              Z"
            data={data}
            onHover={setHovered}
            isHovered={hovered === 'rhomboids'}
          />

          {/* === LOWER TRAPS === */}
          {/* V-shape descending from below mid traps toward the spine.
              Sits over the upper portion of the lats area. */}
          <MusclePath
            muscle="lower_traps"
            d="
              M 145 195
              L 215 195
              Q 215 215 195 235
              L 180 248
              L 165 235
              Q 145 215 145 195
              Z"
            data={data}
            onHover={setHovered}
            isHovered={hovered === 'lower_traps'}
          />

          {/* === LATS === */}
          {/* Left lat: broad wing from outer mid-traps down to lower torso */}
          <MusclePath
            muscle="lats"
            d="
              M 115 135
              Q 95 165 88 220
              Q 85 270 95 320
              Q 110 335 145 325
              L 145 195
              Q 130 175 130 145
              Z"
            data={data}
            onHover={setHovered}
            isHovered={hovered === 'lats'}
          />
          {/* Right lat (mirror) */}
          <MusclePath
            muscle="lats"
            d="
              M 245 135
              Q 265 165 272 220
              Q 275 270 265 320
              Q 250 335 215 325
              L 215 195
              Q 230 175 230 145
              Z"
            data={data}
            onHover={setHovered}
            isHovered={hovered === 'lats'}
          />

          {/* === SPINAL ERECTORS === */}
          {/* Vertical strip down the center, between the lats */}
          <MusclePath
            muscle="erectors"
            d="
              M 170 195
              L 190 195
              L 192 330
              L 168 330
              Z"
            data={data}
            onHover={setHovered}
            isHovered={hovered === 'erectors'}
          />

          {/* Hip area suggestion (decorative) */}
          <path
            d="M 110 340 Q 130 360 180 365 Q 230 360 250 340 L 250 380 Q 240 400 220 405 L 140 405 Q 120 400 110 380 Z"
            fill="rgba(71, 85, 105, 0.15)"
            stroke={STROKE}
            strokeWidth={0.8}
          />
        </svg>
      </div>

      {/* Hover info — replaces a separate tooltip and stays visible. */}
      <div className="text-center min-h-[48px]">
        {hovered ? (
          <>
            <div className="font-medium text-slate-800 dark:text-slate-200">
              {MUSCLE_LABEL[hovered]}
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400">
              {hoverDescription}
            </div>
          </>
        ) : (
          <div className="text-sm text-slate-400 dark:text-slate-500 italic">
            Hover a muscle for detail
          </div>
        )}
      </div>

      {/* Legend - same palette as main body map */}
      <div className="flex justify-center flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-400">
        {[
          { color: COLOR_NONE, label: 'Not hit' },
          { color: COLOR_TERTIARY, label: '< 25%' },
          { color: COLOR_SECONDARY, label: '25–50%' },
          { color: COLOR_PRIMARY, label: '50%+' },
          { color: COLOR_COVERED, label: 'Covered' },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-3 rounded-sm border border-slate-400/50"
              style={{ background: color }}
            />
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
