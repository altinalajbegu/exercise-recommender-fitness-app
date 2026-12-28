import { describe, expect, it } from 'vitest';
import { getExercise } from '@/data/exercises';
import { groupDetail } from './coverage';
import { countGroupSets } from './volume';

describe('groupDetail', () => {
  const logs = [
    { exerciseId: 'barbell_bench_press', sets: 4 },
    { exerciseId: 'barbell_row', sets: 3 },
    { exerciseId: 'tricep_pushdown', sets: 2 },
  ];

  it('lists only exercises that hit the group, most direct first', () => {
    const { exercises } = groupDetail('triceps', logs);
    expect(exercises.map((e) => [e.name, e.level])).toEqual([
      [getExercise('tricep_pushdown')!.name, 'primary'],
      [getExercise('barbell_bench_press')!.name, 'secondary'],
    ]);
  });

  it('adds up to the set count the group shows', () => {
    const total = groupDetail('triceps', logs).exercises.reduce((sum, e) => sum + e.credit, 0);
    expect(total).toBe(countGroupSets(logs).get('triceps'));
  });

  it('keeps small muscles that were not hit, at zero', () => {
    const { sections } = groupDetail('chest', [{ exerciseId: 'barbell_row', sets: 3 }]);
    expect(sections.map((s) => s.sets)).toEqual([0, 0, 0]);
  });
});
