import type { Equipment, GymSetup } from '@/types';

/**
 * EQUIPMENT PRESETS — the user picks one in onboarding/profile and the
 * recommender filters to exercises whose every equipment requirement is
 * in the list.
 *
 * Coverage (exercises with a primary mover in region, as of the 88-entry
 * DB): dumbbells is thin on legs (4) and triceps (1). A bodyweight-only
 * preset was dropped: 7 exercises total, zero for legs/shoulders/arms.
 * ponytail: presets, not per-item checkboxes; add those when a real
 * setup doesn't fit any preset.
 */

const FULL_GYM: Equipment[] = [
  'barbell', 'dumbbell', 'cable', 'machine', 'smith_machine', 'bodyweight',
  'pullup_bar', 'bench_flat', 'bench_incline', 'bench_decline', 'squat_rack',
  'preacher_bench', 'leg_press', 'hack_squat', 'lat_pulldown', 'seated_row',
  't_bar', 'landmine', 'ez_bar', 'kettlebell', 'resistance_band',
  'glute_ham_developer', 'reverse_hyper', 'hyperextension_bench', 'dip_bars',
];

const DUMBBELLS: Equipment[] = [
  'dumbbell', 'bodyweight', 'bench_flat', 'bench_incline', 'pullup_bar',
  'resistance_band',
];

const HOME_GYM: Equipment[] = [...DUMBBELLS, 'barbell', 'squat_rack'];

export const GYM_SETUPS: Record<GymSetup, { label: string; hint: string; equipment: Equipment[] }> = {
  full_gym: { label: 'Full gym', hint: 'Machines, cables, racks — the works', equipment: FULL_GYM },
  home_gym: { label: 'Home gym', hint: 'Barbell, rack, bench, dumbbells, pull-up bar', equipment: HOME_GYM },
  dumbbells: { label: 'Dumbbells', hint: 'Dumbbells, a bench, pull-up bar', equipment: DUMBBELLS },
};
