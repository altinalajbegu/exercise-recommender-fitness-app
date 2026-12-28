import { describe, it, expect } from 'vitest';
import { sessionCoverage } from './coverage';
import { GYM_SETUPS } from './equipment';
import { GOALS, mainLiftOf, targetGroups } from './goals';
import { previewSession, recommend, recommendForMuscle } from './recommender';
import { defaultRepsFor, repsToLog, suggestedSchemeFor } from './schemes';
import { isNewMovement, planSession, type PlanOptions } from './sessionPlan';
import { countGroupSets, countLiftSets } from './volume';
import { getExercise } from '@/data/exercises';
import type { ExperienceLevel, GymSetup, LoggedExercise, MuscleRegion, TrainingGoal } from '@/types';

/**
 * Set counting in the plan and the picks: how many sets you do has to change
 * what comes next, every session has to be finishable, and each goal has to
 * land in its weekly range.
 */

const PUSH: MuscleRegion[] = ['chest', 'shoulders', 'triceps'];
const PULL: MuscleRegion[] = ['back', 'biceps'];
const LEGS: MuscleRegion[] = ['legs'];
const FULL_BODY: MuscleRegion[] = [...PUSH, ...PULL, ...LEGS];

let nextId = 0;
const log = (exerciseId: string, sets = 3, sessionId = 'today'): LoggedExercise => ({
  id: `l${nextId++}`,
  exerciseId,
  sessionId,
  loggedAt: nextId,
  sets,
});

const options = (targetRegions: MuscleRegion[], more: Partial<PlanOptions> = {}): PlanOptions => ({
  targetRegions,
  logged: [],
  available: GYM_SETUPS.full_gym.equipment,
  experienceLevel: 'intermediate',
  ...more,
});
const statusOf = (group: string, o: PlanOptions) => planSession(o).groups.find((g) => g.group === group)!;
const ids = (o: PlanOptions) => recommend(o).map((r) => r.exercise.id);

/** Follows the app through a week; returns one list of logs per day. */
function trainWeek(week: MuscleRegion[][], more: Partial<PlanOptions> = {}) {
  const sessions: LoggedExercise[][] = [];
  week.forEach((regions, day) => {
    const session = previewSession(options(regions, { ...more, weekLogged: sessions.flat() }));
    sessions.push(session.map((l, i) => ({ ...l, id: `d${day}_${i}`, sessionId: `day${day}` })));
  });
  return sessions;
}

describe('the sets you log change what comes next', () => {
  const afterPresses = (sets: number) =>
    options(PUSH, { logged: [log('barbell_bench_press', sets), log('incline_barbell_press', sets)] });

  it('1, 3 and 5 sets of a press give three different answers', () => {
    const next = (sets: number) => {
      const [top] = recommend(options(PUSH, { logged: [log('barbell_bench_press', sets)] }));
      return `${top.exercise.id} × ${top.sets}`;
    };
    expect([1, 3, 5].map(next)).toEqual([
      'incline_barbell_press × 4',
      'incline_barbell_press × 3',
      'dumbbell_lateral_raise × 5', // chest is done
    ]);
  });

  it('1, 3 and 5 sets of two presses count differently for chest and triceps', () => {
    const chestIsOpen = (sets: number) => !statusOf('chest', afterPresses(sets)).isDone;
    expect([1, 3, 5].map(chestIsOpen)).toEqual([true, false, false]);
    expect(ids(afterPresses(1))).not.toEqual(ids(afterPresses(3)));

    // 5 sets of each press leave triceps closer to done than 3 do.
    const tricepsSets = (sets: number) => statusOf('triceps', afterPresses(sets)).todaySets;
    expect([1, 3, 5].map(tricepsSets)).toEqual([1, 3, 5]);
  });

  it('asks for more sets of what you did when nothing new trains the muscle', () => {
    const [top] = recommendForMuscle(
      'calves',
      options(LEGS, { logged: [log('dumbbell_calf_raise', 2)], available: GYM_SETUPS.home_gym.equipment })
    );
    expect(top.exercise.id).toBe('dumbbell_calf_raise');
    expect(top.sets).toBe(3);
    expect(top.reasons[0]).toContain('3 more sets of this to finish calves');
  });
});

