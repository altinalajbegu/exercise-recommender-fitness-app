import { describe, it, expect } from 'vitest';
import { recommend, recommendForMuscle } from './recommender';
import { regionCoverage } from './coverage';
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

describe('coverage — target muscles need direct work (triceps spillover)', () => {
  it('keeps targeted triceps OPEN after pressing-only (secondary) work', () => {
    // Two presses give triceps enough SECONDARY score to clear the old LOW
    // threshold (3.0 >= 2.0) — but with no direct work they should stay open.
    const logged = [log('barbell_bench_press', 1), log('incline_barbell_press', 2)];
    const cov = regionCoverage([...PUSH_DAY], logged);
    const tri = cov.find((c) => c.muscle === 'triceps_lateral_head');

    expect(tri).toBeDefined();
    expect(tri!.coverageScore).toBeGreaterThanOrEqual(2.0); // would be "covered" under old rule
    expect(tri!.bestActivation).toBe('secondary'); // spillover only
    expect(tri!.isWellCovered).toBe(false); // ...but not satisfied without direct work
  });

  it('marks targeted triceps COVERED once a direct (primary) exercise is logged', () => {
    const logged = [
      log('barbell_bench_press', 1),
      log('close_grip_bench_press', 2), // triceps PRIMARY — direct work
    ];
    const cov = regionCoverage([...PUSH_DAY], logged);
    const tri = cov.find((c) => c.muscle === 'triceps_lateral_head');

    expect(tri!.bestActivation).toBe('primary');
    expect(tri!.isWellCovered).toBe(true);
  });
});
