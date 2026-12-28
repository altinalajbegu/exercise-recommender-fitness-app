import type { Exercise } from '@/types';

/**
 * EXERCISE DATABASE
 * =================
 *
 * Curation principles:
 *
 * 1. Quality over quantity. ~55 exercises hand-tagged is more useful
 *    than 200 with sloppy mappings.
 *
 * 2. Muscle activations are biomechanical, not vibes-based:
 *    - PRIMARY: the joint action this exercise was DESIGNED around.
 *      A barbell row's primary movers are the lats and mid-back; the
 *      biceps are along for the ride.
 *    - SECONDARY: a muscle that gets meaningful training stimulus —
 *      contracts under load, in a productive range.
 *    - TERTIARY: stabilizer or isometric contributor. Real but minor.
 *      Not enough stimulus to count toward weekly volume.
 *
 * 3. We DON'T list every muscle that fires. Forearms grip every
 *    barbell movement; we only list them where forearm hypertrophy
 *    is a real outcome (e.g., hammer curls, deadlifts at high load).
 *    Otherwise the recommender thinks every exercise covers forearms.
 *
 * 4. Movement patterns are conservative. A bench press is
 *    horizontal_push, not "push." A pull-up is vertical_pull, not
 *    "pull." Patterns matter for the recommender's "you've done two
 *    horizontal pulls, try a vertical pull" logic.
 *
 * 5. Alternatives prioritize: same primary muscle, different
 *    equipment OR different angle. We don't list every possible
 *    alternative — just 2–4 sensible swaps.
 *
 * Disclaimer: muscle activation is an active research area and
 * reasonable experts disagree on edge cases (e.g., does Romanian
 * deadlift hit lower back as primary or secondary? Probably depends
 * on form). Where there's genuine ambiguity, I've defaulted to the
 * activation that a well-coached lifter would actually feel.
 */

