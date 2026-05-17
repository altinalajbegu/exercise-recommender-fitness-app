'use client';

import { useEffect, useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import {
  readActiveSplit,
  ensureActiveSplit,
  updateSplitDays,
  renameSplit,
  resetSplitToDefault,
} from '@/repositories/split';
import { REGION_LABEL } from '@/data/muscles';
import type { MuscleRegion, SplitDay, DayOfWeek } from '@/types';

/**
 * SPLIT EDITOR
 * ============
 *
 * Edits the active weekly split. One split per user (MVP). Layout:
 *   - Top: split name (editable)
 *   - 7-day grid (Sun-Sat). Each card: editable label + region toggles
 *   - Sticky bottom bar: Save / Discard / Reset to default
 *
 * Save model: explicit. The user clicks "Save" to commit. Until then
 * changes are local state and a dirty indicator appears. This avoids
 * accidentally trashing your split with a misclick.
 *
 * Edge case: editing the split does NOT affect today's in-progress
 * session. WorkoutSession stores its own targetRegions snapshot at
 * session start, so changing the split mid-session is safe.
 */

const ALL_REGIONS: MuscleRegion[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'legs',
  'core',
];

const DAY_NAMES: Record<DayOfWeek, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

// Common label suggestions to surface as a quick picker. Not enforced —
// the user can type anything in the label field.
const LABEL_SUGGESTIONS = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body', 'Rest'];

export default function SplitEditorPage() {
  // Ensure split exists (idempotent).
  useEffect(() => {
    ensureActiveSplit().catch(console.error);
  }, []);

  const stored = useLiveQuery(() => readActiveSplit());

  // Local working copy. Updates as the user edits; pushed to DB on Save.
  const [name, setName] = useState('');
  const [days, setDays] = useState<SplitDay[]>([]);

  // Sync local state when stored split arrives or changes externally.
  // We deliberately only sync when local hasn't been touched, to avoid
  // overwriting in-progress edits.
  const [synced, setSynced] = useState(false);
  useEffect(() => {
    if (stored && !synced) {
      setName(stored.name);
      setDays(stored.days);
      setSynced(true);
    }
  }, [stored, synced]);

  // Dirty: local diverges from stored.
  const isDirty = useMemo(() => {
    if (!stored) return false;
    if (name !== stored.name) return true;
    if (JSON.stringify(days) !== JSON.stringify(stored.days)) return true;
    return false;
  }, [name, days, stored]);

  if (!stored) {
    return <div className="text-slate-500">Loading split...</div>;
  }

  // === Mutators ===

  const updateDay = (day: DayOfWeek, patch: Partial<SplitDay>) => {
    setDays((prev) =>
      prev.map((d) => (d.day === day ? { ...d, ...patch } : d))
    );
  };

  const toggleRegion = (day: DayOfWeek, region: MuscleRegion) => {
    setDays((prev) =>
      prev.map((d) => {
        if (d.day !== day) return d;
        const has = d.targetRegions.includes(region);
        return {
          ...d,
          targetRegions: has
            ? d.targetRegions.filter((r) => r !== region)
            : [...d.targetRegions, region],
        };
      })
    );
  };

  const onSave = async () => {
    if (name !== stored.name) {
      await renameSplit(stored.id, name.trim() || 'My Split');
    }
    await updateSplitDays(stored.id, days);
    // After save, we're back in sync — on next stored update via
    // useLiveQuery, our `synced` is already true so we won't re-sync,
    // but `isDirty` becomes false because stored matches local.
  };

  const onDiscard = () => {
    setName(stored.name);
    setDays(stored.days);
  };

  const onReset = async () => {
    if (
      !confirm(
        'Reset to default PPL split? Your customizations to days will be replaced. Your name and session history are kept.'
      )
    ) {
      return;
    }
    await resetSplitToDefault(stored.id);
    // Force re-sync on next render since stored changes
    setSynced(false);
  };

  // Ensure days are sorted Sun→Sat for display (data should already be,
  // but guard against weird states).
  const sortedDays = [...days].sort((a, b) => a.day - b.day);

  return (
    <div className="space-y-6 pb-24">
      <header>
        <h1 className="text-2xl font-semibold">Weekly split</h1>
        <p className="text-sm text-slate-500 mt-1">
          Customize what muscle groups you train each day. Used for
          recommendations and "today's training" on the dashboard.
        </p>
      </header>

      {/* Split name */}
      <section>
        <label className="block text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 font-semibold mb-1.5">
          Split name
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="My PPL"
          className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </section>

      {/* Day grid */}
      <section className="space-y-3">
        <h2 className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 font-semibold">
          Schedule
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2 sm:gap-3">
          {sortedDays.map((d) => (
            <DayCard
              key={d.day}
              day={d}
              onLabelChange={(label) => updateDay(d.day, { label })}
              onToggleRegion={(r) => toggleRegion(d.day, r)}
            />
          ))}
        </div>
      </section>

      {/* Reset link */}
      <section>
        <button
          onClick={onReset}
          className="text-sm text-slate-500 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 underline-offset-2 hover:underline"
        >
          Reset to default PPL
        </button>
      </section>

      {/* Sticky save bar */}
      {isDirty && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 shadow-lg">
          <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="text-sm text-slate-600 dark:text-slate-400">
              You have unsaved changes
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onDiscard}
                className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
              >
                Discard
              </button>
              <button
                onClick={onSave}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm rounded-md font-medium"
              >
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick link back to today's training */}
      <div className="text-sm">
        <Link
          href="/workout"
          className="text-blue-500 hover:text-blue-600 hover:underline"
        >
          → Go to today's workout
        </Link>
      </div>
    </div>
  );
}

// ============================================================
// DAY CARD
// ============================================================
function DayCard({
  day,
  onLabelChange,
  onToggleRegion,
}: {
  day: SplitDay;
  onLabelChange: (label: string) => void;
  onToggleRegion: (region: MuscleRegion) => void;
}) {
  const isRest = day.targetRegions.length === 0;
  const [showLabelSuggestions, setShowLabelSuggestions] = useState(false);

  return (
    <div
      className={
        'rounded-lg border p-3 space-y-2 transition-colors ' +
        (isRest
          ? 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50'
          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900')
      }
    >
      {/* Day header */}
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {DAY_NAMES[day.day].slice(0, 3)}
        </span>
        {isRest && (
          <span className="text-xs text-slate-400 italic">Rest</span>
        )}
      </div>

      {/* Editable label with suggestions */}
      <div className="relative">
        <input
          type="text"
          value={day.label ?? ''}
          onChange={(e) => onLabelChange(e.target.value)}
          onFocus={() => setShowLabelSuggestions(true)}
          onBlur={() => setTimeout(() => setShowLabelSuggestions(false), 150)}
          placeholder={isRest ? 'Rest' : 'Label (optional)'}
          className="w-full px-2 py-1 text-sm rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        {showLabelSuggestions && (
          <div className="absolute top-full left-0 right-0 z-10 mt-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1">
            {LABEL_SUGGESTIONS.map((sug) => (
              <button
                key={sug}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault(); // prevent blur firing first
                  onLabelChange(sug);
                  setShowLabelSuggestions(false);
                }}
                className="block w-full text-left px-2 py-1 text-sm rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {sug}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Region toggles */}
      <div className="flex flex-wrap gap-1.5 pt-1">
        {ALL_REGIONS.map((region) => {
          const isOn = day.targetRegions.includes(region);
          return (
            <button
              key={region}
              onClick={() => onToggleRegion(region)}
              className={
                'px-2 py-1 rounded text-xs font-medium transition-colors ' +
                (isOn
                  ? 'bg-blue-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700')
              }
            >
              {REGION_LABEL[region]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
