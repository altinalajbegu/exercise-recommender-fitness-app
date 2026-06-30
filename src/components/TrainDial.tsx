'use client';

import { motion } from 'motion/react';

/**
 * TRAIN DIAL — the Train-home hub.
 *
 * The ring IS the week: seven discrete arc SEGMENTS (one per day), each
 * colored by that day's own state (trained / today / planned / rest). No
 * sweeping progress arc — each day stands alone, so on Monday only Monday
 * lights up. The center shows today's focus + muscle chips. One component
 * doubles as the dashboard hero and the weekly calendar.
 */

export type DayState = 'trained' | 'today' | 'planned' | 'rest';
export interface DialDay {
  letter: string; // single-letter day label
  state: DayState;
}

interface TrainDialProps {
  focus: string; // "Push", "Rest", etc.
  chips: string[]; // ["CH", "SH", "TR"]
  days: DialDay[]; // 7, week order (Mon..Sun)
}

const SIZE = 300;
const C = SIZE / 2;
const RING_R = 112;
const TICK_R = 138; // day-letter radius
const GAP_DEG = 7; // gap between day segments

function polar(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

function arcPath(r: number, startDeg: number, endDeg: number): string {
  const [x1, y1] = polar(r, startDeg);
  const [x2, y2] = polar(r, endDeg);
  const large = endDeg - startDeg <= 180 ? 0 : 1;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

export function TrainDial({ focus, chips, days }: TrainDialProps) {
  const seg = 360 / days.length;

  return (
    <div className="relative mx-auto" style={{ width: SIZE, maxWidth: '100%' }}>
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="w-full h-auto"
        style={{ overflow: 'visible' }}
      >
        {days.map((d, i) => {
          // Segment arc, centered with Monday (i=0) at the top.
          const start = -90 + i * seg + GAP_DEG / 2;
          const end = -90 + (i + 1) * seg - GAP_DEG / 2;
          const mid = (start + end) / 2;

          const isToday = d.state === 'today';
          const trained = d.state === 'trained';
          const active = isToday || trained;

          const stroke = active
            ? 'rgb(var(--accent))'
            : d.state === 'planned'
            ? 'rgb(var(--surface-muted))'
            : 'rgb(var(--border))';

          const [lx, ly] = polar(TICK_R, mid);

          return (
            <g key={i}>
              <motion.path
                d={arcPath(RING_R, start, end)}
                fill="none"
                stroke={stroke}
                strokeWidth={isToday ? 8 : 6}
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: active ? 1 : 0.6 }}
                transition={{ delay: 0.04 * i, type: 'spring', stiffness: 140, damping: 24 }}
              />
              {/* Pulsing marker on today's segment */}
              {isToday && (
                <motion.circle
                  cx={polar(RING_R, mid)[0]}
                  cy={polar(RING_R, mid)[1]}
                  r={4.5}
                  fill="rgb(var(--accent))"
                  initial={{ scale: 0 }}
                  animate={{ scale: [1, 1.5, 1] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                />
              )}
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={isToday ? 15 : 12}
                fontWeight={isToday ? 800 : 500}
                fill={
                  isToday
                    ? 'rgb(var(--accent))'
                    : trained
                    ? 'rgb(var(--text))'
                    : 'rgb(var(--text-faint))'
                }
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {d.letter}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Center content overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-10">
        <div className="font-mono text-[10px] uppercase tracking-label text-faint mb-1">
          Today
        </div>
        <motion.div
          key={focus}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="font-display text-4xl font-black leading-none tracking-tight"
        >
          {focus}
        </motion.div>
        {chips.length > 0 && (
          <div className="flex items-center justify-center gap-1.5 mt-3">
            {chips.map((c) => (
              <span
                key={c}
                className="font-mono text-[10px] font-semibold tracking-label text-muted bg-surface-muted rounded-md px-2 py-1"
              >
                {c}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
