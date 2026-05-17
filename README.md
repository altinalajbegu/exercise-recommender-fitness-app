# Fit

A body-aware fitness tracker that combines a muscle-coverage workout
recommender with AI-powered nutrition logging. Local-first — your
data lives in your browser, no account required.

This is a portfolio project. It's a working MVP, not a polished
consumer product.

---

## What it does

**Workout side.** Pick the muscle regions you want to train today
(chest, back, shoulders, etc.). The app shows a body map and a list
of recommended exercises ranked by how well they fill your remaining
coverage gaps. As you log exercises, the body map updates in real
time — muscles light up from blue → violet → pink → emerald as
coverage accumulates.

The recommender accounts for:

- Per-session coverage (how much each muscle has been trained
  *this session*, weighted by activation level)
- Weekly volume (Schoenfeld 2017's ~10 sets/week hypertrophy floor)
- Recent exercise history (a built-in penalty against repeating the
  same exercise within a week — variety is good)
- Sequencing (compounds early, isolations late)
- Wrong-region penalties (e.g., bent-over row gets penalized on a
  pure push day because its primary movers are out of target)

**Nutrition side.** Describe what you ate in natural language ("two
slices of pepperoni pizza", "chicken bowl with rice and veggies").
The app sends this to Claude Haiku via the Anthropic API and gets
back estimated macros (calories, protein, carbs, fat). A demo mode
returns hardcoded examples if no API key is set, so reviewers can
try the feature without setting one up.

**Dashboard.** Calorie ring, today's training status, last 7 days
calendar, top 5 muscles by weekly volume.

---

## Stack

- **Next.js 15** (App Router) + **React 19**
- **TypeScript** throughout — including a separate "pure logic"
  `tsconfig.logic.json` for files that have no DOM/React deps,
  so the recommender stays testable without a browser
- **Tailwind CSS** for styling
- **Dexie** (IndexedDB wrapper) for local persistence — profile,
  sessions, logged exercises, meals all live in the browser
- **react-body-highlighter** for the body map SVG
- **Anthropic SDK** for macro estimation via direct browser calls

---

## Running locally

You'll need Node 18+ and npm.

```bash
npm install --legacy-peer-deps
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). First run will
prompt you through onboarding (sex, age, weight, height, activity
level, goal) to compute your calorie and macro targets.

For the AI nutrition estimation: get an Anthropic API key from
[console.anthropic.com](https://console.anthropic.com), then paste it
in Settings. The key stays in `localStorage` and is sent directly to
Anthropic's API — never to any other server. Demo mode works
without a key.

`--legacy-peer-deps` is needed because React 19 is still new and a
couple of dependencies haven't updated their peer deps yet.

---

## Architecture

Three layers, deliberately decoupled:

1. **Pure logic** (`src/lib/`, `src/data/`, `src/types/`). No I/O,
   no React. Includes the recommender, the coverage engine, the
   exercise database, and the set/rep scheme derivation. Testable
   in isolation via the logic-only tsconfig.
2. **Repository layer** (`src/repositories/`). The seam between UI
   and storage. Today this means Dexie/IndexedDB; tomorrow it could
   mean a backend API, and the UI layer wouldn't notice.
3. **UI** (`src/app/`, `src/components/`). Next.js pages and shared
   React components. Pulls from repositories via Dexie's
   `useLiveQuery` for reactive reads.

The split lets the recommender and coverage logic stay framework-
agnostic.

---

## What's intentional and what's not

**Intentional choices:**

- No exercise set/rep/weight logging. Cardinality of muscle coverage
  is the primary signal; adding set-level granularity would 5x the
  storage and complexity for marginal recommender benefit. Suggested
  schemes are surfaced on recommendation cards as a hint.
- No login / accounts / sync. Local-first by design. Migration to
  cloud is possible (the repository layer is the seam) but not
  scoped for the MVP.
- The body map uses geometric polygon paths from
  `react-body-highlighter` rather than illustrated anatomical SVG.
  Better assets exist behind paid licenses; CC0/MIT options are
  rare and polygon-style. An earlier attempt to swap in the
  `body-muscles` package is archived in
  `src/_archive/body-muscles-attempt/` for future revisit.

**Known rough edges:**

- The exercise database (90 entries) has its primary/secondary
  activation tags assigned by domain knowledge, not validated
  exercise-by-exercise against ExRx and Schoenfeld papers.
- Recovery / fatigue modeling isn't implemented. The recommender
  treats every day as fresh.
- No edit-past-session feature. Sessions are immutable historical
  artifacts (deletable, not editable) — keeps derived state honest.

---

## License

This project is licensed under the MIT License — see `LICENSE` for
details. You may fork, study, and adapt freely, but please don't
redistribute as if it were your own work.
