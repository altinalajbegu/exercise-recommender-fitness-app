'use client';

import { GYM_SETUPS } from '@/lib/equipment';
import { GOALS } from '@/lib/goals';
import type { ExperienceLevel, GymSetup, TrainingGoal } from '@/types';

/**
 * Goal, gym and experience pickers, shared by onboarding and the profile editor.
 * Native radios (visually hidden) give keyboard + screen-reader support.
 */

const EXPERIENCE: Record<ExperienceLevel, { label: string; hint: string }> = {
  beginner: {
    label: 'Beginner',
    hint: 'Under a year. Skips back squat, deadlift, front squat, good mornings, nordics, JM press.',
  },
  intermediate: { label: 'Intermediate', hint: '1–3 years of consistent training.' },
  advanced: { label: 'Advanced', hint: '3+ years. No exercise restrictions.' },
};

export function TrainingSetupFields({
  goal,
  gym,
  experience,
  onChange,
}: {
  goal: TrainingGoal;
  gym: GymSetup;
  experience: ExperienceLevel;
  onChange: (patch: { goal?: TrainingGoal; gym?: GymSetup; experience?: ExperienceLevel }) => void;
}) {
  return (
    <div className="space-y-6">
      <Choice
        name="goal"
        title="What are you training for?"
        options={GOALS}
        value={goal}
        onChange={(v) => onChange({ goal: v })}
      />
      <Choice
        name="gym"
        title="Where do you train?"
        options={GYM_SETUPS}
        value={gym}
        onChange={(v) => onChange({ gym: v })}
      />
      <Choice
        name="experience"
        title="Experience"
        options={EXPERIENCE}
        value={experience}
        onChange={(v) => onChange({ experience: v })}
      />
    </div>
  );
}

function Choice<T extends string>({
  name,
  title,
  options,
  value,
  onChange,
}: {
  name: string;
  title: string;
  options: Record<T, { label: string; hint: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="font-mono text-xs uppercase tracking-label text-muted mb-2">
        {title}
      </legend>
      <div className="grid gap-2">
        {(Object.keys(options) as T[]).map((key) => (
          <label
            key={key}
            className={
              'block cursor-pointer px-4 py-3 rounded-xl border transition-colors ' +
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ' +
              (value === key ? 'border-accent bg-accent/10' : 'border-line hover:bg-surface')
            }
          >
            <input
              type="radio"
              name={name}
              value={key}
              checked={value === key}
              onChange={() => onChange(key)}
              className="sr-only"
            />
            <div className="text-sm font-semibold">{options[key].label}</div>
            <div className="text-xs text-muted">{options[key].hint}</div>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
