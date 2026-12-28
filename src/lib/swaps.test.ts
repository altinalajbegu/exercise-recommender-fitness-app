import { describe, it, expect } from 'vitest';
import { GYM_SETUPS } from './equipment';
import { previewSession, recommend, recommendForMuscle, type RecommenderOptions } from './recommender';
import { planSession } from './sessionPlan';
import { closestSwaps } from './swaps';
import { EXERCISES, getExercise } from '@/data/exercises';
import type { GymSetup, LoggedExercise, MuscleRegion } from '@/types';

const PUSH: MuscleRegion[] = ['chest', 'shoulders', 'triceps'];
const PULL: MuscleRegion[] = ['back', 'biceps'];
const LEGS: MuscleRegion[] = ['legs'];
const GYMS = Object.keys(GYM_SETUPS) as GymSetup[];

let nextId = 0;
const log = (exerciseId: string, sets = 3): LoggedExercise => ({
  id: `l${nextId++}`, exerciseId, sessionId: 'today', loggedAt: nextId, sets,
});
const options = (targetRegions: MuscleRegion[], more: Partial<RecommenderOptions> = {}): RecommenderOptions => ({
  targetRegions, logged: [], available: GYM_SETUPS.full_gym.equipment, experienceLevel: 'intermediate', ...more,
});
const ids = (o: RecommenderOptions) => recommend(o).map((r) => r.exercise.id);
const swapIds = (id: string) => closestSwaps(getExercise(id)!, EXERCISES).map((ex) => ex.id);

describe('big lifts come first because they score best', () => {
  it.each(GYMS)('%s: press; pull-up and row; squat and hinge', (gym) => {
    const patterns = (regions: MuscleRegion[]) =>
      previewSession(options(regions, { available: GYM_SETUPS[gym].equipment })).map((l) => getExercise(l.exerciseId)!.pattern);
    expect(patterns(PUSH)[0]).toBe('horizontal_push');
    expect(patterns(PULL).slice(0, 2).sort()).toEqual(['horizontal_pull', 'vertical_pull']);
    expect(patterns(LEGS).slice(0, 2).sort()).toEqual(['hinge', 'squat']);
  });

  it('a split squat is worth as much per set, so the ones that train both legs at once go first', () => {
    const [squat, hinge, splitSquat] = recommend(options(LEGS));
    expect([squat, hinge, splitSquat].map((r) => r.exercise.id)).toEqual([
      'barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat',
    ]);
    expect(splitSquat.score).toBe(squat.score);
  });

  it('skipping one hides every version of it for today, and the next big lift moves up', () => {
    const skipped = recommend(options(LEGS, { skipped: ['barbell_squat'], limit: 10 }));
    expect(skipped[0].exercise.pattern).toBe('hinge');
    expect(skipped.some((r) => r.exercise.pattern === 'squat')).toBe(false);
  });

  it.each(['growth', 'strength'] as const)('%s: a day still completes when every big lift is skipped', (goal) => {
    for (const gym of GYMS) {
      for (const regions of [PUSH, PULL, LEGS, [...PUSH, ...PULL, ...LEGS]]) {
        const o = options(regions, { goal, available: GYM_SETUPS[gym].equipment });
        const skipped: string[] = [];
        for (let i = 0; i < 5; i++) {
          const [top] = recommend({ ...o, skipped, limit: 1 });
          if (top) skipped.push(top.exercise.id);
        }
        const logged = previewSession({ ...o, skipped });
        expect(planSession({ ...o, skipped, logged }).isComplete).toBe(true);
        expect(logged.some((l) => skipped.includes(l.exerciseId))).toBe(false);
      }
    }
  });
});

describe('the swap list', () => {
  it('never loses a main muscle, or trades a compound for an isolation exercise', () => {
    for (const from of EXERCISES) {
      for (const to of closestSwaps(from, EXERCISES)) {
        const trained = to.activations.filter((a) => a.level !== 'tertiary').map((a) => a.muscle);
        const main = from.activations.filter((a) => a.level === 'primary').map((a) => a.muscle);
        expect(trained, `${from.id} → ${to.id}`).toEqual(expect.arrayContaining(main));
        if (from.type === 'compound') expect(to.type, `${from.id} → ${to.id}`).toBe('compound');
      }
    }
  });

  it('keeps the movement: another press for a press, incline included', () => {
    expect(swapIds('barbell_bench_press')).toEqual([
      'dumbbell_bench_press', 'machine_chest_press', 'leverage_chest_press', 'pushup', 'incline_barbell_press',
    ]);
  });

  it('puts exercises on the same taken station last', () => {
    expect(swapIds('pullup')).toEqual(['lat_pulldown', 'chinup']);
    expect(swapIds('barbell_squat').at(-1)).toBe('front_squat'); // same rack
  });
});

describe('swapping', () => {
  const swaps = { barbell_bench_press: 'dumbbell_bench_press' };

  it('replaces the card in place, keeps its sets and offers the way back', () => {
    const [before] = recommend(options(PUSH));
    const [after] = recommend(options(PUSH, { swaps }));
    expect(after).toMatchObject({ exercise: { id: 'dumbbell_bench_press' }, sets: before.sets });
    expect(after.swappedFrom?.id).toBe('barbell_bench_press');
    expect(after.swaps[0].id).toBe('barbell_bench_press');
    expect(recommendForMuscle('mid_chest', options(PUSH, { swaps }))[0].exercise.id).toBe('dumbbell_bench_press');
  });

  it('shows an exercise once when it is swapped in for another card', () => {
    const list = ids(options(PUSH, { swaps: { barbell_bench_press: 'incline_barbell_press' } }));
    expect(list[0]).toBe('incline_barbell_press');
    expect(new Set(list).size).toBe(list.length);
  });

  it('does not ask for the original once the swap is done', () => {
    for (const goal of ['growth', 'strength'] as const) {
      const o = options(LEGS, { goal, swaps: { barbell_squat: 'leg_press' }, logged: [log('leg_press')] });
      const session = [...ids({ ...o, limit: 10 }), ...previewSession(o).map((l) => l.exerciseId)];
      expect(session, goal).not.toContain('barbell_squat');
    }
  });

  it('only offers what this gym has and what today has not trained yet', () => {
    const available = GYM_SETUPS.dumbbells.equipment;
    for (const { swaps: offered } of recommend(options(PUSH, { available }))) {
      expect(offered.every((ex) => ex.equipment.every((e) => available.includes(e)))).toBe(true);
    }
    const afterFlat = recommend(options(PUSH, { logged: [log('barbell_bench_press')] }));
    const incline = afterFlat.find((r) => r.exercise.id === 'incline_barbell_press')!;
    expect(incline.swaps.map((ex) => ex.id)).toEqual(['incline_dumbbell_press']);
  });
});
