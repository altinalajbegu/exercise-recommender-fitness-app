import { db } from './db';
import { DEFAULT_GOAL } from '@/lib/goals';
import type { UserProfile } from '@/types';

/**
 * PROFILE REPOSITORY
 *
 * The user profile is a singleton. We store it as a single-row table
 * with PK 'me' to keep the storage abstraction uniform.
 *
 * Profiles created before 2026-12 hold body stats / macro settings
 * (nutrition was cut) and lack gym/experience. getProfile() fills the
 * training defaults and passes legacy fields through untouched, so a
 * save never silently drops old data.
 */

const PROFILE_PK = 'me';

export async function getProfile(): Promise<UserProfile | null> {
  const row = await db.profile.get(PROFILE_PK);
  if (!row) return null;
  // Strip the synthetic 'id' field we added for storage.
  const { id: _id, ...profile } = row;
  return {
    ...profile,
    // Absent on older rows despite the type.
    goal: profile.goal ?? DEFAULT_GOAL,
    gym: profile.gym ?? 'full_gym',
    experience: profile.experience ?? 'intermediate',
  };
}

export async function saveProfile(p: UserProfile): Promise<void> {
  await db.profile.put({ ...p, id: PROFILE_PK, updatedAt: Date.now() });
}

/**
 * True if a profile has been completed. Used by the app entry point
 * to decide whether to route to onboarding.
 */
export async function hasProfile(): Promise<boolean> {
  return (await getProfile()) !== null;
}
