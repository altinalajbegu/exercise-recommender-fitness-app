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

---

## BACK + HINGE (21 entries) — audited 2026-06-10

| Exercise | Verdict | Change |
|---|---|---|
| deadlift | ✏️ | hamstrings primary→secondary; + quads secondary |
| pullup | ✏️ | + brachialis secondary; rear_delts tertiary→secondary |
| chinup | ✏️ | biceps primary→secondary; + rhomboids, mid_traps, rear_delts secondary |
| lat_pulldown | ✏️ | + brachialis, rear_delts secondary |
| barbell_row | ✏️ | + brachialis secondary |
| chest_supported_row | ✏️ | + brachialis secondary |
| seated_cable_row | ✏️ | lats secondary→primary; + brachialis secondary |
| t_bar_row | ✏️ | + brachialis secondary |
| single_arm_dumbbell_row | ✏️ | + brachialis, rear_delts secondary |
| face_pull | ✓ | — |
| straight_arm_pulldown | ✏️ | + triceps_long_head secondary (merged from duplicate) |
| shrug / barbell_shrug | ✓ | — |
| reverse_pec_deck | ✓ | — |
| romanian_deadlift | ✏️ | + forearms secondary |
| kelso_shrug | ✓ | — |
| meadows_row | ✏️ | + brachialis secondary |
| rack_pull | ✏️ | lats primary→secondary; + upper_traps, hamstrings secondary |
| inverted_row | ✏️ | + brachialis secondary |
| good_morning | ✏️ | erectors primary→secondary |
| cable_pullover | 🗑 | duplicate of straight_arm_pulldown |
| back_extension / dumbbell_pullover | ✓ | — |

### Rationale

**deadlift** — ExRx: target gluteus maximus; synergists quadriceps,
adductor magnus, hamstrings (top half); erector spinae is a *stabilizer*
(isometric). Two changes: hamstrings demoted to secondary (they barely
change length — hip extends while knee extends; RDL is the hamstring
deadlift), quads added secondary (knee extension off the floor is real).
**Documented deviation from ExRx:** erectors kept PRIMARY despite
stabilizer classification — heavy isometric loading demonstrably grows
erectors, and demoting them would make the app claim deadlifts don't
train the low back, which fails the sanity test. Same reasoning keeps
lats/traps secondary (isometric but heavily loaded).

**vertical pulls (pullup, chinup, lat_pulldown)** — ExRx synergists
include brachialis, posterior deltoid, rhomboids, traps for all of
these; our entries were inconsistent. Brachialis matters most in
pronated grips (biceps is mechanically disadvantaged when pronated).
Chinup's biceps-as-PRIMARY demoted to secondary: per our own scheme
definition, primary = the joint action the exercise is designed around,
and a chinup is designed around shoulder extension/adduction. EMG shows
chinup biceps activation rivals curls — the note preserves that coaching
point — but Youdas 2010 found pullup-vs-chinup biceps differences
smaller than gym folklore claims. Also filled in the upper-back
secondaries that pullup had but chinup mysteriously lacked.

**rows** — all rows gained `brachialis` secondary (elbow flexion under
load in every row; ExRx lists it consistently). seated_cable_row's lats
promoted to primary: the narrow neutral-grip row pulls into shoulder
extension, the lat's strongest line — Lehman 2004 EMG shows lat
activation comparable to pulldowns. The chest-supported row keeps its
upper-back bias (elbows-out path).

**rack_pull** — lats demoted from primary (isometric, same logic as
deadlift but lats don't pass the deviation test there either — they
never primary in any deadlift variant). Added upper_traps and hamstrings
secondary: above-knee pulls are famously a trap loader, and the hip
extension top half still involves hamstrings per ExRx.

**good_morning** — brought in line with romanian_deadlift (same hinge
pattern, same muscle behavior): hamstrings + glutes primary, erectors
secondary (isometric). Having RDL and GM disagree on erector level was
an internal inconsistency.

