import type { Muscle } from '@/types';

/**
 * MUSCLE → BODY-MUSCLES REGION ID MAP
 * ====================================
 *
 * The `body-muscles` library uses ID strings like `chest-upper-left`,
 * `biceps-right`, `glute-left`. Each muscle in our internal model
 * (27 total) maps to ONE OR MORE body-muscles region IDs — typically
 * a left/right pair, sometimes just a single central region.
 *
 * Why one→many: Our exercise data has no left/right granularity (we
 * log "barbell bench press," not "right-side barbell bench press"),
 * so we always activate left and right at equal intensity. The map
 * just enumerates which library IDs share our internal muscle's data.
 *
 * IMPORTANT — IDs below are MY BEST GUESS based on the published
 * library docs, which only show examples like `biceps-left` and
 * `chest-upper-right`. The full ID list isn't published; I had to
 * infer the naming pattern. THIS WILL NEED VERIFICATION at runtime.
 *
 * If the body-muscles library uses different IDs (e.g., `bicep-left`
 * without the s, or `chestUpperLeft` camelCase), the BodyMap
 * component will log unmapped IDs to the console. Fix them here in
 * one place — no other files need to change.
 *
 * The MUSCLE_GROUPS export from body-muscles: Head & Neck, Shoulders,
 * Arms, Chest, Back, Abdominals, Legs, Hands & Feet.
 *
 * Side strategy: every internal muscle expands to BOTH sides (left+right).
 * Central muscles (abs, obliques) get a single ID without a side suffix.
 */

/** body-muscles region ID. Branded as a string for type clarity. */
export type BodyMusclesRegionId = string;

/**
 * Map an internal Muscle to all body-muscles region IDs it should
 * paint. Returns an array of IDs (most muscles → 2: left and right).
 */
export const MUSCLE_TO_REGIONS: Record<Muscle, readonly BodyMusclesRegionId[]> = {
  // CHEST — three vertical zones, left+right each
  upper_chest: ['chest-upper-left', 'chest-upper-right'],
  mid_chest: ['chest-middle-left', 'chest-middle-right'],
  lower_chest: ['chest-lower-left', 'chest-lower-right'],

  // BACK — lats are split upper/lower; traps are upper/mid/lower
  lats: ['lats-upper-left', 'lats-upper-right', 'lats-lower-left', 'lats-lower-right'],
  upper_traps: ['traps-upper-left', 'traps-upper-right'],
  mid_traps: ['traps-mid-left', 'traps-mid-right'],
  lower_traps: ['traps-lower-left', 'traps-lower-right'],
  // Library doesn't expose rhomboids separately — they sit under the
  // mid traps anatomically. Map to mid traps so rhomboid stimulus
  // shows up visually rather than disappearing.
  rhomboids: ['traps-mid-left', 'traps-mid-right'],
  // Erectors split into erector spinae + quadratus lumborum (QL)
  erectors: [
    'lower-back-erectors-left',
    'lower-back-erectors-right',
    'lower-back-ql-left',
    'lower-back-ql-right',
  ],

  // SHOULDERS — three delt heads. Library uses "shoulder-{head}-{side}" naming.
  front_delts: ['shoulder-front-left', 'shoulder-front-right'],
  side_delts: ['shoulder-side-left', 'shoulder-side-right'],
  // Rear delts probably use the back-view naming
  rear_delts: ['shoulder-back-left', 'shoulder-back-right'],

  // ARMS — biceps + triceps as single regions in this library
  // (no head-level granularity), so all three biceps/triceps heads
  // collapse into the same library IDs.
  biceps_long_head: ['biceps-left', 'biceps-right'],
  biceps_short_head: ['biceps-left', 'biceps-right'],
  brachialis: ['biceps-left', 'biceps-right'],
  triceps_long_head: ['triceps-left', 'triceps-right'],
  triceps_lateral_head: ['triceps-left', 'triceps-right'],
  triceps_medial_head: ['triceps-left', 'triceps-right'],
  // Forearms split into flexors/extensors
  forearms: [
    'forearm-flexors-left',
    'forearm-flexors-right',
    'forearm-extensors-left',
    'forearm-extensors-right',
  ],

  // LEGS — library uses simpler naming
  quads: ['quads-left', 'quads-right'],
  hamstrings: [
    'hamstrings-medial-left',
    'hamstrings-medial-right',
    'hamstrings-lateral-left',
    'hamstrings-lateral-right',
  ],
  glutes: [
    'gluteus-maximus-left',
    'gluteus-maximus-right',
    'gluteus-medius-left',
    'gluteus-medius-right',
  ],
  calves: [
    'calves-gastroc-medial-left',
    'calves-gastroc-medial-right',
    'calves-gastroc-lateral-left',
    'calves-gastroc-lateral-right',
    'calves-soleus-left',
    'calves-soleus-right',
  ],
  adductors: ['adductors-left', 'adductors-right'],
  abductors: ['abductors-left', 'abductors-right'],

  // CORE — abs proper (upper+lower 6-pack), obliques
  rectus_abdominis: ['abs-upper-left', 'abs-upper-right', 'abs-lower-left', 'abs-lower-right'],
  obliques: ['obliques-left', 'obliques-right'],
  // Transverse abdominis isn't externally visible — share with abs
  transverse_abdominis: ['abs-lower-left', 'abs-lower-right'],
};

/**
 * Reverse lookup — given a clicked region ID, return the internal
 * muscle(s) it represents. Used for click events to drive the
 * "show me exercises that target this muscle" filter.
 */
export const REGIONS_TO_MUSCLES: Map<BodyMusclesRegionId, Muscle[]> = (() => {
  const m = new Map<BodyMusclesRegionId, Muscle[]>();
  for (const [muscle, regions] of Object.entries(MUSCLE_TO_REGIONS) as Array<
    [Muscle, readonly BodyMusclesRegionId[]]
  >) {
    for (const region of regions) {
      const list = m.get(region) ?? [];
      list.push(muscle);
      m.set(region, list);
    }
  }
  return m;
})();
