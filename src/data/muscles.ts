import type { Muscle, MuscleRegion } from '@/types';

/**
 * Single source of truth for which muscle belongs to which region.
 *
 * Note on overlaps: rear delts are listed under 'shoulders' here,
 * but functionally many lifters train them on back day. The
 * recommender handles this by checking exercise activations, not
 * region membership — so a user who picks "back" as target and
 * does a face-pull will still see rear delts as covered.
 *
 * If a user picks BOTH back and shoulders as targets, rear delts
 * appear once (deduplicated by Muscle, not by region).
 */
export const MUSCLE_REGION: Record<Muscle, MuscleRegion> = {
  // Chest
  upper_chest: 'chest',
  mid_chest: 'chest',
  lower_chest: 'chest',
  // Back
  lats: 'back',
  upper_traps: 'back',
  mid_traps: 'back',
  lower_traps: 'back',
  rhomboids: 'back',
  erectors: 'back',
  // Shoulders
  front_delts: 'shoulders',
  side_delts: 'shoulders',
  rear_delts: 'shoulders',
  // Arms — now split into three separate regions per user feedback
  // (people train biceps, triceps, and forearms exclusively sometimes,
  // and chest+triceps / back+biceps splits demand finer granularity)
  biceps_long_head: 'biceps',
  biceps_short_head: 'biceps',
  brachialis: 'biceps',
  triceps_long_head: 'triceps',
  triceps_lateral_head: 'triceps',
  triceps_medial_head: 'triceps',
  forearms: 'forearms',
  // Legs
  quads: 'legs',
  hamstrings: 'legs',
  glutes: 'legs',
  adductors: 'legs',
  abductors: 'legs',
  calves: 'legs',
  // Core
  rectus_abdominis: 'core',
  obliques: 'core',
  transverse_abdominis: 'core',
};

export function musclesInRegion(region: MuscleRegion): Muscle[] {
  return (Object.keys(MUSCLE_REGION) as Muscle[]).filter(
    (m) => MUSCLE_REGION[m] === region
  );
}

/**
 * Human-readable labels. Kept here (not on the Muscle union) because
 * we want display strings separated from data identifiers — the
 * latter we never want to change once data is persisted.
 */
export const MUSCLE_LABEL: Record<Muscle, string> = {
  upper_chest: 'Upper Chest',
  mid_chest: 'Mid Chest',
  lower_chest: 'Lower Chest',
  lats: 'Lats',
  upper_traps: 'Upper Traps',
  mid_traps: 'Mid Traps',
  lower_traps: 'Lower Traps',
  rhomboids: 'Rhomboids',
  erectors: 'Spinal Erectors',
  front_delts: 'Front Delts',
  side_delts: 'Side Delts',
  rear_delts: 'Rear Delts',
  biceps_long_head: 'Biceps (long head)',
  biceps_short_head: 'Biceps (short head)',
  brachialis: 'Brachialis',
  triceps_long_head: 'Triceps (long head)',
  triceps_lateral_head: 'Triceps (lateral head)',
  triceps_medial_head: 'Triceps (medial head)',
  forearms: 'Forearms',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  adductors: 'Adductors',
  abductors: 'Abductors',
  calves: 'Calves',
  rectus_abdominis: 'Abs',
  obliques: 'Obliques',
  transverse_abdominis: 'Deep Core',
};

export const REGION_LABEL: Record<MuscleRegion, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  legs: 'Legs',
  core: 'Core',
};