export const EXERCISES: Exercise[] = [
  // ============================================================
  // CHEST
  // ============================================================
  {
    id: 'barbell_bench_press',
    name: 'Barbell Bench Press',
    type: 'compound',
    pattern: 'horizontal_push',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'mid_chest', level: 'primary' },
      { muscle: 'lower_chest', level: 'secondary' },
      { muscle: 'upper_chest', level: 'secondary' },
      { muscle: 'front_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['barbell', 'bench_flat'],
    alternativeIds: ['dumbbell_bench_press', 'machine_chest_press', 'pushup'],
    notes: 'Mid chest emphasis. Tuck elbows ~45° to spare shoulders.',
  },
  {
    id: 'incline_barbell_press',
    name: 'Incline Barbell Press',
    type: 'compound',
    pattern: 'horizontal_push',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'upper_chest', level: 'primary' },
      { muscle: 'mid_chest', level: 'secondary' },
      { muscle: 'front_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['barbell', 'bench_incline'],
    alternativeIds: ['incline_dumbbell_press', 'low_to_high_cable_fly'],
    notes: '30° bench is the sweet spot — steeper turns it into a shoulder press.',
  },
  {
    id: 'incline_dumbbell_press',
    name: 'Incline Dumbbell Press',
    type: 'compound',
    pattern: 'horizontal_push',
    difficulty: 'beginner',
    activations: [
      { muscle: 'upper_chest', level: 'primary' },
      { muscle: 'mid_chest', level: 'secondary' },
      { muscle: 'front_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['dumbbell', 'bench_incline'],
    alternativeIds: ['incline_barbell_press', 'low_to_high_cable_fly'],
    notes: 'Better stretch than barbell — let the dumbbells drift slightly outward at the bottom.',
  },
  {
    id: 'dumbbell_bench_press',
    name: 'Dumbbell Bench Press',
    type: 'compound',
    pattern: 'horizontal_push',
    difficulty: 'beginner',
    activations: [
      { muscle: 'mid_chest', level: 'primary' },
      { muscle: 'lower_chest', level: 'secondary' },
      { muscle: 'front_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['dumbbell', 'bench_flat'],
    alternativeIds: ['barbell_bench_press', 'machine_chest_press'],
  },
  {
    id: 'decline_press',
    name: 'Decline Press',
    type: 'compound',
    pattern: 'horizontal_push',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'lower_chest', level: 'primary' },
      { muscle: 'mid_chest', level: 'secondary' },
      { muscle: 'front_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['barbell', 'bench_decline'],
    alternativeIds: ['dip', 'cable_crossover_high_to_low'],
    notes: 'Lower chest emphasis. Often skippable if you already do dips.',
  },
  {
    id: 'dip',
    name: 'Chest Dip',
    type: 'compound',
    pattern: 'vertical_push',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'lower_chest', level: 'primary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_long_head', level: 'secondary' },
      { muscle: 'front_delts', level: 'secondary' },
    ],
    equipment: ['dip_bars'],
    alternativeIds: ['decline_press', 'cable_crossover_high_to_low'],
    notes: 'Lean forward to bias chest, stay upright to bias triceps.',
  },
  {
    id: 'machine_chest_press',
    name: 'Machine Chest Press',
    type: 'compound',
    pattern: 'horizontal_push',
    difficulty: 'beginner',
    activations: [
      { muscle: 'mid_chest', level: 'primary' },
      { muscle: 'lower_chest', level: 'secondary' },
      { muscle: 'front_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['dumbbell_bench_press', 'barbell_bench_press'],
    notes: 'Good final-set exercise — push close to failure without spotter risk.',
  },
  {
    id: 'cable_fly_mid',
    name: 'Cable Fly (mid-height)',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'mid_chest', level: 'primary' },
      { muscle: 'front_delts', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['pec_deck'],
    notes: 'Constant tension across the range — better than dumbbell flyes for stretch + contract.',
  },
  {
    id: 'low_to_high_cable_fly',
    name: 'Low-to-High Cable Fly',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'upper_chest', level: 'primary' },
      { muscle: 'front_delts', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['incline_dumbbell_press', 'cable_fly_mid'],
    notes: 'One of the few good direct upper-chest moves. Underrated.',
  },
  {
    id: 'cable_crossover_high_to_low',
    name: 'High-to-Low Cable Crossover',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'lower_chest', level: 'primary' },
      { muscle: 'mid_chest', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['dip', 'decline_press'],
  },
  {
    id: 'pushup',
    name: 'Push-Up',
    type: 'compound',
    pattern: 'horizontal_push',
    difficulty: 'beginner',
    activations: [
      { muscle: 'mid_chest', level: 'primary' },
      { muscle: 'front_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
      { muscle: 'rectus_abdominis', level: 'tertiary' },
    ],
    equipment: ['bodyweight'],
    alternativeIds: ['dumbbell_bench_press', 'machine_chest_press'],
  },
  {
    id: 'pec_deck',
    name: 'Pec Deck',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'mid_chest', level: 'primary' },
      { muscle: 'front_delts', level: 'secondary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['cable_fly_mid'],
  },

  // ============================================================
  // BACK
  // ============================================================
  {
    id: 'deadlift',
    name: 'Conventional Deadlift',
    type: 'compound',
    pattern: 'hinge',
    difficulty: 'advanced',
    activations: [
      { muscle: 'erectors', level: 'primary' },
      { muscle: 'glutes', level: 'primary' },
      { muscle: 'hamstrings', level: 'secondary' },    // hip extends as knee extends — little length change
      { muscle: 'quads', level: 'secondary' },         // knee extension off the floor
      { muscle: 'lats', level: 'secondary' },          // isometric — keeps bar in
      { muscle: 'upper_traps', level: 'secondary' },
      { muscle: 'mid_traps', level: 'secondary' },
      { muscle: 'forearms', level: 'secondary' },
    ],
    equipment: ['barbell'],
    alternativeIds: ['romanian_deadlift'],
    notes: 'Hits more muscles than any other lift. Demands form discipline — skip if fatigued.',
  },
  {
    id: 'pullup',
    name: 'Pull-Up',
    type: 'compound',
    pattern: 'vertical_pull',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'biceps_short_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
      { muscle: 'rhomboids', level: 'secondary' },
      { muscle: 'mid_traps', level: 'secondary' },
      { muscle: 'rear_delts', level: 'secondary' },
    ],
    equipment: ['pullup_bar'],
    alternativeIds: ['lat_pulldown', 'chinup'],
  },
  {
    id: 'chinup',
    name: 'Chin-Up',
    type: 'compound',
    pattern: 'vertical_pull',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'biceps_short_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
      { muscle: 'rhomboids', level: 'secondary' },
      { muscle: 'mid_traps', level: 'secondary' },
      { muscle: 'rear_delts', level: 'secondary' },
    ],
    equipment: ['pullup_bar'],
    alternativeIds: ['pullup', 'lat_pulldown'],
    notes: 'Underrated for biceps — supinated grip + heavy load = grown men.',
  },
  {
    id: 'lat_pulldown',
    name: 'Lat Pulldown',
    type: 'compound',
    pattern: 'vertical_pull',
    difficulty: 'beginner',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'biceps_short_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
      { muscle: 'rhomboids', level: 'secondary' },
      { muscle: 'mid_traps', level: 'secondary' },
      { muscle: 'rear_delts', level: 'secondary' },
    ],
    equipment: ['lat_pulldown'],
    alternativeIds: ['pullup', 'chinup'],
  },
  {
    id: 'barbell_row',
    name: 'Bent-Over Barbell Row',
    type: 'compound',
    pattern: 'horizontal_pull',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'mid_traps', level: 'primary' },
      { muscle: 'rhomboids', level: 'primary' },
      { muscle: 'rear_delts', level: 'secondary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
      { muscle: 'erectors', level: 'secondary' },
    ],
    equipment: ['barbell'],
    alternativeIds: ['chest_supported_row', 'seated_cable_row', 't_bar_row'],
    notes: 'Mid-back builder. Don\'t round the lower back — if you can\'t hold position, swap to chest-supported.',
  },
  {
    id: 'chest_supported_row',
    name: 'Chest-Supported Dumbbell Row',
    type: 'compound',
    pattern: 'horizontal_pull',
    difficulty: 'beginner',
    activations: [
      { muscle: 'mid_traps', level: 'primary' },
      { muscle: 'rhomboids', level: 'primary' },
      { muscle: 'lats', level: 'secondary' },
      { muscle: 'rear_delts', level: 'secondary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['dumbbell', 'bench_incline'],
    alternativeIds: ['barbell_row', 'seated_cable_row'],
    notes: 'Removes lower-back fatigue from the equation. Great for upper/mid back focus.',
  },
  {
    id: 'seated_cable_row',
    name: 'Seated Cable Row',
    type: 'compound',
    pattern: 'horizontal_pull',
    difficulty: 'beginner',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'mid_traps', level: 'primary' },
      { muscle: 'rhomboids', level: 'primary' },
      { muscle: 'rear_delts', level: 'secondary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['seated_row', 'cable'],
    alternativeIds: ['chest_supported_row', 'barbell_row'],
  },
  {
    id: 't_bar_row',
    name: 'T-Bar Row',
    type: 'compound',
    pattern: 'horizontal_pull',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'mid_traps', level: 'primary' },
      { muscle: 'rhomboids', level: 'primary' },
      { muscle: 'rear_delts', level: 'secondary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['t_bar'],
    alternativeIds: ['barbell_row', 'chest_supported_row', 'seated_cable_row'],
    notes: 'Niche equipment — most gyms have one but if not, chest-supported row is a clean swap.',
  },
  {
    id: 'single_arm_dumbbell_row',
    name: 'Single-Arm Dumbbell Row',
    type: 'compound',
    pattern: 'horizontal_pull',
    difficulty: 'beginner',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'mid_traps', level: 'secondary' },
      { muscle: 'rhomboids', level: 'secondary' },
      { muscle: 'rear_delts', level: 'secondary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['dumbbell', 'bench_flat'],
    alternativeIds: ['chest_supported_row', 'seated_cable_row'],
    notes: 'Pull toward hip for lat bias, toward armpit for upper back bias.',
  },
  {
    id: 'face_pull',
    name: 'Cable Face Pull',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'rear_delts', level: 'primary' },
      { muscle: 'mid_traps', level: 'primary' },
      { muscle: 'lower_traps', level: 'secondary' },
      { muscle: 'rhomboids', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['rear_delt_fly', 'reverse_pec_deck'],
    notes: 'The single best exercise for shoulder health and upper-back balance. Do these.',
  },
  {
    id: 'straight_arm_pulldown',
    name: 'Straight-Arm Pulldown',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'lower_traps', level: 'secondary' },
      { muscle: 'triceps_long_head', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['lat_pulldown'],
    notes: 'Isolates lats without biceps involvement. Great as a finisher or pre-exhaust.',
  },
  {
    id: 'shrug',
    name: 'Dumbbell Shrug',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'upper_traps', level: 'primary' },
      { muscle: 'forearms', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['barbell_shrug'],
  },
  {
    id: 'barbell_shrug',
    name: 'Barbell Shrug',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'upper_traps', level: 'primary' },
      { muscle: 'forearms', level: 'secondary' },
    ],
    equipment: ['barbell'],
    alternativeIds: ['shrug'],
  },
  {
    id: 'reverse_pec_deck',
    name: 'Reverse Pec Deck',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'rear_delts', level: 'primary' },
      { muscle: 'mid_traps', level: 'secondary' },
      { muscle: 'rhomboids', level: 'secondary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['face_pull', 'rear_delt_fly'],
  },
  {
    id: 'romanian_deadlift',
    name: 'Romanian Deadlift',
    type: 'compound',
    pattern: 'hinge',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'hamstrings', level: 'primary' },
      { muscle: 'glutes', level: 'primary' },
      { muscle: 'erectors', level: 'secondary' },
      { muscle: 'forearms', level: 'secondary' },
      { muscle: 'lats', level: 'tertiary' },
    ],
    equipment: ['barbell'],
    alternativeIds: ['deadlift', 'dumbbell_rdl'],
    notes: 'Hamstring stretch under load. Bar should travel down the legs, not away from them.',
  },

  // ============================================================
  // SHOULDERS
  // ============================================================
  {
    id: 'overhead_press',
    name: 'Standing Barbell Overhead Press',
    type: 'compound',
    pattern: 'vertical_push',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'front_delts', level: 'primary' },
      { muscle: 'side_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
      { muscle: 'upper_chest', level: 'secondary' },
      { muscle: 'lower_traps', level: 'tertiary' },
    ],
    equipment: ['barbell'],
    alternativeIds: ['seated_dumbbell_press', 'machine_shoulder_press'],
    notes: 'Also works the side delts, which bench barely does.',
  },
  {
    id: 'seated_dumbbell_press',
    name: 'Seated Dumbbell Shoulder Press',
    type: 'compound',
    pattern: 'vertical_push',
    difficulty: 'beginner',
    activations: [
      { muscle: 'front_delts', level: 'primary' },
      { muscle: 'side_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
      { muscle: 'upper_chest', level: 'secondary' },
      { muscle: 'lower_traps', level: 'tertiary' },
    ],
    equipment: ['dumbbell', 'bench_incline'],
    alternativeIds: ['overhead_press', 'machine_shoulder_press'],
    notes: 'Also works the side delts, which bench barely does.',
  },
  {
    id: 'machine_shoulder_press',
    name: 'Machine Shoulder Press',
    type: 'compound',
    pattern: 'vertical_push',
    difficulty: 'beginner',
    activations: [
      { muscle: 'front_delts', level: 'primary' },
      { muscle: 'side_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
      { muscle: 'upper_chest', level: 'secondary' },
      { muscle: 'lower_traps', level: 'tertiary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['seated_dumbbell_press', 'overhead_press'],
    notes: 'Also works the side delts, which bench barely does.',
  },
  {
    id: 'dumbbell_lateral_raise',
    name: 'Dumbbell Lateral Raise',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'side_delts', level: 'primary' },
      { muscle: 'front_delts', level: 'tertiary' },
      { muscle: 'upper_traps', level: 'tertiary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['cable_lateral_raise', 'machine_lateral_raise'],
    notes: 'Lead with elbows, not hands. Slight forward lean recruits more side delt vs front.',
  },
  {
    id: 'cable_lateral_raise',
    name: 'Cable Lateral Raise',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'side_delts', level: 'primary' },
      { muscle: 'front_delts', level: 'tertiary' },
      { muscle: 'upper_traps', level: 'tertiary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['dumbbell_lateral_raise'],
    notes: 'Constant tension across the bottom range that dumbbells lose.',
  },
  {
    id: 'machine_lateral_raise',
    name: 'Machine Lateral Raise',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'side_delts', level: 'primary' },
      { muscle: 'front_delts', level: 'tertiary' },
      { muscle: 'upper_traps', level: 'tertiary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['dumbbell_lateral_raise', 'cable_lateral_raise'],
  },
  {
    id: 'rear_delt_fly',
    name: 'Bent-Over Dumbbell Rear Delt Fly',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'rear_delts', level: 'primary' },
      { muscle: 'mid_traps', level: 'secondary' },
      { muscle: 'rhomboids', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['reverse_pec_deck', 'face_pull'],
  },
  {
    id: 'front_raise',
    name: 'Dumbbell Front Raise',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'front_delts', level: 'primary' },
      { muscle: 'upper_chest', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['seated_dumbbell_press'],
    notes: 'Often unnecessary — front delts get plenty from any pressing. Add only if lagging.',
  },

  // ============================================================
  // ARMS — BICEPS
  // ============================================================
  {
    id: 'barbell_curl',
    name: 'Barbell Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'biceps_long_head', level: 'primary' },
      { muscle: 'biceps_short_head', level: 'primary' },
      { muscle: 'brachialis', level: 'secondary' },
      { muscle: 'forearms', level: 'secondary' },
    ],
    equipment: ['barbell'],
    alternativeIds: ['ez_bar_curl', 'dumbbell_curl'],
  },
  {
    id: 'ez_bar_curl',
    name: 'EZ-Bar Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'biceps_long_head', level: 'primary' },
      { muscle: 'biceps_short_head', level: 'primary' },
      { muscle: 'brachialis', level: 'secondary' },
      { muscle: 'forearms', level: 'secondary' },
    ],
    equipment: ['ez_bar'],
    alternativeIds: ['barbell_curl', 'dumbbell_curl'],
    notes: 'Wrist-friendlier than straight bar. Same stimulus.',
  },
  {
    id: 'dumbbell_curl',
    name: 'Dumbbell Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'biceps_long_head', level: 'primary' },
      { muscle: 'biceps_short_head', level: 'primary' },
      { muscle: 'brachialis', level: 'secondary' },
      { muscle: 'forearms', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['barbell_curl', 'incline_dumbbell_curl'],
  },
  {
    id: 'incline_dumbbell_curl',
    name: 'Incline Dumbbell Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'biceps_long_head', level: 'primary' },
      { muscle: 'biceps_short_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['dumbbell', 'bench_incline'],
    alternativeIds: ['dumbbell_curl', 'cable_curl'],
    notes: 'Long head bias — biceps stretched at the bottom because shoulder is extended. Underused.',
  },
  {
    id: 'preacher_curl',
    name: 'Preacher Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'biceps_short_head', level: 'primary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['preacher_bench', 'ez_bar'],
    alternativeIds: ['cable_curl'],
    notes: 'Short head bias — shoulder is flexed forward, putting long head in slack.',
  },
  {
    id: 'hammer_curl',
    name: 'Hammer Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'brachialis', level: 'primary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'forearms', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['dumbbell_curl'],
    notes: 'Brachialis sits under the biceps — growing it pushes the biceps up. Worth doing.',
  },
  {
    id: 'cable_curl',
    name: 'Cable Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'biceps_short_head', level: 'primary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['barbell_curl', 'dumbbell_curl'],
  },

  // Forearms — added 2026-12-16: the forearms region had no exercise
  // with forearms as a primary mover (a "forearms day" recommended shrugs).
  {
    id: 'dumbbell_wrist_curl',
    name: 'Dumbbell Wrist Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'forearms', level: 'primary' },   // wrist flexors (ExRx target)
    ],
    equipment: ['dumbbell'],
    alternativeIds: [],
    notes: 'Forearms on your thighs or a bench, palms up. Let the dumbbell roll to your fingertips, then curl it back. The wrist flexors are most of the forearm.',
  },
  {
    id: 'reverse_curl',
    name: 'Reverse Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'forearms', level: 'primary' },          // brachioradialis (ExRx target)
      { muscle: 'brachialis', level: 'primary' },        // house convention for non-supinated curls (cf. hammer_curl)
      { muscle: 'biceps_long_head', level: 'tertiary' }, // ExRx synergist, mechanically disadvantaged when pronated
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['hammer_curl'],
    notes: 'Palms-down curl (dumbbells or an EZ-bar). Builds the brachioradialis, the thick top of the forearm, plus brachialis. Go lighter than your normal curl.',
  },
  // ============================================================
  // ARMS — TRICEPS
  // ============================================================
  {
    id: 'close_grip_bench_press',
    name: 'Close-Grip Bench Press',
    type: 'compound',
    pattern: 'horizontal_push',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'triceps_lateral_head', level: 'primary' },
      { muscle: 'triceps_medial_head', level: 'primary' },
      { muscle: 'triceps_long_head', level: 'secondary' },
      { muscle: 'mid_chest', level: 'secondary' },
      { muscle: 'front_delts', level: 'secondary' },
    ],
    equipment: ['barbell', 'bench_flat'],
    alternativeIds: ['dip', 'tricep_pushdown'],
    notes: 'Best heavy-load triceps movement. Hands ~shoulder-width — closer is wrist torture, not more triceps.',
  },
  {
    id: 'tricep_pushdown',
    name: 'Cable Tricep Pushdown',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'triceps_lateral_head', level: 'primary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['rope_pushdown'],
  },
  {
    id: 'rope_pushdown',
    name: 'Cable Rope Pushdown',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'triceps_lateral_head', level: 'primary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['tricep_pushdown'],
  },
  {
    id: 'overhead_tricep_extension',
    name: 'Overhead Tricep Extension',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'triceps_long_head', level: 'primary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['cable_overhead_tricep_extension', 'skull_crusher'],
    notes: 'The long head only stretches when the arm is overhead. If you only do pushdowns, you\'re skipping the biggest tricep head.',
  },
  {
    id: 'cable_overhead_tricep_extension',
    name: 'Cable Overhead Tricep Extension',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'triceps_long_head', level: 'primary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['overhead_tricep_extension', 'skull_crusher'],
  },
  {
    id: 'skull_crusher',
    name: 'Skull Crusher (Lying Tricep Extension)',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'triceps_long_head', level: 'primary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['ez_bar', 'bench_flat'],
    alternativeIds: ['overhead_tricep_extension', 'cable_overhead_tricep_extension'],
  },

  {
    id: 'dumbbell_kickback',
    name: 'Dumbbell Tricep Kickback',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'triceps_lateral_head', level: 'primary' },  // mirrors tricep_pushdown: arm at side shortens the long head
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['tricep_pushdown'],
    notes: 'Hinge over, upper arm pinned parallel to the floor, only the forearm moves. The pushdown alternative when there is no cable stack.',
  },
  // ============================================================
  // LEGS
  // ============================================================
  {
    id: 'barbell_squat',
    name: 'Barbell Back Squat',
    type: 'compound',
    pattern: 'squat',
    difficulty: 'advanced',
    activations: [
      { muscle: 'quads', level: 'primary' },
      { muscle: 'glutes', level: 'primary' },
      { muscle: 'adductors', level: 'secondary' },
      { muscle: 'erectors', level: 'secondary' },
      { muscle: 'hamstrings', level: 'tertiary' },   // dynamic stabilizer — co-contract, minimal length change
      { muscle: 'rectus_abdominis', level: 'tertiary' },
    ],
    equipment: ['barbell', 'squat_rack'],
    alternativeIds: ['front_squat', 'hack_squat_machine', 'leg_press'],
  },
  {
    id: 'front_squat',
    name: 'Front Squat',
    type: 'compound',
    pattern: 'squat',
    difficulty: 'advanced',
    activations: [
      { muscle: 'quads', level: 'primary' },
      { muscle: 'glutes', level: 'secondary' },
      { muscle: 'adductors', level: 'secondary' },
      { muscle: 'erectors', level: 'secondary' },
      { muscle: 'rectus_abdominis', level: 'secondary' },
    ],
    equipment: ['barbell', 'squat_rack'],
    alternativeIds: ['barbell_squat', 'hack_squat_machine'],
    notes: 'More quad-dominant than back squat. Punishing on wrists/upper back if mobility is poor.',
  },
  {
    id: 'leg_press',
    name: 'Leg Press',
    type: 'compound',
    pattern: 'squat',
    difficulty: 'beginner',
    activations: [
      { muscle: 'quads', level: 'primary' },
      { muscle: 'glutes', level: 'secondary' },
      { muscle: 'adductors', level: 'secondary' },
      { muscle: 'hamstrings', level: 'tertiary' },
    ],
    equipment: ['leg_press'],
    alternativeIds: ['hack_squat_machine', 'barbell_squat'],
    notes: 'Foot position matters: high = more glute/ham, low = more quad, narrow = more outer quad.',
  },
  {
    id: 'hack_squat_machine',
    name: 'Hack Squat (machine)',
    type: 'compound',
    pattern: 'squat',
    difficulty: 'beginner',
    activations: [
      { muscle: 'quads', level: 'primary' },
      { muscle: 'glutes', level: 'secondary' },
      { muscle: 'adductors', level: 'secondary' },
    ],
    equipment: ['hack_squat'],
    alternativeIds: ['barbell_squat', 'leg_press'],
  },
  // Listed after the leg press and hack squat on purpose: equal scores go to
  // the first one listed, and those can be loaded heavier.
  {
    id: 'goblet_squat',
    name: 'Goblet Squat',
    type: 'compound',
    pattern: 'squat',
    difficulty: 'beginner',
    activations: [
      // ExRx files this as Dumbbell Front Squat (Target: quadriceps);
      // tagged like front_squat minus the heavy-load erector/abs entries.
      { muscle: 'quads', level: 'primary' },
      { muscle: 'glutes', level: 'secondary' },
      { muscle: 'adductors', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['front_squat', 'barbell_squat'],
    notes: 'Hold one dumbbell vertically against your chest. The front load keeps you upright: the easiest way to learn a deep squat, and still a real quad builder.',
  },
  {
    id: 'bulgarian_split_squat',
    name: 'Bulgarian Split Squat',
    type: 'compound',
    pattern: 'lunge',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'quads', level: 'primary' },
      { muscle: 'glutes', level: 'primary' },
      { muscle: 'adductors', level: 'secondary' },
      { muscle: 'hamstrings', level: 'secondary' },
    ],
    equipment: ['dumbbell', 'bench_flat'],
    alternativeIds: ['walking_lunge'],
    notes: 'Long-stance bias glutes; short stance biases quads. The most under-loaded effective leg movement.',
  },
  {
    id: 'walking_lunge',
    name: 'Walking Lunge',
    type: 'compound',
    pattern: 'lunge',
    difficulty: 'beginner',
    activations: [
      { muscle: 'quads', level: 'primary' },
      { muscle: 'glutes', level: 'primary' },
      { muscle: 'hamstrings', level: 'secondary' },
      { muscle: 'adductors', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['bulgarian_split_squat'],
  },
  {
    id: 'leg_extension',
    name: 'Leg Extension',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'quads', level: 'primary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['leg_press'],
    notes: 'Direct quad isolation — especially the rectus femoris, which compounds underwork.',
  },
  {
    id: 'leg_curl_lying',
    name: 'Lying Leg Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'hamstrings', level: 'primary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['seated_leg_curl'],
  },
  {
    id: 'seated_leg_curl',
    name: 'Seated Leg Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'hamstrings', level: 'primary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['leg_curl_lying'],
    notes: 'Better than lying for hypertrophy — hamstring stretched at hip and knee simultaneously.',
  },
  {
    id: 'hip_thrust',
    name: 'Barbell Hip Thrust',
    type: 'compound',
    pattern: 'hinge',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'glutes', level: 'primary' },
      { muscle: 'hamstrings', level: 'secondary' },
    ],
    equipment: ['barbell', 'bench_flat'],
    alternativeIds: ['dumbbell_rdl'],
    notes: 'The most direct loaded glute exercise. Pause at top — stop just short of hyperextension.',
  },
  {
    id: 'dumbbell_rdl',
    name: 'Dumbbell Romanian Deadlift',
    type: 'compound',
    pattern: 'hinge',
    difficulty: 'beginner',
    activations: [
      { muscle: 'hamstrings', level: 'primary' },
      { muscle: 'glutes', level: 'primary' },
      { muscle: 'erectors', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['romanian_deadlift', 'hip_thrust'],
  },
  {
    id: 'standing_calf_raise',
    name: 'Standing Calf Raise',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'calves', level: 'primary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['seated_calf_raise'],
    notes: 'Hits gastrocnemius (the diamond shape). Pause at the bottom for the stretch.',
  },
  {
    id: 'seated_calf_raise',
    name: 'Seated Calf Raise',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'calves', level: 'primary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['standing_calf_raise'],
    notes: 'Bent knee deactivates the gastroc — this is your soleus exercise. Both heads matter.',
  },
  {
    id: 'dumbbell_calf_raise',
    name: 'Single-Leg Dumbbell Calf Raise',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'calves', level: 'primary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['standing_calf_raise'],
    notes: 'Ball of one foot on a step, dumbbell in the same-side hand, other hand on a wall. Sink into a full stretch at the bottom of every rep.',
  },

  // ============================================================
  // CORE
  // ============================================================
  {
    id: 'hanging_leg_raise',
    name: 'Hanging Leg Raise',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'rectus_abdominis', level: 'primary' },
      { muscle: 'transverse_abdominis', level: 'secondary' },
      { muscle: 'forearms', level: 'tertiary' },
    ],
    equipment: ['pullup_bar'],
    alternativeIds: ['cable_crunch'],
  },
  {
    id: 'cable_crunch',
    name: 'Cable Crunch',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'rectus_abdominis', level: 'primary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['hanging_leg_raise'],
    notes: 'Loaded ab work. Round the spine — this isn\'t a hip hinge.',
  },
  {
    id: 'plank',
    name: 'Plank',
    type: 'isolation',
    pattern: 'anti_rotation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'transverse_abdominis', level: 'primary' },
      { muscle: 'rectus_abdominis', level: 'secondary' },
      { muscle: 'obliques', level: 'secondary' },
    ],
    equipment: ['bodyweight'],
    alternativeIds: ['pallof_press'],
  },
  {
    id: 'pallof_press',
    name: 'Cable Pallof Press',
    type: 'isolation',
    pattern: 'anti_rotation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'obliques', level: 'primary' },
      { muscle: 'transverse_abdominis', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['plank'],
  },
  {
    id: 'russian_twist',
    name: 'Russian Twist',
    type: 'isolation',
    pattern: 'rotation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'obliques', level: 'primary' },
      { muscle: 'rectus_abdominis', level: 'secondary' },
    ],
    equipment: ['bodyweight'],
    alternativeIds: ['pallof_press'],
  },

  // ============================================================
  // EXPANSION SET — added based on real-lifter feedback that the
  // bank lacked targeted alternatives for variety mid-week.
  // ============================================================

  // BACK — kelso shrug + meadows row + rack pull + inverted row
  {
    id: 'kelso_shrug',
    name: 'Kelso Shrug',
    type: 'isolation',
    pattern: 'horizontal_pull',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'mid_traps', level: 'primary' },
      { muscle: 'lower_traps', level: 'primary' },
      { muscle: 'rhomboids', level: 'secondary' },
    ],
    equipment: ['dumbbell', 'bench_incline'],
    alternativeIds: ['rear_delt_fly', 'face_pull'],
    notes: 'Lying chest-down on incline bench, retract shoulder blades — no arm bend',
  },
  {
    id: 'meadows_row',
    name: 'Meadows Row',
    type: 'compound',
    pattern: 'horizontal_pull',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'rhomboids', level: 'primary' },
      { muscle: 'mid_traps', level: 'secondary' },
      { muscle: 'rear_delts', level: 'secondary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['barbell', 'landmine'],
    alternativeIds: ['single_arm_dumbbell_row', 't_bar_row'],
  },
  {
    id: 'rack_pull',
    name: 'Rack Pull',
    type: 'compound',
    pattern: 'hinge',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'erectors', level: 'primary' },
      { muscle: 'lats', level: 'secondary' },
      { muscle: 'upper_traps', level: 'secondary' },
      { muscle: 'mid_traps', level: 'secondary' },
      { muscle: 'glutes', level: 'secondary' },
      { muscle: 'hamstrings', level: 'secondary' },
      { muscle: 'forearms', level: 'secondary' },
    ],
    equipment: ['barbell', 'squat_rack'],
    alternativeIds: ['deadlift', 'romanian_deadlift'],
    notes: 'Set pins below knee — top half of deadlift, less hamstring loading',
  },
  {
    id: 'inverted_row',
    name: 'Inverted Row',
    type: 'compound',
    pattern: 'horizontal_pull',
    difficulty: 'beginner',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'mid_traps', level: 'primary' },
      { muscle: 'rhomboids', level: 'primary' },
      { muscle: 'rear_delts', level: 'secondary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['barbell', 'squat_rack'],
    alternativeIds: ['barbell_row', 'seated_cable_row'],
  },

  // ARMS — spider curl, concentration curl, JM press, cross-body hammer
  {
    id: 'spider_curl',
    name: 'Spider Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'biceps_short_head', level: 'primary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['dumbbell', 'bench_incline'],
    alternativeIds: ['preacher_curl', 'incline_dumbbell_curl'],
    notes: 'Chest on incline bench, arms hang straight — peak contraction work',
  },
  {
    id: 'concentration_curl',
    name: 'Concentration Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'biceps_long_head', level: 'primary' },
      { muscle: 'biceps_short_head', level: 'primary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['dumbbell_curl', 'preacher_curl'],
  },
  {
    id: 'jm_press',
    name: 'JM Press',
    type: 'compound',
    pattern: 'horizontal_push',
    difficulty: 'advanced',
    activations: [
      { muscle: 'triceps_long_head', level: 'primary' },
      { muscle: 'triceps_lateral_head', level: 'primary' },
      { muscle: 'triceps_medial_head', level: 'primary' },
      { muscle: 'mid_chest', level: 'secondary' },
    ],
    equipment: ['barbell', 'bench_flat'],
    alternativeIds: ['close_grip_bench_press', 'skull_crusher'],
    notes: 'Hybrid skull crusher / close-grip bench — heavy tricep loading',
  },
  {
    id: 'cross_body_hammer',
    name: 'Cross-Body Hammer Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'brachialis', level: 'primary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'forearms', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['hammer_curl', 'incline_dumbbell_curl'],
    notes: 'Specifically targets brachialis — drives arm thickness',
  },

  // SHOULDERS — Y-raise, upright row, cable reverse fly
  {
    id: 'y_raise',
    name: 'Y-Raise',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'lower_traps', level: 'primary' },
      { muscle: 'rear_delts', level: 'secondary' },
      { muscle: 'side_delts', level: 'secondary' },
    ],
    equipment: ['dumbbell'],
    alternativeIds: ['rear_delt_fly', 'face_pull'],
    notes: 'Prone or standing with light weight — lower trap is hard to isolate elsewhere',
  },
  {
    id: 'upright_row',
    name: 'Upright Row',
    type: 'compound',
    pattern: 'vertical_pull',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'side_delts', level: 'primary' },
      { muscle: 'upper_traps', level: 'primary' },
      { muscle: 'biceps_long_head', level: 'secondary' },
      { muscle: 'brachialis', level: 'secondary' },
    ],
    equipment: ['barbell', 'ez_bar'],
    alternativeIds: ['dumbbell_lateral_raise', 'cable_lateral_raise'],
    notes: 'Wide grip safer for shoulders — narrow grip can impinge',
  },
  {
    id: 'cable_reverse_fly',
    name: 'Cable Reverse Fly',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'rear_delts', level: 'primary' },
      { muscle: 'rhomboids', level: 'secondary' },
      { muscle: 'mid_traps', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['rear_delt_fly', 'reverse_pec_deck', 'face_pull'],
  },

  // LEGS — good morning, glute kickback, nordic curl, walking DB lunge
  {
    id: 'good_morning',
    name: 'Good Morning',
    type: 'compound',
    pattern: 'hinge',
    difficulty: 'advanced',
    activations: [
      { muscle: 'hamstrings', level: 'primary' },
      { muscle: 'glutes', level: 'primary' },
      { muscle: 'erectors', level: 'secondary' },
    ],
    equipment: ['barbell', 'squat_rack'],
    alternativeIds: ['romanian_deadlift', 'dumbbell_rdl'],
    notes: 'Bar across upper traps — hinge with slight knee bend',
  },
  {
    id: 'cable_glute_kickback',
    name: 'Cable Glute Kickback',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'glutes', level: 'primary' },
      { muscle: 'hamstrings', level: 'secondary' },
    ],
    equipment: ['cable'],
    alternativeIds: ['hip_thrust', 'walking_lunge'],
  },
  {
    id: 'nordic_curl',
    name: 'Nordic Hamstring Curl',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'advanced',
    activations: [
      { muscle: 'hamstrings', level: 'primary' },
      { muscle: 'glutes', level: 'tertiary' },   // isometric hip-extension hold — no hypertrophy outcome
    ],
    equipment: ['bodyweight', 'glute_ham_developer'],
    alternativeIds: ['leg_curl_lying', 'romanian_deadlift'],
    notes: 'Eccentric-focused; brutal but research-backed for hamstring development',
  },

  // CHEST — dumbbell pullover, cable crossover variants
  {
    id: 'dumbbell_pullover',
    name: 'Dumbbell Pullover',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'lats', level: 'primary' },
      { muscle: 'upper_chest', level: 'secondary' },
      { muscle: 'mid_chest', level: 'secondary' },
      { muscle: 'triceps_long_head', level: 'secondary' },
    ],
    equipment: ['dumbbell', 'bench_flat'],
    alternativeIds: ['straight_arm_pulldown'],
    notes: 'Crosses chest and back work — useful filler when both regions are partial',
  },
  // NOTE: 'high_to_low_cable_fly' was removed in the 2026-06 audit —
  // it duplicated 'cable_crossover_high_to_low'. See docs/exercise-audit.md.

  // CORE — ab wheel, dragon flag (brutal isolations)
  {
    id: 'ab_wheel',
    name: 'Ab Wheel Rollout',
    type: 'compound',
    pattern: 'isolation',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'rectus_abdominis', level: 'primary' },
      { muscle: 'obliques', level: 'secondary' },
      { muscle: 'transverse_abdominis', level: 'primary' },
      { muscle: 'lats', level: 'secondary' },
    ],
    equipment: ['bodyweight'],
    alternativeIds: ['plank', 'hanging_leg_raise'],
  },

  // EXTRA: a few common machine variations
  {
    id: 'leverage_chest_press',
    name: 'Plate-Loaded Chest Press',
    type: 'compound',
    pattern: 'horizontal_push',
    difficulty: 'beginner',
    activations: [
      { muscle: 'mid_chest', level: 'primary' },
      { muscle: 'lower_chest', level: 'secondary' },
      { muscle: 'front_delts', level: 'secondary' },
      { muscle: 'triceps_lateral_head', level: 'secondary' },
      { muscle: 'triceps_medial_head', level: 'secondary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['barbell_bench_press', 'dumbbell_bench_press', 'machine_chest_press'],
  },
  // NOTE: 'cable_pullover' was removed in the 2026-06 audit — it
  // duplicated 'straight_arm_pulldown'. See docs/exercise-audit.md.

  // ============================================================
  // ADDITIONAL FILLERS — added v22 based on user feedback that some
  // muscles had no exercises (abductors) and a common back/glute
  // pattern was missing (hyperextensions).
  // ============================================================

  // HIP ABDUCTORS — selecting "legs" as target wouldn't pick these up
  // before because no exercise hit abductors at all.
  {
    id: 'cable_hip_abduction',
    name: 'Cable Hip Abduction',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'abductors', level: 'primary' },
      { muscle: 'glutes', level: 'secondary' }, // glute medius cross-recruits
    ],
    equipment: ['cable'],
    alternativeIds: ['hip_abduction_machine', 'banded_lateral_walk'],
    notes: 'Ankle strap, stand sideways to cable, abduct leg out',
  },
  {
    id: 'hip_abduction_machine',
    name: 'Seated Hip Abduction Machine',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'abductors', level: 'primary' },
      { muscle: 'glutes', level: 'secondary' },
    ],
    equipment: ['machine'],
    alternativeIds: ['cable_hip_abduction', 'banded_lateral_walk'],
  },
  {
    id: 'banded_lateral_walk',
    name: 'Banded Lateral Walk',
    type: 'isolation',
    pattern: 'isolation',
    difficulty: 'beginner',
    activations: [
      { muscle: 'abductors', level: 'primary' },
      { muscle: 'glutes', level: 'secondary' },
    ],
    equipment: ['resistance_band'],
    alternativeIds: ['cable_hip_abduction', 'hip_abduction_machine'],
    notes: 'Band around knees or ankles, half-squat, step laterally — fries glute medius',
  },

  // BACK EXTENSION / HYPEREXTENSION — multiple flavors depending on
  // how the user sets up. Same movement, very different emphasis.
  {
    id: 'back_extension',
    name: 'Back Extension (45°)',
    type: 'isolation',
    pattern: 'hinge',
    difficulty: 'beginner',
    activations: [
      { muscle: 'erectors', level: 'primary' },
      { muscle: 'glutes', level: 'secondary' },
      { muscle: 'hamstrings', level: 'secondary' },
    ],
    equipment: ['hyperextension_bench'],
    alternativeIds: ['romanian_deadlift', 'good_morning'],
    notes: 'Lock pelvis on pad, extend through spine — emphasizes erectors',
  },
  {
    id: 'glute_focused_hyperextension',
    name: 'Glute-Focused Hyperextension',
    type: 'isolation',
    pattern: 'hinge',
    difficulty: 'intermediate',
    activations: [
      { muscle: 'glutes', level: 'primary' },
      { muscle: 'hamstrings', level: 'primary' },
      { muscle: 'erectors', level: 'secondary' },
    ],
    equipment: ['hyperextension_bench'],
    alternativeIds: ['hip_thrust', 'romanian_deadlift', 'back_extension'],
    notes: 'Round upper back, tuck chin, drive through heels — biases glutes/hams over erectors. Stop just short of full extension.',
  },
];

// Lookup helpers — O(1) access by id
export const EXERCISE_BY_ID: Record<string, Exercise> = Object.fromEntries(
  EXERCISES.map((e) => [e.id, e])
);

export function getExercise(id: string): Exercise | undefined {
  return EXERCISE_BY_ID[id];
}
