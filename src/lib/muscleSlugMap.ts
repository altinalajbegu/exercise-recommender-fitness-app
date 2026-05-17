import type { Muscle } from '@/types';

/**
 * MUSCLE → BODY HIGHLIGHTER SLUG MAP
 * ===================================
 *
 * react-body-highlighter exposes ~16 muscle slugs for visual display.
 * Our internal model has 27 muscles for the recommender to reason about.
 *
 * This file is the bridge:
 *   - Multiple internal muscles can map to the same display slug
 *     (e.g., upper_chest, mid_chest, lower_chest → 'chest')
 *   - We aggregate activation data per slug for visual display
 *   - The detailed muscle list view (next to the body map) shows
 *     all 27 muscles with their fine-grained activations
 *
 * Library's available slugs:
 *   trapezius, upper-back, lower-back, chest,
 *   biceps, triceps, forearm, back-deltoids, front-deltoids,
 *   abs, obliques, adductor, hamstring, quadriceps, abductors,
 *   calves, gluteal, head, neck
 *
 * Slugs WE INTENTIONALLY DON'T USE (because our muscle data doesn't
 * meaningfully populate them): head, neck.
 *
 * Special case: "side delts" has no library slug. We map side_delts
 * to 'front-deltoids' because side delts are visible from the front
 * and most exercises that hit side delts also hit front delts to
 * some degree. This is a compromise — we lose the ability to show
 * side-delt-only activation on the body, but the muscle ranking
 * list below still calls out side delts as a separate entry.
 */

// Library's slug type (declared here, the npm package has its own type)
export type BodyHighlighterSlug =
  | 'trapezius'
  | 'upper-back'
  | 'lower-back'
  | 'chest'
  | 'biceps'
  | 'triceps'
  | 'forearm'
  | 'back-deltoids'
  | 'front-deltoids'
  | 'abs'
  | 'obliques'
  | 'adductor'
  | 'hamstring'
  | 'quadriceps'
  | 'abductors'
  | 'calves'
  | 'gluteal'
  | 'head'
  | 'neck';

export const MUSCLE_TO_SLUG: Record<Muscle, BodyHighlighterSlug> = {
  // Chest — all three regions collapse to one display
  upper_chest: 'chest',
  mid_chest: 'chest',
  lower_chest: 'chest',

  // Back — split logically across three slugs
  // Upper traps: visible at top of the back, library's 'trapezius' covers them
  upper_traps: 'trapezius',
  mid_traps: 'trapezius',     // upper portion of upper-back, but trap-shaped
  lower_traps: 'upper-back',  // lower portion, between scapulae
  rhomboids: 'upper-back',    // between scapulae
  lats: 'upper-back',         // outer/lower back wings — best fit available
  erectors: 'lower-back',     // spinal erectors

  // Shoulders
  // Note: side_delts → front-deltoids is a compromise. The library
  // doesn't have a separate side delt slug. We pick front because
  // side delts are visible from the front, which keeps the visual
  // honest. The ranked list below the map shows side_delts separately.
  front_delts: 'front-deltoids',
  side_delts: 'front-deltoids',
  rear_delts: 'back-deltoids',

  // Arms
  biceps_long_head: 'biceps',
  biceps_short_head: 'biceps',
  brachialis: 'biceps',           // sits under biceps, share the slug
  triceps_long_head: 'triceps',
  triceps_lateral_head: 'triceps',
  triceps_medial_head: 'triceps',
  forearms: 'forearm',

  // Legs
  quads: 'quadriceps',
  hamstrings: 'hamstring',
  glutes: 'gluteal',
  adductors: 'adductor',
  abductors: 'abductors',
  calves: 'calves',

  // Core
  rectus_abdominis: 'abs',
  obliques: 'obliques',
  transverse_abdominis: 'abs',    // deep abs, visualized with rectus
};

/**
 * Slugs the user might find confusing because of mapping compromises.
 * The CoverageView component uses this to show a small footnote when
 * one of these slugs is clicked.
 */
export const SLUG_NOTES: Partial<Record<BodyHighlighterSlug, string>> = {
  'front-deltoids':
    "Side delts share this region visually; check the muscle list below for the breakdown.",
  trapezius:
    "Upper, mid, and lower traps share this region. See the list for which were hit.",
  'upper-back':
    "Lats, rhomboids, and lower traps live here. List below shows which.",
  chest:
    "Upper, mid, and lower chest share this region. See the list for individual coverage.",
  biceps: 'Includes brachialis (sits under the biceps).',
};

/**
 * Reverse map: given a display slug, which internal muscles feed it?
 * Used by hover tooltips and the click-info banner on the body map.
 */
export const SLUG_TO_MUSCLES: Record<BodyHighlighterSlug, Muscle[]> = (() => {
  const out = {} as Record<BodyHighlighterSlug, Muscle[]>;
  for (const [muscle, slug] of Object.entries(MUSCLE_TO_SLUG) as [Muscle, BodyHighlighterSlug][]) {
    (out[slug] ||= []).push(muscle);
  }
  return out;
})();
