import { describe, it, expect } from 'vitest';
import {
  computeWeeklyGroupVolume,
  classifyVolume,
  REGION_VOLUME_LANDMARKS,
  MUSCLE_VOLUME_LANDMARKS,
} from './coverage';
import { computeWeeklyTrend, trainedWeekAverage } from './trends';
import type { LoggedExercise, TrainingLogEntry } from '@/types';

/**
 * Locks the volume-landmark + trend logic added for the weekly-sets
 * upgrade and the volume-over-time chart, so future tuning can't
 * silently break the math the UI relies on.
 */

function log(exerciseId: string, order: number): LoggedExercise {
  return { id: `l${order}`, exerciseId, sessionId: 's1', loggedAt: order };
}

/** Same, but with an explicit logged set count. */
function logN(exerciseId: string, order: number, sets: number): LoggedExercise {
  return { id: `l${order}`, exerciseId, sessionId: 's1', loggedAt: order, sets };
}

describe('computeWeeklyGroupVolume — direct sets per muscle group', () => {
  it('counts 3 sets per exercise toward each PRIMARY region', () => {
    // bench (mid_chest primary) + incline (upper_chest primary) = two
    // chest-primary lifts → 6 direct chest sets, nothing else direct.
    const vol = computeWeeklyGroupVolume([
      log('barbell_bench_press', 1),
      log('incline_barbell_press', 2),
    ]);
    expect(vol.get('chest')).toBe(6);
    expect(vol.get('triceps')).toBeUndefined(); // pressing triceps is secondary
    expect(vol.get('legs')).toBeUndefined();
  });

  it('does NOT double-count an exercise primary on two heads of one group', () => {
    // A single chest press is 3 chest sets, not 3-per-head.
    const vol = computeWeeklyGroupVolume([log('barbell_bench_press', 1)]);
    expect(vol.get('chest')).toBe(3);
  });

  it('counts duplicates across the week (bench Mon AND Thu = 6 sets)', () => {
    const vol = computeWeeklyGroupVolume([
      log('barbell_bench_press', 1),
      log('barbell_bench_press', 2),
    ]);
    expect(vol.get('chest')).toBe(6);
  });

  it('attributes an isolation to only its own group', () => {
    const vol = computeWeeklyGroupVolume([log('tricep_pushdown', 1)]);
    expect(vol.get('triceps')).toBe(3);
    expect(vol.get('chest')).toBeUndefined();
  });
});

describe('computeWeeklyGroupVolume — honors per-log set counts', () => {
  it('uses the recorded set count instead of the flat default', () => {
    // Heavy 5-set bench + a quick 2-set incline = 7 direct chest sets,
    // not the 6 the old flat-3 assumption produced.
    const vol = computeWeeklyGroupVolume([
      logN('barbell_bench_press', 1, 5),
      logN('incline_barbell_press', 2, 2),
    ]);
    expect(vol.get('chest')).toBe(7);
  });

  it('falls back to 3 when a log predates set tracking', () => {
    // log() has no `sets` — mirrors a pre-v3 record / legacy fixture.
    const vol = computeWeeklyGroupVolume([log('barbell_bench_press', 1)]);
    expect(vol.get('chest')).toBe(3);
  });
});

describe('classifyVolume — landmark zones', () => {
  const chest = REGION_VOLUME_LANDMARKS.chest; // mev 10, mav 18, mrv 22

  it('is "under" below MEV', () => {
    expect(classifyVolume(0, chest)).toBe('under');
    expect(classifyVolume(9, chest)).toBe('under');
  });

  it('is "productive" from MEV through MRV inclusive', () => {
    expect(classifyVolume(10, chest)).toBe('productive'); // exactly MEV
    expect(classifyVolume(18, chest)).toBe('productive'); // MAV
    expect(classifyVolume(22, chest)).toBe('productive'); // exactly MRV
  });

  it('is "over" past MRV', () => {
    expect(classifyVolume(23, chest)).toBe('over');
  });

  it('keeps landmarks ordered mev < mav < mrv for every region', () => {
    for (const lm of Object.values(REGION_VOLUME_LANDMARKS)) {
      expect(lm.mev).toBeLessThan(lm.mav);
      expect(lm.mav).toBeLessThan(lm.mrv);
    }
  });

  it('keeps per-muscle (leg) landmarks ordered mev < mav < mrv', () => {
    const entries = Object.values(MUSCLE_VOLUME_LANDMARKS);
    expect(entries.length).toBeGreaterThan(0);
    for (const lm of entries) {
      expect(lm!.mev).toBeLessThan(lm!.mav);
      expect(lm!.mav).toBeLessThan(lm!.mrv);
    }
  });
});

describe('computeWeeklyTrend — weekly buckets over time', () => {
  // Wed June 17 2026 → current week starts Mon June 15.
  const now = new Date('2026-06-17T12:00:00');
  const entries: TrainingLogEntry[] = [
    { date: '2026-06-15', exerciseId: 'barbell_bench_press' },
    { date: '2026-06-15', exerciseId: 'barbell_bench_press' },
    { date: '2026-06-16', exerciseId: 'barbell_bench_press' },
    { date: '2026-06-08', exerciseId: 'barbell_squat' }, // previous week
  ];

  it('emits exactly `weeks` continuous buckets, current week last', () => {
    const buckets = computeWeeklyTrend(entries, 8, now);
    expect(buckets).toHaveLength(8);
    const last = buckets[buckets.length - 1];
    expect(last.weekStart).toBe('2026-06-15');
    expect(last.isCurrent).toBe(true);
  });

  it('sums total + per-region sets into the right week', () => {
    const buckets = computeWeeklyTrend(entries, 8, now);
    const current = buckets.find((b) => b.weekStart === '2026-06-15')!;
    expect(current.totalSets).toBe(9); // 3 bench logs × 3
    expect(current.byRegion.chest).toBe(9);
    expect(current.byRegion.legs).toBe(0);

    const prev = buckets.find((b) => b.weekStart === '2026-06-08')!;
    expect(prev.totalSets).toBe(3); // 1 squat × 3
    expect(prev.byRegion.legs).toBe(3);
    expect(prev.byRegion.chest).toBe(0);
  });

  it('leaves untrained weeks as zero buckets (gaps are the signal)', () => {
    const buckets = computeWeeklyTrend(entries, 8, now);
    const trained = buckets.filter((b) => b.totalSets > 0);
    expect(trained).toHaveLength(2);
  });

  it('averages only the trained weeks', () => {
    const buckets = computeWeeklyTrend(entries, 8, now);
    expect(trainedWeekAverage(buckets, (b) => b.totalSets)).toBe(6); // (9+3)/2
  });

  it('honors per-log set counts when summing the week', () => {
    const withSets: TrainingLogEntry[] = [
      { date: '2026-06-15', exerciseId: 'barbell_bench_press', sets: 5 },
      { date: '2026-06-16', exerciseId: 'barbell_bench_press', sets: 4 },
    ];
    const buckets = computeWeeklyTrend(withSets, 8, now);
    const current = buckets.find((b) => b.weekStart === '2026-06-15')!;
    expect(current.totalSets).toBe(9); // 5 + 4, not 2×3
    expect(current.byRegion.chest).toBe(9);
  });
});
