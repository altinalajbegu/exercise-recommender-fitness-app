import type { ActivationLevel, Muscle } from '@/types';
import { getExercise } from '@/data/exercises';
import { GROUP_OF, MUSCLE_GROUPS, SET_CREDIT, type MuscleGroup } from './goals';
import { planGroup, planSession, type GroupStatus, type PlanOptions } from './sessionPlan';
import { countGroupSets, countSectionSets, groupLevels, setsOf, strongerOf, type SetLog } from './volume';

/**
 * COVERAGE — what the body map and the muscle list show for a session. Same
 * numbers as the recommender: both read the session plan.
 */
export function sessionCoverage(o: PlanOptions) {
  const { groups: planned, isComplete } = planSession(o);
  // Trained today without being today's job (biceps on a back day).
  const incidental = [...countGroupSets(o.logged).keys()]
    .filter((group) => !planned.some((g) => g.group === group))
    .map((group) => planGroup(group, o));
  const statusOf = new Map<MuscleGroup, GroupStatus>([...planned, ...incidental].map((g) => [g.group, g]));

  const toItem = (g: GroupStatus) => ({
    muscle: MUSCLE_GROUPS[g.group].muscles[0],
    label: MUSCLE_GROUPS[g.group].label,
    region: MUSCLE_GROUPS[g.group].region,
    bestActivation: g.bestActivation,
    coverageScore: g.todaySets,
    threshold: g.todayTarget,
    isWellCovered: g.isDone,
  });

  const touched = new Map<Muscle, ActivationLevel>();
  for (const log of o.logged) {
    for (const { muscle, level } of getExercise(log.exerciseId)?.activations ?? []) {
      touched.set(muscle, strongerOf(touched.get(muscle), level));
    }
  }

  return {
    isComplete,
    rankingItems: planned.map(toItem),
    // No target, so no bar to fill.
    incidentalItems: incidental.map((g) => ({ ...toItem(g), threshold: undefined, isWellCovered: false })),
    // Each muscle is colored by its whole group's sets, like the targets.
    bodyData: [...touched].flatMap(([muscle, bestActivation]) => {
      const status = statusOf.get(GROUP_OF[muscle]);
      if (!status) return []; // only stabilized by today's exercises
      return [{ ...toItem(status), muscle, bestActivation, isInTarget: planned.includes(status) }];
    }),
  };
}

const byDirectness = (a: { level: ActivationLevel }, b: { level: ActivationLevel }) =>
  SET_CREDIT[b.level] - SET_CREDIT[a.level];

/** What trained one group: sets per small muscle, and each exercise with how
 *  directly it hit the group, most direct first. */
export function groupDetail(group: MuscleGroup, logs: SetLog[]) {
  const { muscles } = MUSCLE_GROUPS[group];
  const sectionSets = countSectionSets(logs);
  const exercises = logs.flatMap((log) => {
    const ex = getExercise(log.exerciseId);
    const level = ex && groupLevels(ex).get(group);
    if (!level) return [];
    return [{
      name: ex.name,
      level,
      sets: setsOf(log),
      credit: setsOf(log) * SET_CREDIT[level],
      hits: ex.activations.filter((a) => muscles.includes(a.muscle)).sort(byDirectness),
    }];
  });
  return {
    sections: muscles.map((muscle) => ({ muscle, sets: sectionSets.get(muscle) ?? 0 })),
    exercises: exercises.sort(byDirectness),
  };
}