describe('targets are per muscle group', () => {
  it('chest is done after 6 pressing sets, without 10 more for each section', () => {
    const o = options(PUSH, { logged: [log('barbell_bench_press'), log('incline_barbell_press')] });
    expect(statusOf('chest', o)).toMatchObject({ todaySets: 6, todayTarget: 5, isDone: true });
  });

  it('splits the week over the days your split trains it', () => {
    const target = (chest: number) => statusOf('chest', options(PUSH, { sessionsPerWeek: { chest } })).todayTarget;
    expect([1, 2, 3].map(target)).toEqual([10, 5, 3]);
  });

  it('catches up when an earlier day fell short', () => {
    const weekLogged = [log('barbell_bench_press', 3, 'monday')];
    expect(statusOf('chest', options(PUSH, { weekLogged })).todayTarget).toBe(7);
  });

  it('gives small muscles only what the week still misses', () => {
    const weekLogged = [log('reverse_pec_deck', 5, 'monday'), log('barbell_row', 4, 'tuesday')];
    expect(statusOf('rear_delts', options(PUSH, { weekLogged }))).toMatchObject({ weekSets: 7, todayTarget: 3 });
  });

  it('asks nothing of a muscle that is already at the weekly maximum', () => {
    const weekLogged = [log('barbell_bench_press', 18, 'monday')];
    expect(statusOf('chest', options(PUSH, { weekLogged }))).toMatchObject({ todayTarget: 0, isDone: true });
  });

  it('asks nothing of a small muscle that had its week in two direct days', () => {
    const weekLogged = [log('dumbbell_lateral_raise', 5, 'monday'), log('cable_lateral_raise', 5, 'wednesday')];
    const o = options(FULL_BODY, { weekLogged, sessionsPerWeek: { shoulders: 3 } });
    expect(statusOf('side_delts', o)).toMatchObject({ todayTarget: 0, isDone: true });
  });

  it.each(
    (Object.keys(GOALS) as TrainingGoal[]).flatMap((goal) => [
      { goal, split: 'push/pull/legs twice', week: [PUSH, PULL, LEGS, PUSH, PULL, LEGS] },
      { goal, split: 'upper/lower twice', week: [[...PUSH, ...PULL], LEGS, [...PUSH, ...PULL], LEGS] },
    ])
  )('a week of finished sessions lands every muscle in its range: $goal, $split', ({ goal, week }) => {
    const sets = countGroupSets(trainWeek(week, { goal }).flat());
    const { min, max } = GOALS[goal].group;
    for (const group of targetGroups(FULL_BODY)) {
      expect(sets.get(group), group).toBeGreaterThanOrEqual(min);
      expect(sets.get(group), group).toBeLessThanOrEqual(max);
    }
  });

  it('gives a small muscle its sets in one stop and never leaves one set over', () => {
    const o = options(LEGS);
    const logged = previewSession(o);
    const calves = logged.filter((l) => getExercise(l.exerciseId)!.activations.some((a) => a.muscle === 'calves' && a.level === 'primary'));
    expect(calves.map((l) => l.sets)).toEqual([5]);
    for (const g of planSession({ ...o, logged }).groups) expect(g.todaySets, g.group).toBeGreaterThanOrEqual(g.todayTarget);
  });

  it('the muscle list and body map show the same numbers', () => {
    const { rankingItems, bodyData, incidentalItems } = sessionCoverage(
      options(['back'], { logged: [log('barbell_row')] })
    );
    expect(rankingItems.map((i) => [i.label, i.coverageScore, i.threshold])).toEqual([['Back', 3, 5]]);
    expect(bodyData.find((d) => d.muscle === 'lats')).toMatchObject({ coverageScore: 3, isInTarget: true });
    expect(incidentalItems.find((i) => i.label === 'Biceps')).toMatchObject({ coverageScore: 1.5, threshold: undefined });
  });
});

