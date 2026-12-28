'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { hasProfile, saveProfile } from '@/repositories/profile';
import { TrainingSetupFields } from '@/components/TrainingSetupFields';
import { DEFAULT_GOAL } from '@/lib/goals';
import type { ExperienceLevel, GymSetup, TrainingGoal } from '@/types';

/**
 * Onboarding: three taps. Everything else (name, split, theme) lives in
 * Profile and has sensible defaults.
 */
export default function OnboardingPage() {
  const router = useRouter();

  // If a profile already exists, redirect to the profile editor so a
  // typed /onboarding URL can't overwrite it. "Reset profile" in
  // /profile clears the row before routing here.
  useEffect(() => {
    let cancelled = false;
    hasProfile().then((exists) => {
      if (exists && !cancelled) router.replace('/profile');
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const [setup, setSetup] = useState<{ goal: TrainingGoal; gym: GymSetup; experience: ExperienceLevel }>({
    goal: DEFAULT_GOAL,
    gym: 'full_gym',
    experience: 'intermediate',
  });

  const onSubmit = async () => {
    await saveProfile({ ...setup, updatedAt: Date.now() });
    router.push('/');
  };

  return (
    <div className="space-y-6 pt-4 pb-8">
      <header>
        <h1 className="font-display text-4xl font-black tracking-tight">
          Set up<span className="text-accent">.</span>
        </h1>
        <p className="text-sm text-muted mt-1">
          Three questions so recommendations fit your goal and gym. Change them anytime in Profile.
        </p>
      </header>

      <TrainingSetupFields
        goal={setup.goal}
        gym={setup.gym}
        experience={setup.experience}
        onChange={(patch) => setSetup((s) => ({ ...s, ...patch }))}
      />

      <button
        onClick={onSubmit}
        className="w-full px-5 py-3 bg-accent text-accent-foreground rounded-pill font-semibold active:scale-[0.97] transition-transform"
      >
        Start training →
      </button>
    </div>
  );
}
