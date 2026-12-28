# Nutrition (archived 2026-12)

Cut to keep Stimulus focused on one job: recommending the next exercise.
Calorie/macro tracking is a crowded category (MyFitnessPal, Cal AI, etc.)
and it was pulling onboarding toward body stats instead of training.

What's here: the Fuel page, its Dexie repository, the Anthropic macro
estimator, and the keyword demo-mode fallback. The BMR/TDEE/macro target
math lived in `src/repositories/profile.ts`; see git history (branch
`mobile-redesign`) for that version.

Data: the `foods` and `meals` IndexedDB tables were NOT dropped. Existing
entries stay in the browser untouched, so restoring this is a code-only
change.
