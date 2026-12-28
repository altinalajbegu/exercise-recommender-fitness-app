import type { ActivationLevel, Muscle } from '@/types';
import { getExercise } from '@/data/exercises';
import { GROUP_OF, MUSCLE_GROUPS, type MuscleGroup } from './goals';
import { planGroup, planSession, type GroupStatus, type PlanOptions } from './sessionPlan';
import { countGroupSets, strongerOf } from './volume';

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
