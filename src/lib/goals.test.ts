import { describe, it, expect } from 'vitest';
import {
  ALL_GROUPS,
  ALL_MAIN_LIFTS,
  extraGroups,
  GOALS,
  growthValue,
  MAIN_LIFTS,
  MUSCLE_GROUPS,
  strengthValue,
  targetGroups,
} from './goals';
import { getExercise } from '@/data/exercises';
import { MUSCLE_REGION } from '@/data/muscles';
import type { Muscle } from '@/types';

/** Guards the rules file: an edit there that breaks one of these is a typo,
 *  not a tuning choice. */

describe('muscle groups', () => {
  it('puts every muscle in exactly one group, in its own body region', () => {
    const grouped = ALL_GROUPS.flatMap((g) => MUSCLE_GROUPS[g].muscles);
    expect([...grouped].sort()).toEqual((Object.keys(MUSCLE_REGION) as Muscle[]).sort());
    for (const g of ALL_GROUPS) {
      for (const m of MUSCLE_GROUPS[g].muscles) expect(MUSCLE_REGION[m], m).toBe(MUSCLE_GROUPS[g].region);
    }
  });

  it('gives front delts a target only when chest isn’t trained that day, and an extra when it is', () => {
    expect(targetGroups(['shoulders'])).toEqual(['side_delts', 'rear_delts', 'front_delts']);
    expect(extraGroups(['shoulders'], 'growth')).toEqual([]);
    expect(targetGroups(['chest', 'shoulders'])).toEqual(['chest', 'side_delts', 'rear_delts']);
    expect(extraGroups(['chest', 'shoulders'], 'growth')).toEqual(['front_delts']);
    expect(extraGroups(['chest', 'shoulders'], 'strength')).toEqual([]); // a main lift there
    expect(extraGroups(['chest'], 'growth')).toEqual([]);
  });

  it('still plans a day picked only for muscles without a target', () => {
    expect(targetGroups(['forearms'])).toEqual(['forearms']);
    expect(targetGroups(['core'])).toEqual(['abs']);
  });
});

describe('what the next set is worth', () => {
  const gain = (value: (sets: number) => number, sets: number) => value(sets + 1) - value(sets);

  it('keeps shrinking but never stops for growth: no cutoff at 10 sets', () => {
    const gains = Array.from({ length: 25 }, (_, sets) => gain(growthValue, sets));
    for (let i = 1; i < gains.length; i++) expect(gains[i]).toBeLessThan(gains[i - 1]);
    expect(gains.at(-1)).toBeGreaterThan(0);
  });

  it('is nearly used up after about 5 sets for strength, but not for growth', () => {
    const shareLeft = (value: (sets: number) => number) => gain(value, 5) / gain(value, 0);
    expect(shareLeft(strengthValue)).toBeLessThan(0.1);
    expect(shareLeft(growthValue)).toBeGreaterThan(0.2);
  });
});

it('every main lift points at real exercises in its region', () => {
  for (const lift of ALL_MAIN_LIFTS) {
    const { region, exerciseIds } = MAIN_LIFTS[lift];
    for (const id of exerciseIds) {
      const primaries = getExercise(id)?.activations.filter((a) => a.level === 'primary') ?? [];
      expect(primaries.some((a) => MUSCLE_REGION[a.muscle] === region), id).toBe(true);
    }
  }
});

it('ranges are the right way round', () => {
  for (const { group, mainLift } of Object.values(GOALS)) {
    expect(group.min).toBeLessThan(group.max);
    if (mainLift) expect(mainLift.min).toBeLessThan(mainLift.max);
  }
});
