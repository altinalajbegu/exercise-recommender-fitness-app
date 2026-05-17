import { EXERCISES, EXERCISE_BY_ID } from './exercises';
import { MUSCLE_REGION } from './muscles';
import type { Exercise } from '@/types';

/**
 * Database integrity validator.
 *
 * Why: hand-curated content drifts. Typos in IDs, dangling
 * alternativeIds, exercises that activate no muscles — these are
 * silent bugs that ruin the recommender. We validate at module
 * load (in dev) and via tests.
 *
 * Each function returns an array of error messages. Empty array
 * = all good. We don't throw — caller decides what to do.
 */

export function validateExerciseIdsUnique(): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const ex of EXERCISES) {
    if (seen.has(ex.id)) {
      errors.push(`Duplicate exercise id: ${ex.id}`);
    }
    seen.add(ex.id);
  }
  return errors;
}

export function validateAlternativeIds(): string[] {
  const errors: string[] = [];
  for (const ex of EXERCISES) {
    for (const altId of ex.alternativeIds) {
      if (!EXERCISE_BY_ID[altId]) {
        errors.push(
          `Exercise "${ex.id}" lists alternative "${altId}" which doesn't exist`
        );
      }
      if (altId === ex.id) {
        errors.push(`Exercise "${ex.id}" lists itself as an alternative`);
      }
    }
  }
  return errors;
}

export function validateActivations(): string[] {
  const errors: string[] = [];
  for (const ex of EXERCISES) {
    if (ex.activations.length === 0) {
      errors.push(`Exercise "${ex.id}" has no muscle activations`);
      continue;
    }
    const hasPrimary = ex.activations.some((a) => a.level === 'primary');
    if (!hasPrimary) {
      errors.push(
        `Exercise "${ex.id}" has no primary muscle — every exercise needs at least one`
      );
    }
    // Check for duplicate muscle entries (same muscle listed twice)
    const muscles = new Set<string>();
    for (const a of ex.activations) {
      if (muscles.has(a.muscle)) {
        errors.push(
          `Exercise "${ex.id}" lists muscle "${a.muscle}" multiple times`
        );
      }
      muscles.add(a.muscle);
      // Sanity: muscle must be in our region map
      if (!MUSCLE_REGION[a.muscle]) {
        errors.push(
          `Exercise "${ex.id}" references unknown muscle "${a.muscle}"`
        );
      }
    }
  }
  return errors;
}

export function validateAll(): string[] {
  return [
    ...validateExerciseIdsUnique(),
    ...validateAlternativeIds(),
    ...validateActivations(),
  ];
}

// Auto-run in dev to surface issues immediately.
// In production builds this is a no-op due to NODE_ENV check.
// The `globalThis as any` access avoids needing @types/node here.
const env = (globalThis as any).process?.env?.NODE_ENV;
if (env !== 'production') {
  const errors = validateAll();
  if (errors.length > 0) {
    // Use console.error so it's loud but doesn't crash dev server
    console.error(
      `[exercise database] ${errors.length} validation error(s):\n` +
        errors.map((e) => `  - ${e}`).join('\n')
    );
  }
}

// Convenience for tests
export function getExerciseCount(): number {
  return EXERCISES.length;
}

export function getExercisesByPrimaryMuscle(): Record<string, Exercise[]> {
  const map: Record<string, Exercise[]> = {};
  for (const ex of EXERCISES) {
    for (const a of ex.activations) {
      if (a.level === 'primary') {
        (map[a.muscle] ||= []).push(ex);
      }
    }
  }
  return map;
}