describe('every session can reach "Session complete"', () => {
  const setups = (Object.keys(GYM_SETUPS) as GymSetup[]).flatMap((gym) =>
    (['beginner', 'intermediate', 'advanced'] as ExperienceLevel[]).flatMap((experienceLevel) =>
      (Object.keys(GOALS) as TrainingGoal[]).map((goal) => ({ gym, experienceLevel, goal }))
    )
  );
  const days = [
    PUSH, PULL, LEGS, FULL_BODY, [...LEGS, 'core'], ['biceps', 'triceps'], ['chest', 'back'],
    ['chest'], ['back'], ['shoulders'], ['forearms'], ['core'],
  ] as MuscleRegion[][];

  it.each(setups)('$goal, $gym, $experienceLevel', ({ gym, experienceLevel, goal }) => {
    for (const regions of days) {
      const o = options(regions, { available: GYM_SETUPS[gym].equipment, experienceLevel, goal });
      const session = previewSession(o);
      expect(planSession({ ...o, logged: session }).isComplete, regions.join()).toBe(true);
      expect(session.length, regions.join()).toBeLessThanOrEqual(12);

      // However few or many sets you log, there's always a next step until it is.
      for (const setsAt of [() => 1, (i: number) => (i % 2 ? 6 : 1), (i: number) => 1 + ((i * 7) % 5)]) {
        const logged: LoggedExercise[] = [];
        while (!planSession({ ...o, logged }).isComplete) {
          const [top] = recommend({ ...o, logged, limit: 1 });
          expect(top, `stuck on ${regions} after ${logged.map((l) => l.exerciseId)}`).toBeDefined();
          logged.push(log(top.exercise.id, setsAt(logged.length)));
          expect(logged.length).toBeLessThan(100);
        }
      }
    }
  });

  it('afterwards offers optional extras: new movements, for muscles under the weekly maximum', () => {
    const o = options(PUSH);
    const logged = previewSession(o);
    const extras = recommend({ ...o, logged });
    expect(extras.length).toBeGreaterThan(0);
    expect(extras.every((r) => isNewMovement(r.exercise, logged))).toBe(true);

    const weekLogged = [log('barbell_bench_press', GOALS.growth.group.max, 'monday')];
    const chestOnly = recommend({ ...o, targetRegions: ['chest'], logged: [log('incline_barbell_press')], weekLogged });
    expect(chestOnly).toEqual([]);
  });

  it.each(Object.keys(GYM_SETUPS) as GymSetup[])('a growth push day ends with an overhead press as an extra: %s', (gym) => {
    const o = options(PUSH, { available: GYM_SETUPS[gym].equipment });
    const frontDeltWork = (exerciseIds: string[]) =>
      exerciseIds.filter((id) => getExercise(id)!.activations.some((a) => a.muscle === 'front_delts' && a.level === 'primary'));

    const logged = previewSession(o);
    expect(frontDeltWork(logged.map((l) => l.exerciseId))).toEqual([]); // not required

    const extras = recommend({ ...o, logged, limit: 3 });
    expect(mainLiftOf(extras[0].exercise.id)).toBe('overhead');
    expect(frontDeltWork(extras.map((r) => r.exercise.id))).toHaveLength(1);

    const pressed = { ...o, logged: [...logged, log(extras[0].exercise.id, extras[0].sets)] };
    expect(planSession(pressed).isComplete).toBe(true);
    expect(frontDeltWork(ids(pressed))).toEqual([]); // once is enough

    // It comes back on the week's second push day, even with a single version.
    const again = { ...o, weekLogged: pressed.logged.map((l) => ({ ...l, id: `mon_${l.id}`, sessionId: 'monday' })) };
    const nextExtras = recommend({ ...again, logged: previewSession(again), limit: 3 });
    expect(frontDeltWork(nextExtras.map((r) => r.exercise.id))).toHaveLength(1);
  });

  it('the overhead press extra doesn’t move other presses up the list', () => {
    const o = options([...PUSH, ...PULL]);
    const [press, next] = ids({ ...o, logged: previewSession(o) });
    expect(mainLiftOf(press)).toBe('overhead');
    expect(getExercise(next)!.pattern).toBe('horizontal_pull');
  });
});

