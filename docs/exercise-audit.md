# Exercise Database Audit

Audit of all 90 exercises' activation tags against ExRx.net
classifications and hypertrophy/EMG literature. Started 2026-06-10.

## Methodology

**Source hierarchy** (strongest last word wins):

1. **ExRx.net** — baseline. Anatomy-based Target / Synergist / Stabilizer
   classification maps onto our primary / secondary / tertiary scheme.
   Note: ExRx blocks automated fetches; classifications verified via
   search snippets and cross-referenced mirrors.
2. **EMG studies** — tiebreaker only (amplitude ≠ hypertrophy stimulus;
   surface EMG has crosstalk issues).
3. **Longitudinal / regional hypertrophy studies** — sparse but
   strongest evidence where available (e.g., Rodríguez-Ridao 2021 bench
   angle EMG; regional chest growth literature).

**Mapping convention:**
- ExRx Target → `primary`
- ExRx Synergist → `secondary` (unless literature demotes it)
- ExRx Stabilizer / Dynamic Stabilizer → `tertiary` or omitted per
  curation principle #3 (only list where hypertrophy is a real outcome)

**House conventions adopted during audit:**
- ExRx's "sternal head" spans our `mid_chest` + `lower_chest`; "clavicular
  head" = `upper_chest`.
- Pressing movements tag `triceps_lateral_head` + `triceps_medial_head`
  secondary (both uniarticular heads extend the elbow). The long head is
  biarticular and contributes little to presses — omitted except dips
  (shoulder-extension component).
- Flys/pec-deck tag `front_delts` secondary (ExRx lists anterior deltoid
  as synergist in horizontal adduction). Exception: high-to-low path is
  shoulder *extension* + adduction — anterior delt (a flexor) is not a
  synergist there.

Verdicts: ✓ = keep as-is, ✏️ = changed (rationale given), 🗑 = removed.

---

## CHEST (14 entries) — audited 2026-06-10

| Exercise | Verdict | Change |
|---|---|---|
| barbell_bench_press | ✏️ | + upper_chest secondary |
| incline_barbell_press | ✏️ | + mid_chest secondary, + triceps_medial secondary |
| incline_dumbbell_press | ✏️ | same as incline barbell |
| dumbbell_bench_press | ✏️ | + lower_chest secondary, + triceps_medial secondary |
| decline_press | ✏️ | + mid_chest, front_delts, triceps_medial secondary |
| dip | ✓ | — |
| machine_chest_press | ✏️ | + lower_chest secondary, + triceps_medial secondary |
| cable_fly_mid | ✏️ | + front_delts secondary |
| low_to_high_cable_fly | ✏️ | + front_delts secondary |
| cable_crossover_high_to_low | ✏️ | + mid_chest secondary (merged from duplicate) |
| high_to_low_cable_fly | 🗑 | duplicate of cable_crossover_high_to_low |
| pushup | ✏️ | + triceps_medial secondary |
| pec_deck | ✏️ | + front_delts secondary |
| leverage_chest_press | ✏️ | + triceps_medial secondary |

### Rationale

**barbell_bench_press** — ExRx target: pec major (sternal); synergists:
pec major (clavicular), anterior deltoid, triceps. Our entry was missing
the clavicular synergist. Rodríguez-Ridao 2021 (bench angle EMG) shows
flat bench produces meaningful upper-chest activation, just less than
incline. Added `upper_chest` secondary.

**incline presses** — ExRx target: clavicular; synergists: anterior
deltoid, triceps. Rodríguez-Ridao 2021: at 30° the sternal head still
shows substantial activation. Added `mid_chest` secondary. Triceps
tagging standardized (lateral + medial) per house convention.

**dumbbell_bench_press / machine_chest_press** — brought in line with
barbell flat bench (same movement pattern, same ExRx classification):
sternal head spans mid + lower chest.

**decline_press** — was thinnest entry in the section (primary + one
secondary). ExRx decline bench synergists include anterior deltoid and
triceps; sternal head spans mid chest too. Filled out.

**dip** — already matched ExRx (target sternal/lower; synergists
triceps, anterior delt). Long-head triceps tag justified by the
shoulder-extension component, unique among presses. Kept.

**flys (mid, low-to-high, pec deck)** — ExRx lists anterior deltoid as
synergist for all horizontal-adduction flys. Added `front_delts`
secondary. Biceps short head is only a dynamic stabilizer — omitted per
principle #3.

**high-to-low duplicate** — `cable_crossover_high_to_low` (v1 entry,
referenced by dip + chest dip alternativeIds) and `high_to_low_cable_fly`
(added later, referenced by nothing) are the same movement. Merged the
newer entry's better tag (`mid_chest` secondary) into the older ID and
deleted the newer one. Note: any user logs referencing the deleted ID
fall back to the existing orphaned-log display path. `front_delts` NOT
added here — downward path is shoulder extension, where the anterior
delt is antagonist, not synergist.

**pushup** — matches ExRx (≈ bench press classification + core
stabilization). Triceps standardized; `rectus_abdominis` tertiary kept.
