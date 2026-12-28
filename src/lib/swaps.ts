import type { Equipment, Exercise } from '@/types';
import { SET_CREDIT } from './goals';
import { groupLevels } from './volume';

/**
 * SWAPS — what to do instead when a machine is taken.
 *
 * Worked out from each exercise's muscles and movement, not from a typed
 * list: 40 of the 162 swaps in the old list lost a main muscle.
 */

/** Below this, a swap trains too little of the same thing. A judgment call:
 *  it keeps incline for flat bench (0.63) and drops an RDL for deadlifts. */
const MIN_SIMILARITY = 0.5;
const MAX_SWAPS = 5;

/** A gym usually has one or two of these, so if it's taken, another exercise
 *  on it is no help. Plain 'machine' is a different machine per exercise. */
const STATIONS: ReadonlySet<Equipment> = new Set<Equipment>([
  'squat_rack', 'cable', 'smith_machine', 'pullup_bar', 'dip_bars', 'leg_press',
  'hack_squat', 'lat_pulldown', 'seated_row', 't_bar', 'landmine',
  'preacher_bench', 'hyperextension_bench', 'glute_ham_developer',
]);

/** Set credit two exercises share ÷ all they give: 1 = the same muscles. */
export function similarity(a: Exercise, b: Exercise): number {
  const credits = [a, b].map((ex) => new Map(ex.activations.map((x) => [x.muscle, SET_CREDIT[x.level]])));
  let shared = 0;
  let all = 0;
  for (const muscle of new Set(credits.flatMap((c) => [...c.keys()]))) {
    const [x, y] = credits.map((c) => c.get(muscle) ?? 0);
    shared += Math.min(x, y);
    all += Math.max(x, y);
  }
  return all === 0 ? 0 : shared / all;
}

/** Trains every main muscle of the original, at least one group as directly,
 *  and never replaces a compound with an isolation exercise. */
function isSwap(from: Exercise, to: Exercise): boolean {
  const mainMuscles = from.activations.filter((a) => a.level === 'primary');
  const toLevels = groupLevels(to);
  return (
    from.id !== to.id &&
    (from.type === 'isolation' || to.type === 'compound') &&
    mainMuscles.every((a) => to.activations.some((b) => b.muscle === a.muscle && b.level !== 'tertiary')) &&
    [...groupLevels(from)].some(([group, level]) => level === 'primary' && toLevels.get(group) === 'primary') &&
    similarity(from, to) >= MIN_SIMILARITY
  );
}

/** The closest swaps among these exercises, best first. Another movement
 *  pattern only counts when the same one has nothing to offer. */
export function closestSwaps(from: Exercise, candidates: Exercise[]): Exercise[] {
  const swaps = candidates.filter((to) => isSwap(from, to));
  const sameMovement = swaps.filter((to) => to.pattern === from.pattern && to.type === from.type);
  const needsSameStation = (to: Exercise) =>
    Number(to.equipment.some((e) => STATIONS.has(e) && from.equipment.includes(e)));
  return (sameMovement.length > 0 ? sameMovement : swaps)
    .sort((a, b) => needsSameStation(a) - needsSameStation(b) || similarity(from, b) - similarity(from, a))
    .slice(0, MAX_SWAPS);
}