describe('strength goal', () => {
  const goal = 'strength';

  it('gives every main lift 4–6 sets a week, over two days', () => {
    const sessions = trainWeek([PUSH, PULL, LEGS, PUSH, PULL, LEGS], { goal });
    const weekly = countLiftSets(sessions.flat());
    expect([...weekly.keys()].sort()).toEqual(['bench', 'hinge', 'overhead', 'pullup', 'row', 'squat']);
    for (const [lift, sets] of weekly) {
      expect(sets, lift).toBeGreaterThanOrEqual(4);
      expect(sets, lift).toBeLessThanOrEqual(6);
      expect(sessions.filter((s) => countLiftSets(s).has(lift)).length, lift).toBe(2);
    }
  });

  it('repeats this week’s main lifts instead of marking them down', () => {
    const [monday] = trainWeek([PUSH], { goal });
    const thursday = ids(options(PUSH, { goal, weekLogged: monday })).slice(0, 2);
    expect(thursday).toEqual(['overhead_press', 'barbell_bench_press']); // the other one goes first
  });

  it('asks for the rest of a main lift you cut short', () => {
    const next = (regions: MuscleRegion[], ...logged: LoggedExercise[]) => {
      const [top] = recommend(options(regions, { goal, logged }));
      return `${top.exercise.id} × ${top.sets}`;
    };
    expect(next(PUSH, log('barbell_bench_press', 1))).toBe('barbell_bench_press × 2');
    expect(next(PUSH, log('barbell_bench_press', 3))).toBe('overhead_press × 2');
    // A deadlift only while you're still at it.
    expect(next(LEGS, log('deadlift', 1))).toBe('deadlift × 2');
    expect(next(LEGS, log('deadlift', 1), log('barbell_squat', 2))).not.toContain('deadlift');
  });

  it('puts main lifts first and heavy, and only ever opens with a deadlift', () => {
    expect(ids(options(PUSH, { goal })).slice(0, 2)).toEqual(['barbell_bench_press', 'overhead_press']);
    // Squat goes first here, so the hinge is an RDL.
    expect(ids(options(LEGS, { goal })).slice(0, 2)).toEqual(['barbell_squat', 'romanian_deadlift']);
    const weekLogged = [log('barbell_squat', 3, 'monday')];
    expect(ids(options(LEGS, { goal, weekLogged })).slice(0, 2)).toEqual(['deadlift', 'barbell_squat']);

    expect(suggestedSchemeFor(getExercise('barbell_bench_press')!, 'strength').reps).toBe('3-5');
    expect(suggestedSchemeFor(getExercise('barbell_bench_press')!, 'growth').reps).toBe('6-10');
  });
});

it('pre-fills last time’s reps unless the goal changed since', () => {
  const bench = getExercise('barbell_bench_press')!;
  const growth = suggestedSchemeFor(bench, 'growth');
  const strength = suggestedSchemeFor(bench, 'strength');
  expect(repsToLog(growth, 12)).toBe(12); // a habit just outside 6-10
  expect(repsToLog(strength, 8)).toBe(defaultRepsFor(strength));
  expect(repsToLog(growth, 4)).toBe(defaultRepsFor(growth));
  expect(repsToLog(growth)).toBe(defaultRepsFor(growth));
});
