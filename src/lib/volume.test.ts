import { describe, it, expect } from 'vitest';
import { countGroupSets, countLiftSets, countSectionSets, zoneOf, type SetLog } from './volume';
import { computeWeeklyTrend, trainedWeekAverage } from './trends';
import type { TrainingLogEntry } from '@/types';

/**
 * Locks the set counting that the recommender and every chart share, and the
 * weekly buckets of the volume trend.
 */

const log = (exerciseId: string, sets?: number): SetLog => ({ exerciseId, sets });

describe('countGroupSets', () => {
  it('counts a set 1 for the muscle it mainly trains and 0.5 for one it assists', () => {
    const sets = countGroupSets([log('barbell_bench_press', 3)]);
    expect(sets.get('chest')).toBe(3);
    expect(sets.get('triceps')).toBe(1.5);
    expect(sets.get('front_delts')).toBe(1.5);
    expect(sets.has('quads')).toBe(false);
  });

  it('counts a set once per group, however many of its sections it hits', () => {
    // Bench trains mid, upper and lower chest. That's 4 chest sets, not 8.
    expect(countGroupSets([log('barbell_bench_press', 4)]).get('chest')).toBe(4);
    // Lats, mid traps and rhomboids are all "back".
    expect(countGroupSets([log('barbell_row', 4)]).get('back')).toBe(4);
  });

  it('adds up repeats across the week, using the sets really done', () => {
    const sets = countGroupSets([
      log('barbell_bench_press', 5),
      log('incline_barbell_press', 2),
      log('barbell_bench_press', 1),
    ]);
    expect(sets.get('chest')).toBe(8);
  });

  it('assumes 3 sets for logs from before sets were recorded', () => {
    expect(countGroupSets([log('barbell_bench_press')]).get('chest')).toBe(3);
  });

  it('ignores exercises that no longer exist', () => {
    expect(countGroupSets([log('deleted_exercise', 3)]).size).toBe(0);
  });
});

it('countSectionSets shows how a group’s sets are spread', () => {
  const sets = countSectionSets([log('barbell_bench_press', 3), log('incline_barbell_press', 3)]);
  expect(sets.get('mid_chest')).toBeGreaterThan(0);
  expect(sets.get('upper_chest')).toBeGreaterThan(sets.get('lower_chest') ?? 0);
});

it('countLiftSets counts every version of a main lift together', () => {
  const sets = countLiftSets([log('deadlift', 3), log('romanian_deadlift', 2), log('leg_press', 4)]);
  expect(sets.get('hinge')).toBe(5);
  expect(sets.has('squat')).toBe(false); // a leg press isn't a squat
});

it('zoneOf includes both ends of the range', () => {
  const range = { min: 10, max: 18 };
  expect([9.5, 10, 18, 18.5].map((sets) => zoneOf(sets, range))).toEqual(['below', 'in', 'in', 'above']);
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

  it('sums total + per-group sets into the right week', () => {
    const buckets = computeWeeklyTrend(entries, 8, now);
    const current = buckets.find((b) => b.weekStart === '2026-06-15')!;
    expect(current.totalSets).toBe(9); // 3 bench logs × 3
    expect(current.groupSets.get('chest')).toBe(9);
    expect(current.groupSets.get('triceps')).toBe(4.5); // half credit
    expect(current.groupSets.has('quads')).toBe(false);

    const prev = buckets.find((b) => b.weekStart === '2026-06-08')!;
    expect(prev.totalSets).toBe(3); // 1 squat × 3
    expect(prev.groupSets.get('quads')).toBe(3);
    expect(prev.groupSets.has('chest')).toBe(false);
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
    expect(current.groupSets.get('chest')).toBe(9);
  });
});
