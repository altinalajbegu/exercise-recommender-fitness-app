import { describe, it, expect } from 'vitest';
import { recommend } from './recommender';
import { GYM_SETUPS } from './equipment';
import { getExercise } from '@/data/exercises';
import { MUSCLE_REGION } from '@/data/muscles';
import type { ExperienceLevel, GymSetup, LoggedExercise, MuscleRegion } from '@/types';

/**
 * RECOMMENDATION SCORECARD
 *
 * Simulates whole sessions the way the app is used: take the #1 pick,
 * log it, re-rank, repeat. Each expectation is a coaching judgement about
 * the resulting session, independent of how the scorer works internally.
 *
 * `it.fails` = known gap. Vitest reports it as passing while the gap
 * exists and FAILS once it's fixed, so a fix forces flipping it to `it`.
 */

function simulate(
  regions: MuscleRegion[],
  gym: GymSetup = 'full_gym',
  experience: ExperienceLevel = 'intermediate',
  n = 6
): string[] {
  const logged: LoggedExercise[] = [];
  for (let i = 0; i < n; i++) {
    const [top] = recommend({
      targetRegions: regions,
      logged,
      weekLogged: logged,
      available: GYM_SETUPS[gym].equipment,
      experienceLevel: experience,
      limit: 1,
    });
    if (!top) break;
    logged.push({ id: `l${i}`, exerciseId: top.exercise.id, sessionId: 's', loggedAt: i, sets: 3 });
  }
  return logged.map((l) => l.exerciseId);
}

const ex = (id: string) => getExercise(id)!;
const primaryRegions = (id: string) =>
  new Set(ex(id).activations.filter((a) => a.level === 'primary').map((a) => MUSCLE_REGION[a.muscle]));
const isCoreWork = (id: string) => [...primaryRegions(id)].every((r) => r === 'core');
const isCompound = (id: string) => ex(id).type === 'compound';
const pattern = (id: string) => ex(id).pattern;
const TRAP_ISOLATION = new Set(['shrug', 'kelso_shrug', 'upright_row']);

const PUSH: MuscleRegion[] = ['chest', 'shoulders', 'triceps'];
const PULL: MuscleRegion[] = ['back', 'biceps'];
const LEGS: MuscleRegion[] = ['legs'];
const LEGS_CORE: MuscleRegion[] = ['legs', 'core'];

describe('scorecard — hard rules', () => {
  it('home gym never suggests machines or cables', () => {
    for (const regions of [PUSH, PULL, LEGS]) {
      for (const id of simulate(regions, 'home_gym')) {
        expect(ex(id).equipment.every((e) => GYM_SETUPS.home_gym.equipment.includes(e))).toBe(true);
      }
    }
  });

  it('beginner never gets an advanced lift', () => {
    for (const regions of [PUSH, PULL, LEGS, LEGS_CORE]) {
      for (const id of simulate(regions, 'full_gym', 'beginner')) {
        expect(ex(id).difficulty).not.toBe('advanced');
      }
    }
  });
});

describe('scorecard — session quality', () => {
  it('push day opens with two compounds', () => {
    const s = simulate(PUSH);
    expect(isCompound(s[0]) && isCompound(s[1])).toBe(true);
  });

  it('shoulder day includes a lateral raise', () => {
    expect(simulate(['shoulders'], 'full_gym', 'intermediate', 4).some((id) => id.includes('lateral_raise'))).toBe(true);
  });

  it('legs-after-squat picks a hinge next', () => {
    const [next] = recommend({
      targetRegions: LEGS,
      logged: [{ id: 'l0', exerciseId: 'barbell_squat', sessionId: 's', loggedAt: 0, sets: 3 }],
      available: GYM_SETUPS.full_gym.equipment,
      limit: 1,
    });
    expect(pattern(next.exercise.id)).toBe('hinge');
  });

  it.fails('pull day has a vertical pull in the first three', () => {
    expect(simulate(PULL).slice(0, 3).some((id) => pattern(id) === 'vertical_pull')).toBe(true);
  });

  it.fails('pull day has at most one trap isolation (shrug / kelso / upright row)', () => {
    expect(simulate(PULL).filter((id) => TRAP_ISOLATION.has(id)).length).toBeLessThanOrEqual(1);
  });

  it.fails('legs+core day saves core work for after the first three', () => {
    for (const gym of ['full_gym', 'home_gym'] as const) {
      expect(simulate(LEGS_CORE, gym).slice(0, 3).some(isCoreWork)).toBe(false);
    }
  });

  it.fails('leg day opens with three compounds', () => {
    expect(simulate(LEGS).slice(0, 3).every(isCompound)).toBe(true);
  });

  it.fails('a session never repeats the same movement (e.g. RDL then DB RDL)', () => {
    for (const [regions, gym] of [[LEGS, 'home_gym'], [PUSH, 'full_gym'], [PULL, 'dumbbells']] as const) {
      const s = simulate([...regions], gym);
      const altHit = s.some((a, i) => s.slice(i + 1).some((b) => ex(a).alternativeIds.includes(b) || ex(b).alternativeIds.includes(a)));
      expect(altHit).toBe(false);
    }
  });
});

describe('scorecard — exercise database gaps', () => {
  it.fails('forearms day leads with a forearm exercise', () => {
    const [first] = simulate(['forearms'], 'full_gym', 'intermediate', 1);
    expect(primaryRegions(first).has('forearms')).toBe(true);
  });

  it.fails('home-gym beginner gets a bilateral squat on leg day', () => {
    expect(simulate(LEGS, 'home_gym', 'beginner').some((id) => pattern(id) === 'squat')).toBe(true);
  });
});
