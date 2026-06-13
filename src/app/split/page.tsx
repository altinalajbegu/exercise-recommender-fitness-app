'use client';

import { useEffect, useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import {
  ensureActiveSplit,
  getAllSplits,
  updateSplitDays,
  renameSplit,
  resetSplitToDefault,
  setActiveSplit,
  createSplit,
  deleteSplit,
} from '@/repositories/split';
import { REGION_LABEL } from '@/data/muscles';
import type { MuscleRegion, SplitDay, DayOfWeek, WeeklySplit } from '@/types';

/**
 * SPLIT EDITOR — supports multiple saved splits
 *
 * Layout:
 *   - Top: switcher chips for all saved splits. The currently
 *     SELECTED split (which you're editing) might be different from
 *     the ACTIVE split (which the recommender uses).
 *   - Active indicator: the active split has a checkmark badge.
 *     If you're viewing a non-active split, there's a "Make active"
 *     button.
 *   - Below the switcher: name field + 7-day grid (same as before)
 *   - Bottom: New split / Duplicate / Delete / Reset
 *   - Sticky save bar when dirty
 *
 * Why selected != active: lets users browse/edit splits without
 * affecting what the recommender uses today. Common case: "let me
 * tweak my Bro Split for next month without breaking this week."
 *
 * Edge: deleting the active split auto-promotes the most recent
 * other one (handled in the repo layer).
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

const LABEL_SUGGESTIONS = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body', 'Rest'];

export default function SplitEditorPage() {
  useEffect(() => {
    ensureActiveSplit().catch(console.error);
  }, []);

  const splits = useLiveQuery(() => getAllSplits());

  // Which split is currently selected for editing? Defaults to the
  // active one on first load.
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Local working copy of the SELECTED split.
  const [draftName, setDraftName] = useState('');
  const [draftDays, setDraftDays] = useState<SplitDay[]>([]);
  const [syncedFromId, setSyncedFromId] = useState<string | null>(null);

  // Pick a sensible default selection when splits first load
  useEffect(() => {
    if (!splits || selectedId !== null) return;
    const active = splits.find((s) => s.isActive);
    setSelectedId(active?.id ?? splits[0]?.id ?? null);
  }, [splits, selectedId]);

  // Sync local edit state when selection changes (or first loads)
  const selected = useMemo(
    () => splits?.find((s) => s.id === selectedId) ?? null,
    [splits, selectedId]
  );

  useEffect(() => {
    if (selected && selected.id !== syncedFromId) {
      setDraftName(selected.name);
      setDraftDays(selected.days);
      setSyncedFromId(selected.id);
    }
  }, [selected, syncedFromId]);

  const isDirty = useMemo(() => {
    if (!selected) return false;
    if (draftName !== selected.name) return true;
    if (JSON.stringify(draftDays) !== JSON.stringify(selected.days)) return true;
    return false;
  }, [draftName, draftDays, selected]);

  if (!splits || !selected) {
    return <div className="text-slate-500">Loading split...</div>;
  }

  // === Mutators on draft state ===

  const updateDay = (day: DayOfWeek, patch: Partial<SplitDay>) => {
    setDraftDays((prev) => prev.map((d) => (d.day === day ? { ...d, ...patch } : d)));
  };

  const toggleRegion = (day: DayOfWeek, region: MuscleRegion) => {
    setDraftDays((prev) =>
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

  // === Top-level actions ===

  const onSave = async () => {
    if (draftName !== selected.name) {
      await renameSplit(selected.id, draftName.trim() || 'My Split');
    }
    await updateSplitDays(selected.id, draftDays);
  };

  const onDiscard = () => {
    setDraftName(selected.name);
    setDraftDays(selected.days);
  };

  const onReset = async () => {
    if (
      !confirm(
        `Reset "${selected.name}" to default PPL days? Name and id stay, but your day customizations are replaced.`
      )
    ) {
      return;
    }
    await resetSplitToDefault(selected.id);
    setSyncedFromId(null); // re-sync from fresh
  };

  const onMakeActive = async () => {
    if (selected.isActive) return;
    await setActiveSplit(selected.id);
  };

  // Create with a sensible default name, then let the user rename inline
  // via the "Split name" field below. Native prompt() is unsupported in
  // some environments (sandboxed iframes / webviews) and is poor UX.
  const uniqueSplitName = (base: string): string => {
    const taken = new Set(splits.map((s) => s.name));
    if (!taken.has(base)) return base;
    let n = 2;
    while (taken.has(`${base} ${n}`)) n++;
    return `${base} ${n}`;
  };

  const onCreateNew = async () => {
    const created = await createSplit(uniqueSplitName('New Split'));
    setSelectedId(created.id);
    setSyncedFromId(null);
  };

  const onDuplicate = async () => {
    const created = await createSplit(
      uniqueSplitName(`${selected.name} (copy)`),
      selected.id
    );
    setSelectedId(created.id);
    setSyncedFromId(null);
  };

  const onDelete = async () => {
    if (splits.length <= 1) {
      alert('You need at least one split. Create another before deleting this one.');
      return;
    }
    if (!confirm(`Delete the split "${selected.name}"? This can't be undone.`)) {
      return;
    }
    await deleteSplit(selected.id);
    // After deletion, the active split changes (or another is auto-promoted).
    // Snap selection to whatever remains.
    setSelectedId(null);
    setSyncedFromId(null);
  };

  const sortedDays = [...draftDays].sort((a, b) => a.day - b.day);

  return (
    <div className="space-y-6 pb-24">
      <header className="flex items-baseline justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Weekly splits</h1>
          <p className="text-sm text-slate-500 mt-1">
            Save multiple training splits. One is active at a time — the recommender uses that one.
          </p>
        </div>
        <button
          onClick={onCreateNew}
          className="text-sm text-blue-500 hover:text-blue-600"
        >
          + New split
        </button>
      </header>

      {/* Switcher */}
      <section>
        <div className="flex flex-wrap gap-2">
          {splits.map((s) => (
            <SplitChip
              key={s.id}
              split={s}
              isSelected={s.id === selectedId}
              onSelect={() => {
                if (isDirty && s.id !== selectedId) {
                  if (
                    !confirm(
                      `You have unsaved changes to "${selected.name}." Switch anyway and discard?`
                    )
                  )
                    return;
                }
                setSelectedId(s.id);
                setSyncedFromId(null);
              }}
            />
          ))}
        </div>
      </section>

      {/* Active indicator + actions row */}
      <section className="flex items-center justify-between flex-wrap gap-3 px-1">
        <div className="flex items-center gap-2 text-sm">
          {selected.isActive ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-medium">
              ✓ Active
            </span>
          ) : (
            <button
              onClick={onMakeActive}
              className="px-3 py-1 text-xs bg-blue-500 hover:bg-blue-600 text-white rounded-full font-medium"
            >
              Make this split active
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={onDuplicate}
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            Duplicate
          </button>
          <button
            onClick={onDelete}
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-rose-500"
          >
            Delete
          </button>
        </div>
      </section>

      {/* Split name */}
      <section>
        <label className="block text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 font-semibold mb-1.5">
          Split name
        </label>
        <input
          type="text"
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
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
          Reset days to default PPL pattern
        </button>
      </section>

      {/* Sticky save bar */}
      {isDirty && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 shadow-lg">
          <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="text-sm text-slate-600 dark:text-slate-400">
              Unsaved changes to "{selected.name}"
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

      <div className="text-sm">
        <Link href="/workout" className="text-blue-500 hover:text-blue-600 hover:underline">
          → Go to today's workout
        </Link>
      </div>
    </div>
  );
}

// ============================================================
// SPLIT CHIP — entry in the switcher row
// ============================================================
function SplitChip({
  split,
  isSelected,
  onSelect,
}: {
  split: WeeklySplit;
  isSelected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      onClick={onSelect}
      className={
        'px-3 py-1.5 rounded-md text-sm transition-colors border ' +
        (isSelected
          ? 'border-blue-500 bg-blue-500/10 text-blue-700 dark:text-blue-300 font-medium'
          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800')
      }
    >
      <span>{split.name}</span>
      {split.isActive && (
        <span className="ml-1.5 text-xs text-emerald-500">●</span>
      )}
    </button>
  );
}

// ============================================================
// DAY CARD (unchanged from previous version)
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
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {DAY_NAMES[day.day].slice(0, 3)}
        </span>
        {isRest && <span className="text-xs text-slate-400 italic">Rest</span>}
      </div>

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
                  e.preventDefault();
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