**romanian_deadlift** — added forearms secondary per curation principle
#3's own carve-out ("deadlifts at high load"); the conventional deadlift
entry already had it and RDL grip demand is comparable.

**straight-arm pulldown duplicate** — `cable_pullover` ("Straight-Arm
Cable Pullover") is the same movement as `straight_arm_pulldown`,
referenced by nothing. Its better tag (triceps_long_head secondary —
shoulder extension with locked elbow loads the long head, consistent
with dumbbell_pullover) merged into the surviving entry.

---

## SHOULDERS (11 entries) — audited 2026-06-10

| Exercise | Verdict | Change |
|---|---|---|
| overhead_press | ✏️ | triceps_long→triceps_medial secondary; + lower_traps tertiary |
| seated_dumbbell_press | ✏️ | + triceps_medial, upper_chest secondary; + lower_traps tertiary |
| machine_shoulder_press | ✏️ | + triceps_medial, upper_chest secondary; + lower_traps tertiary |
| dumbbell_lateral_raise | ✏️ | + front_delts, upper_traps tertiary |
| cable_lateral_raise | ✏️ | + front_delts, upper_traps tertiary |
| machine_lateral_raise | ✏️ | + front_delts, upper_traps tertiary |
| rear_delt_fly | ✏️ | + rhomboids secondary |
| front_raise | ✏️ | + upper_chest secondary |
| y_raise | ✓ | — |
| upright_row | ✏️ | + brachialis secondary |
| cable_reverse_fly | ✓ | — |

### Rationale

**overhead presses** — ExRx (DB shoulder press): synergists include
lateral deltoid, triceps, clavicular pec major, middle + lower
trapezius. Three fixes: (1) triceps standardized to lateral + medial
per house pressing convention — the long head simultaneously lengthens
at the shoulder and shortens at the elbow during OHP, staying
near-isometric, so tagging it secondary overstated its stimulus;
(2) upper_chest secondary added to seated/machine variants (standing
already had it) — clavicular fibers assist shoulder flexion in all
press variants, not just standing; (3) lower_traps added TERTIARY, not
secondary, despite ExRx's synergist listing: scapular upward rotation
is real dynamic work but tertiary keeps it out of weekly-volume
counting, where it would mislead more than inform.

**lateral raises** — ExRx: synergists anterior deltoid, supraspinatus,
mid/lower trapezius. Added front_delts and upper_traps as TERTIARY
(documented demotion): both demonstrably fire, but counting lateral
raises toward front-delt or trap weekly volume would distort the
recommender — nobody's front delts grow from lateral raises in
practice. Supraspinatus isn't in our muscle list (deliberate — rotator
cuff granularity is out of scope).

**rear_delt_fly** — added rhomboids secondary: ExRx lists it, and
cable_reverse_fly (the same movement on a cable) already had it.
Internal inconsistency, same fix pattern as chinup/pullup.

**front_raise** — ExRx synergist: clavicular pec major. Added
upper_chest secondary — shoulder flexion against load is exactly what
the clavicular fibers do.

**upright_row** — added brachialis secondary, consistent with every
other elbow-flexion-under-pronated-grip movement in the database.

---

## ARMS — BICEPS + TRICEPS (18 entries) — audited 2026-06-10

### Biceps (9 entries)

| Exercise | Verdict | Change |
|---|---|---|
| barbell_curl | ✓ | — |
| ez_bar_curl | ✏️ | + forearms secondary |
| dumbbell_curl | ✏️ | + forearms secondary |
| incline_dumbbell_curl | ✏️ | + brachialis secondary |
| preacher_curl | ✓ | — |
| hammer_curl | ✓ | — |
| cable_curl | ✏️ | + brachialis secondary |
| spider_curl | ✓ | — |
| concentration_curl | ✓ | — |

