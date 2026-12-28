import { describe, it, expect } from 'vitest';
import { computeStreak, localDateStr } from './streak';

const TODAY = new Date('2026-03-12T00:00:00');

/** Dates trained, given as "days before TODAY". */
function trained(...daysAgo: number[]): Set<string> {
  return new Set(
    daysAgo.map((n) => {
      const d = new Date(TODAY);
      d.setDate(d.getDate() - n);
      return localDateStr(d);
    })
  );
}

describe('computeStreak', () => {
  it('counts past 7 days', () => {
    const twelve = Array.from({ length: 12 }, (_, i) => i);
    expect(computeStreak(trained(...twelve), TODAY)).toBe(12);
  });

  it('still counts a streak that ended yesterday', () => {
    expect(computeStreak(trained(1, 2, 3), TODAY)).toBe(3);
  });

  it('stops at the first missed day', () => {
    expect(computeStreak(trained(0, 1, 3, 4), TODAY)).toBe(2);
  });

  it('is 0 when neither today nor yesterday was trained', () => {
    expect(computeStreak(trained(2, 3), TODAY)).toBe(0);
    expect(computeStreak(new Set(), TODAY)).toBe(0);
  });
});
