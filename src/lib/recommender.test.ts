import { describe, it, expect } from 'vitest';
import { recommend, recommendForMuscle } from './recommender';
import { planSession } from './sessionPlan';
import { GYM_SETUPS } from './equipment';
import type { LoggedExercise } from '@/types';

/**
 * Scenario fixtures for the Stage-2 algorithm fixes. These lock the two
 * behaviors the owner flagged so future tuning can't silently regress them.
 */

const PUSH_DAY = ['chest', 'shoulders', 'triceps'] as const;

function log(exerciseId: string, order: number): LoggedExercise {
  return { id: `l${order}`, exerciseId, sessionId: 's1', loggedAt: order };
}

describe('recommender — off-target collateral (upright row on push day)', () => {
  it('prefers a lateral raise over the upright row when filling side delts', () => {
    // Ask directly "what should I do for side delts?" on a push day. Both the
    // upright row (side-delt primary) and lateral raises (side-delt primary)
    // qualify — but the upright row drags in off-target upper traps + biceps
    // and now eats the wrong-region + collateral penalties.
    const recs = recommendForMuscle('side_delts', {
      targetRegions: [...PUSH_DAY],
      logged: [],
      available: GYM_SETUPS.full_gym.equipment,
      weekLogged: [],
      limit: 5,
    });
    const ids = recs.map((r) => r.exercise.id);

    expect(ids).not.toContain('upright_row');
    expect(ids.some((id) => id.includes('lateral_raise'))).toBe(true);
  });

  it('keeps every displayed match score within 0–100 (absolute anchoring + clamp)', () => {
    const recs = recommend({
      targetRegions: [...PUSH_DAY],
      logged: [],
      available: GYM_SETUPS.full_gym.equipment,
      weekLogged: [],
      limit: 8,
    });
    expect(recs.length).toBeGreaterThan(0);
    expect(recs.every((r) => r.matchScore >= 0 && r.matchScore <= 100)).toBe(true);
  });
});

describe('session plan — target muscles need direct work (triceps spillover)', () => {
  const triceps = (logged: LoggedExercise[]) =>
    planSession({
      targetRegions: [...PUSH_DAY],
      logged,
      available: GYM_SETUPS.full_gym.equipment,
    }).groups.find((g) => g.group === 'triceps')!;

  it('keeps targeted triceps OPEN after pressing-only (secondary) work', () => {
    // Four presses give triceps 6 half-counted sets, more than today's 5.
    const tri = triceps([
      log('barbell_bench_press', 1),
      log('incline_barbell_press', 2),
      log('overhead_press', 3),
      log('dumbbell_bench_press', 4),
    ]);
    expect(tri.todaySets).toBeGreaterThan(tri.todayTarget);
    expect(tri.bestActivation).toBe('secondary'); // spillover only
    expect(tri.isDone).toBe(false);
  });

  it('wants an isolation exercise too: presses barely grow the long head', () => {
    const presses = [log('barbell_bench_press', 1), log('close_grip_bench_press', 2)];
    expect(triceps(presses).bestActivation).toBe('primary');
    expect(triceps(presses).isDone).toBe(false);
    expect(triceps([...presses, log('overhead_tricep_extension', 3)]).isDone).toBe(true);
  });
});