**Curls** — ExRx lists brachialis as a synergist for every elbow-flexion
curl and forearms (brachioradialis/wrist flexors) for supinated barbell
work. Filled the gaps so all curls tag brachialis (it flexes the elbow
regardless of forearm position) and free-weight supinated curls tag
forearms. Did NOT add forearms to cable/preacher (forearm involvement is
minimal when the path is supported or the load line is constant).
Long-vs-short head bias (incline = long, preacher/spider/cable = short)
is biomechanically sound — shoulder position determines which head is
lengthened — and left intact.

### Triceps (9 entries, incl. close_grip & jm_press)

| Exercise | Verdict | Change |
|---|---|---|
| close_grip_bench_press | ✏️ | + triceps_long_head secondary |
| tricep_pushdown | ✓ | — |
| rope_pushdown | ✓ | — |
| overhead_tricep_extension | ✏️ | + triceps_medial_head secondary |
| cable_overhead_tricep_extension | ✏️ | + triceps_medial_head secondary |
| skull_crusher | ✏️ | + triceps_medial_head secondary |
| jm_press | ✓ | — |
| cross_body_hammer | ✓ | — |

**pushdowns** — kept lateral primary / medial secondary. The long head
is shortened at the shoulder (arm at side) and contributes least; ExRx
lists all three but our two-tier split reflects the real bias. Left as-is.

**overhead & skull extensions** — were missing the medial head. Maeo
2023 (overhead vs neutral elbow extension, 12-wk hypertrophy) found the
medial AND lateral heads grew 1.4× more in the overhead position
alongside the long head's 1.5×. The medial head is a workhorse in all
elbow extension regardless of shoulder angle — its omission understated
these as long+lateral-only. Added medial secondary.

