import type { Equipment } from '@/types';

/**
 * EQUIPMENT PRESETS
 *
 * For the MVP, the user picks one of these presets (or uses default).
 * A future enhancement: per-user customizable equipment list in their
 * profile, so a home gym user with specific gear gets accurate
 * recommendations.
 *
 * Why presets at all: the recommender needs to know what equipment is
 * available to filter exercises. Without context, it'd recommend exercises
 * the user can't perform. The default (FULL_GYM) is the right call for
 * "committed gym goers" per the product spec.
 */

export const FULL_GYM_EQUIPMENT: Equipment[] = [
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'smith_machine',
  'bodyweight',
  'pullup_bar',
  'bench_flat',
  'bench_incline',
  'bench_decline',
  'squat_rack',
  'preacher_bench',
  'leg_press',
  'hack_squat',
  'lat_pulldown',
  'seated_row',
  't_bar',
  'landmine',
  'ez_bar',
  'kettlebell',
  'resistance_band',
  'glute_ham_developer',
  'reverse_hyper',
  'hyperextension_bench',
  'dip_bars',
];

export const HOME_DUMBBELLS_EQUIPMENT: Equipment[] = [
  'dumbbell',
  'bodyweight',
  'bench_flat',
  'bench_incline',
  'pullup_bar',
  'resistance_band',
];

export const BODYWEIGHT_ONLY_EQUIPMENT: Equipment[] = [
  'bodyweight',
  'pullup_bar',
];
