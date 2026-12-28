import Dexie, { type Table } from 'dexie';
import type {
  WorkoutSession,
  LoggedExercise,
  WeeklySplit,
  UserProfile,
} from '@/types';

/**
 * IndexedDB schema, managed via Dexie.
 *
 * Why Dexie:
 *   - Raw IndexedDB has a callback-hell API; Dexie wraps it in
 *     async/await with full TS support.
 *   - Built-in versioned migrations: when we change the schema,
 *     we add a new `version()` block. Old data migrates automatically.
 *
 * SCHEMA EVOLUTION RULES:
 *   - NEVER mutate an existing version() block once it's shipped
 *     and users have data in it. Create a new version() block.
 *   - The string after each table name is a comma-separated list of
 *     INDEXED fields. The primary key is first; subsequent items
 *     are secondary indexes for fast queries. We don't index every
 *     field — only what we actually query by.
 *   - All other fields just live on the object; they're not indexed
 *     but ARE persisted. Indexes are about query speed.
 *
 * USER PROFILE QUIRK:
 *   - There's only ever ONE profile per local installation. We
 *     could model this as a non-table singleton, but using a tiny
 *     1-row table is simpler — no special storage path, same
 *     repository pattern.
 */

export class FitDatabase extends Dexie {
  sessions!: Table<WorkoutSession, string>;
  loggedExercises!: Table<LoggedExercise, string>;
  splits!: Table<WeeklySplit, string>;
  profile!: Table<UserProfile & { id: string }, string>;
  // `foods` and `meals` still exist in the schema below (versions are
  // immutable history) but are unused since nutrition was cut. Their
  // data is deliberately kept; see src/_archive/nutrition/README.md.

  constructor() {
    super('fitapp');

    // === v1: initial schema ===
    // For each table: primary key first, then secondary indexes.
    // The '&' prefix would mark a unique index — none of our PKs
    // need that beyond being PKs.
    this.version(1).stores({
      sessions: 'id, date',
      loggedExercises: 'id, sessionId, exerciseId, loggedAt',
      splits: 'id, isActive',
      profile: 'id',
      foods: 'id, name, createdAt',
      meals: 'id, date, category, loggedAt',
    });

    // === v2: split arms region into biceps/triceps/forearms ===
    // Existing splits stored with targetRegions: ['arms'] become
    // invalid (the type union no longer accepts 'arms'). Same for
    // any historical sessions' targetRegions field.
    //
    // We migrate by stripping the invalid 'arms' from any record's
    // targetRegions array. Pull-day splits had ['back', 'arms'] —
    // after migration, ['back']. The user re-adds biceps via the
    // split editor or the workout-page region picker. Better than
    // losing all session history.
    this.version(2)
      .stores({
        sessions: 'id, date',
        loggedExercises: 'id, sessionId, exerciseId, loggedAt',
        splits: 'id, isActive',
        profile: 'id',
        foods: 'id, name, createdAt',
        meals: 'id, date, category, loggedAt',
      })
      .upgrade(async (tx) => {
        // Strip 'arms' from session targetRegions
        await tx.table('sessions').toCollection().modify((s: any) => {
          if (Array.isArray(s.targetRegions)) {
            s.targetRegions = s.targetRegions.filter((r: string) => r !== 'arms');
          }
        });
        // Strip 'arms' from each split day's targetRegions
        await tx.table('splits').toCollection().modify((s: any) => {
          if (Array.isArray(s.days)) {
            s.days = s.days.map((d: any) => ({
              ...d,
              targetRegions: Array.isArray(d.targetRegions)
                ? d.targetRegions.filter((r: string) => r !== 'arms')
                : [],
            }));
          }
        });
      });

    // === v3: per-exercise set tracking ===
    // We started recording real `sets` (and `reps`) on each logged
    // exercise. Logs created before this used an implicit 3 sets each
    // (the old SETS_PER_LOGGED_EXERCISE assumption baked into the
    // volume math). Backfill `sets: 3` so historical weekly-volume
    // numbers stay identical to what users already saw. `reps` is left
    // absent — we never recorded it, so there's nothing honest to fill;
    // the UI falls back to the suggested scheme for display.
    //
    // No index changes (sets/reps aren't queried by), so the stores
    // string is unchanged — this block exists purely for the upgrade.
    this.version(3)
      .stores({
        sessions: 'id, date',
        loggedExercises: 'id, sessionId, exerciseId, loggedAt',
        splits: 'id, isActive',
        profile: 'id',
        foods: 'id, name, createdAt',
        meals: 'id, date, category, loggedAt',
      })
      .upgrade(async (tx) => {
        await tx.table('loggedExercises').toCollection().modify((l: any) => {
          if (typeof l.sets !== 'number') l.sets = 3;
        });
      });
  }
}

// Singleton — Dexie handles concurrent connection sharing internally.
// This file is the ONLY place that should construct FitDatabase().
export const db = new FitDatabase();