**close_grip_bench_press** — added long_head secondary. It's still a
press (shoulder flexion shortens the long head somewhat), but the
heavier loading vs. isolation extensions means meaningful long-head
stimulus; ExRx lists all three triceps heads. Lateral+medial stay
primary (the press's main extensors).

**jm_press** — already tags all three heads primary. Correct for a
hybrid that loads the long head (skull-crusher component) and the
short-moment-arm heads (close-grip component) hard. Kept.

---

## LEGS (17 entries) — audited 2026-06-13

| Exercise | Verdict | Change |
|---|---|---|
| barbell_squat | ✏️ | hamstrings secondary→tertiary |
| front_squat | ✏️ | + adductors secondary; glutes revised 2026-12-28 |
| leg_press | ✓ | glutes revised 2026-12-28 |
| hack_squat_machine | ✓ | glutes revised 2026-12-28 |
| bulgarian_split_squat | ✓ | hamstrings revised 2026-12-28 |
| walking_lunge | ✓ | hamstrings revised 2026-12-28 |
| leg_extension | ✓ | — |
| leg_curl_lying | ✓ | — |
| seated_leg_curl | ✓ | — |
| hip_thrust | ✓ | — |
| dumbbell_rdl | ✓ | — |
| standing_calf_raise | ✓ | — |
| seated_calf_raise | ✓ | — |
| nordic_curl | ✏️ | glutes secondary→tertiary |
| cable_hip_abduction | ✓ | — |
| hip_abduction_machine | ✓ | — |
| banded_lateral_walk | ✓ | — |

### Rationale

**barbell_squat** — ExRx target quadriceps; synergists gluteus maximus,
adductor magnus, soleus; **hamstrings are dynamic stabilizers**, not
synergists. The hamstrings co-contract but barely change length (hip and
knee extend together — the same Lombard's-paradox logic that demoted
deadlift hamstrings). Demoted to tertiary so the recommender stops
counting back squats toward hamstring weekly volume. Erectors kept
secondary (ExRx calls them stabilizers, but the same heavy-axial-load
reasoning from the deadlift deviation applies — they grow from squatting).
Soleus omitted per principle #3 (no calf hypertrophy outcome).

**front_squat** — ExRx synergists include adductor magnus; it was
missing. Added adductors secondary. Kept rectus_abdominis SECONDARY
(unusual for our scheme, but the front rack's anterior-core bracing
demand is the defining feature of the lift — this is a real outcome, not
just stabilization). Hamstrings deliberately omitted: even less involved
than the back squat given the more vertical torso.

**leg curls (lying + seated)** — left hamstrings-primary-only despite
ExRx listing gastrocnemius/sartorius/gracilis as synergists. Per
principle #3, none produce a hypertrophy outcome worth counting. The
seated-vs-lying stretch distinction in the notes is sound (Maeo 2021
found seated leg curl grew hamstrings ~1.7× more than lying — biarticular
stretch at the hip).

**nordic_curl** — glutes demoted to tertiary. The Nordic is near-pure
knee flexion; the glutes work isometrically to hold hip extension but
don't grow from it. Same principle-#3 reasoning as the squat hamstrings.

**calf raises** — `calves` is a single muscle in our taxonomy (no
gastroc/soleus split), so standing and seated both tag it primary. The
notes carry the gastroc-vs-soleus coaching distinction. No data change
possible without a taxonomy change (out of scope).

**hip abduction trio** — abductors primary, glutes secondary is correct:
the upper gluteus maximus fibers and glute medius assist abduction, and
our taxonomy separates `abductors` (medius/minimus) from `glutes`
(maximus). Conservative and accurate. Kept.

---

## CORE (6 entries) — audited 2026-06-13

| Exercise | Verdict | Change |
|---|---|---|
| hanging_leg_raise | ✓ | — (documented limitation) |
| cable_crunch | ✓ | — |
| plank | ✓ | — |
| pallof_press | ✓ | — |
| russian_twist | ✓ | — |
| ab_wheel | ✓ | — |

The cleanest section in the database — every entry passed without
changes. Notable points:

**hanging_leg_raise** — biomechanically this is *hip flexion* (iliopsoas
does most of the work), with the rectus abdominis flexing the spine /
posteriorly tilting the pelvis at the top. Our taxonomy has no hip-flexor
muscle (deliberately — iliopsoas hypertrophy isn't a training goal), so
`rectus_abdominis` primary is the correct pragmatic tag for the
trainable target. `transverse_abdominis` secondary (anti-swing bracing)
and `forearms` tertiary (dead-hang grip) are both well-judged. Kept.

**cable_crunch** — deliberately rectus-only. A straight (non-twisting)
crunch is pure spinal flexion; the obliques fire as minor stabilizers
but produce no hypertrophy outcome, so omitting them is *more* consistent
with curation principle #3 than adding a token tertiary. This is the
database's one "pure loaded rectus" movement, which is a useful property
for the recommender. Kept.

**ab_wheel** — the `lats` secondary is a sharp call by the original
author: shoulder extension pulls the wheel back, genuinely loading the
lats. The dual `rectus_abdominis` + `transverse_abdominis` primary
reflects dynamic anti-extension (rectus does visible work, TVA braces) —
consistent with the plank's TVA-primary isometric framing. Kept.

**Note on `transverse_abdominis`** — tagged across plank / pallof /
ab_wheel as a *coverage* concept (core stability), not a hypertrophy
target. The app's muscle-coverage model legitimately includes stability
work, so this is intentional, not an error.

---

## AUDIT SUMMARY

All 6 regions complete (chest, back+hinge, shoulders, arms, legs, core).

| Region | Entries | Changed | Removed |
|---|---|---|---|
| Chest | 14 | 13 | 1 |
| Back + hinge | 21 | 15 | 1 |
| Shoulders | 11 | 9 | 0 |
| Arms | 18 | 8 | 0 |
| Legs | 17 | 3 | 0 |
| Core | 6 | 0 | 0 |
| **Total** | **87*** | **48** | **2** |

\* Region counts overlap (e.g. RDL/hip-thrust appear under both
back+hinge and legs); the database holds **88 unique exercises** after
removing 2 duplicates (started at 90).

### Systematic issues found

1. **Missing secondaries on compounds** (the dominant problem). Brachialis
   absent from nearly every row and pull; cross-region chest fibers
   (clavicular/sternal) missing from presses; medial triceps head missing
   from extensions. The data was *too sparse*, causing the coverage engine
   to undercount compound-lift stimulus.
2. **Two exact duplicates** (high_to_low_cable_fly, cable_pullover) — both
   later additions that re-created existing movements under new IDs.
3. **A few over-generous primaries** — chinup biceps, rack_pull lats,
   good_morning erectors, squat hamstrings — where a muscle was tagged at
   a higher level than its actual length-change / hypertrophy role.
4. **Internal inconsistencies** — paired movements (pullup/chinup,
   rear_delt_fly/cable_reverse_fly, RDL/good_morning) that disagreed on
   the same muscle's level despite near-identical mechanics.

### Convention established for future entries

Tag from ExRx Target→primary / Synergist→secondary / Stabilizer→tertiary,
then apply principle #3 (omit muscles with no hypertrophy outcome) and the
length-change test (a muscle that co-contracts isometrically without
changing length is tertiary at most, even if heavily loaded — with the
documented exception of heavy axial erector loading).

---

## ALGORITHM IMPACT (does the recommender need rebuilding?)

Ran the recommender against the corrected data across representative
scenarios. **Verdict: the algorithm is sound — no rebuild needed.** The
corrected data makes it behave *more* correctly. One tuning finding worth
the owner's attention (below).

### Evidence the data fix improved behavior

- **Legs after a squat** now surfaces Romanian Deadlift as the #1 pick.
  Demoting squat hamstrings to tertiary means squats no longer count
  toward hamstring volume, so the genuine hamstring gap pulls a hinge to
  the top — exactly right. Before the audit, the squat's phantom
  hamstring credit would have suppressed this.
- **Chest day** ranks bench → flies → pullover → pec deck with healthy
  diversity; the duplicate removal means only one high-to-low crossover
  appears (previously two near-identical entries competed).
- **Chest+triceps day** correctly interleaves presses, JM press, dip,
  fly, and overhead extension.

### Finding: variant dedup is too coarse for isolations (TUNING, not a bug)

A dedicated **biceps day returns only 2 cards** (a curl group with ~9
collapsed alternatives, plus pull-up). Reason: every curl shares
`pattern: 'isolation'` and a near-identical primary/secondary muscle set,
so `areVariants` (pattern + 0.7 Jaccard) collapses preacher / incline /
hammer / spider / concentration curls into one concept — ignoring
head-emphasis bias (long vs short vs brachialis) and equipment/angle that
a lifter would consider meaningfully different.

This is a **recommender weight/heuristic question, separate from the data
audit**, and is the owner's call. Options if we revisit:
1. For isolations, require same equipment (not just pattern) to count as
   variants — would separate cable vs dumbbell vs preacher curls.
2. Factor head-emphasis into the similarity key so long-head and
   short-head biased curls stay distinct.
3. Accept it — arm days legitimately have fewer distinct movement
   *concepts*, and the alternatives list still exposes every option.

The audit deliberately does NOT change recommender weights — data
correctness and ranking heuristics are separate concerns.

---

## ADDITIONS — 2026-12-16 (88 → 93 entries)

Found by the recommendation scorecard (`src/lib/scorecard.test.ts`),
which simulates whole sessions per equipment preset. Tagged with the
same method as above (ExRx Target→primary / Synergist→secondary, then
principle #3 and the length-change test). All dumbbell-only so every
gym preset (full / home / dumbbells) gets them.

| Exercise | Gap it closes | Tags |
|---|---|---|
| goblet_squat | Home/dumbbell users had no bilateral squat; beginners lose back squat (advanced) | quads P · glutes S · adductors S |
| dumbbell_wrist_curl | Forearms region had **no** forearm-primary exercise | forearms P |
| reverse_curl | Same; a second forearm movement | forearms P · brachialis P · biceps_long T |
| dumbbell_calf_raise | Home/dumbbell users had no calf exercise (both existing ones are machines) | calves P |
| dumbbell_kickback | Dumbbell preset had one triceps movement | triceps_lateral P · triceps_medial S |

**goblet_squat** — ExRx has no goblet page; it files the closest movement
as Dumbbell Front Squat under Quadriceps (Target). Tagged like
`front_squat` minus its erector/abs entries: those reflect heavy barbell
front-loading, and goblet loads are light (principle #3).

**reverse_curl** — ExRx Barbell Reverse Curl: Target brachioradialis
(our `forearms`), Synergists brachialis + biceps. Brachialis promoted to
primary per the house convention already applied to `hammer_curl` (it's
the prime elbow flexor regardless of forearm position). Biceps demoted
to tertiary: pronation puts it at a mechanical disadvantage, the same
reasoning the audit used for pronated pulling.

**dumbbell_wrist_curl** — ExRx Wrist Curl: Target wrist flexors.

**Not added: reverse wrist curl.** Our model has a single `forearms`
muscle, so a reverse wrist curl (extensors) would read as the same
movement as a wrist curl and the session-repeat rule would hide it.
Worth adding only if `forearms` is ever split into flexors/extensors.

**dumbbell_kickback** — ExRx: Target triceps. Arm at the side/behind
shortens the long head, so tagged exactly like `tricep_pushdown`
(lateral P / medial S), consistent with the pushdown rationale above.

**dumbbell_calf_raise** — ExRx single-leg calf raise: Target
gastrocnemius, Synergist soleus; both are our `calves`.

---

## REVISION — 2026-12-28 (leg lifts, checked against growth studies)

The split squat outscored every squat because it was tagged as training
three muscles. Six tags changed:

| Exercise | Change |
|---|---|
| bulgarian_split_squat, walking_lunge | hamstrings secondary→tertiary |
| leg_press, front_squat, hack_squat_machine, goblet_squat | glutes secondary→primary |

**Split squat and lunge hamstrings** — now the same as the back squat, for
the same reason (the length-change test). No study found measured
hamstring growth from either lift, so this is inferred:

- The same hip and knee action on two legs grew no hamstrings in
  [10 weeks of squats](https://link.springer.com/article/10.1007/s00421-019-04181-y)
  (17 men) and little to none in
  [9 weeks](https://pmc.ncbi.nlm.nih.gov/articles/PMC10593473/) (34 untrained
  adults).
- In lunges the hamstrings
  [never worked while lengthening](https://lup.lub.lu.se/record/9ebdb3bb-a4d5-428d-bf18-9f9d0439c22f)
  (5 athletes).
- In split squats the biceps femoris reached 14–23% of its maximum and the
  outer quad 75–105%
  ([21 athletes](https://pmc.ncbi.nlm.nih.gov/articles/PMC12382192/)).

Against it: hamstrings were
[more active in a single-leg squat than a two-leg one](https://pubmed.ncbi.nlm.nih.gov/20231745/)
(11 athletes), and
[walking lunges raised hamstring strength](https://pubmed.ncbi.nlm.nih.gov/19387378/)
in soccer players. A trial that measures hamstring growth would settle it.

**Leg press glutes** — in
[12 weeks of leg presses](https://doi.org/10.1249/MSS.0000000000003957) the
gluteus maximus grew 15.4% and the quads 4.9% (MRI, 17 untrained adults), so
"assists" undersold it.

**Front, hack and goblet squat glutes** — front squats worked the glutes as
much as back squats in two EMG studies
([13 women](https://pubmed.ncbi.nlm.nih.gov/26252837/),
[10 bodybuilders](https://pmc.ncbi.nlm.nih.gov/articles/PMC7831128)). Nothing
found for the hack or goblet squat: they follow the leg press and front squat.

**Still open: hip_thrust hamstrings** (secondary). The 9-week trial above
found little to no hamstring growth from hip thrusts too. Not changed here: it
doesn't affect which lift comes first, and it would leave hip thrusts without
a swap.
