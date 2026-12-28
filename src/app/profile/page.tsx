'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getProfile, saveProfile } from '@/repositories/profile';
import { db } from '@/repositories/db';
import { MultiSplitEditor } from '@/components/MultiSplitEditor';
import { AppSettings } from '@/components/AppSettings';
import { TrainingSetupFields } from '@/components/TrainingSetupFields';
import type { UserProfile } from '@/types';

/**
 * PROFILE — training setup (goal, gym, experience), display name, split
 * manager, app settings.
 *
 * Save model: explicit. Local draft until you click Save, so accidental
 * taps don't change recommendations mid-session. The split editor has
 * its own save.
 */
export default function ProfilePage() {
  const router = useRouter();
  const stored = useLiveQuery(() => getProfile());

  const [draft, setDraft] = useState<UserProfile | null>(null);
  const [synced, setSynced] = useState(false);

  // First load syncs storage into the draft; later storage updates are
  // ignored so they don't clobber in-progress edits.
  useEffect(() => {
    if (stored && !synced) {
      setDraft(stored);
      setSynced(true);
    }
  }, [stored, synced]);

  const isDirty = useMemo(() => {
    if (!stored || !draft) return false;
    // Ignore updatedAt: saveProfile stamps a fresh one, so it would
    // never match the draft and the save bar would stick after saving.
    return (
      JSON.stringify({ ...stored, updatedAt: 0 }) !==
      JSON.stringify({ ...draft, updatedAt: 0 })
    );
  }, [stored, draft]);

  if (stored === undefined) {
    return <div className="text-muted">Loading...</div>;
  }

  if (!stored) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">Profile</h1>
        <p className="text-muted">No profile yet — finish onboarding first.</p>
        <Link
          href="/onboarding"
          className="inline-block px-4 py-2 bg-accent text-accent-foreground rounded-md text-sm"
        >
          Go to onboarding →
        </Link>
      </div>
    );
  }

  if (!draft) return null; // sync still pending

  const update = (patch: Partial<UserProfile>) =>
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));

  const onReset = async () => {
    if (!confirm('Reset profile and re-do onboarding? Your workout history is kept.')) return;
    await db.profile.clear();
    router.push('/onboarding');
  };

  return (
    <div className="space-y-6 pb-24">
      <header>
        <h1 className="font-display text-5xl font-black tracking-tight">Profile.</h1>
        <p className="text-sm text-muted mt-1">
          Your training setup, split, and app settings.
        </p>
      </header>

      <Section title="Training setup">
        <TrainingSetupFields
          goal={draft.goal}
          gym={draft.gym}
          experience={draft.experience}
          onChange={update}
        />
      </Section>

      <Section title="Display name">
        <input
          type="text"
          value={draft.name ?? ''}
          onChange={(e) => update({ name: e.target.value })}
          placeholder="What should we call you?"
          className="w-full px-3 py-2 rounded-md border border-line bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent"
        />
      </Section>

      <Section title="Training split">
        <p className="text-xs text-muted mb-4">
          Save multiple splits and switch the active one (the recommender
          uses the active split). Tap a day to set its label and muscle
          groups.
        </p>
        <MultiSplitEditor />
      </Section>

      <Section title="Settings">
        <AppSettings />
      </Section>

      <div className="pt-2">
        <button
          onClick={onReset}
          className="text-sm text-muted hover:text-rose-500 dark:hover:text-rose-400 underline-offset-2 hover:underline"
        >
          Reset profile and re-do onboarding
        </button>
      </div>

      {isDirty && (
        <div className="fixed bottom-[68px] left-0 right-0 z-30 bg-surface border-t border-line shadow-lg">
          <div className="max-w-[430px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="text-sm text-muted">Unsaved changes</div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setDraft(stored)}
                className="px-4 py-2 text-sm text-content hover:bg-surface-muted rounded-md"
              >
                Discard
              </button>
              <button
                onClick={() => saveProfile(draft)}
                className="px-4 py-2 bg-accent text-accent-foreground text-sm rounded-md font-medium"
              >
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xs uppercase tracking-wide text-muted font-semibold mb-2">
        {title}
      </h2>
      <div className="rounded-lg border border-line bg-surface p-4">{children}</div>
    </section>
  );
}
