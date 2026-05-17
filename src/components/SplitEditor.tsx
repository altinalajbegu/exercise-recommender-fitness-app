'use client';

import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  readActiveSplit,
  ensureActiveSplit,
  updateSplitDays,
  renameSplit,
} from '@/repositories/split';
import { REGION_LABEL } from '@/data/muscles';
import type { MuscleRegion, SplitDay, DayOfWeek } from '@/types';

/**
 * SPLIT EDITOR
 * ============
 *
 * Visual weekly grid for editing the user's training split.
 *
 * Each day is a card. Click a card to edit inline:
 *   - Toggle muscle regions (chest, back, shoulders, biceps, triceps,
 *     forearms, legs, core)
 *   - Set a label (Push, Pull, Upper, Rest, etc.)
 *
 * The split name itself is also editable at the top.
 *
 * Why inline editing instead of modal: less jarring for a settings
 * page, and the cards are big enough to comfortably show the toggles
 * without overlay weight.
 *
 * ARCHITECTURAL NOTE: This component owns its own data via
 * useLiveQuery + ensureActiveSplit on mount. It doesn't take split
 * as a prop because its lifecycle is independent of any parent —
 * mount it anywhere and it works.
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

const DAY_LABELS: Record<DayOfWeek, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

const DAY_SHORT: Record<DayOfWeek, string> = {
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

export function SplitEditor() {
  // Seed default split if none exists. Idempotent.
  useEffect(() => {
    ensureActiveSplit().catch(console.error);
  }, []);

  const split = useLiveQuery(() => readActiveSplit());

  // Track which day is currently being edited (null = none open)
  const [editingDay, setEditingDay] = useState<DayOfWeek | null>(null);

  // Local state for the split name being typed (separate from saved)
  const [nameDraft, setNameDraft] = useState('');
  const [nameDirty, setNameDirty] = useState(false);

  // Hydrate name draft when split first loads
  useEffect(() => {
    if (split && !nameDirty) {
      setNameDraft(split.name);
    }
  }, [split, nameDirty]);

  if (!split) {
    return (
      <div className="text-sm text-slate-500 dark:text-slate-400 italic">
        Loading split...
      </div>
    );
  }

  const onSaveName = async () => {
    const trimmed = nameDraft.trim();
    if (!trimmed || trimmed === split.name) {
      setNameDirty(false);
      setNameDraft(split.name);
      return;
    }
    await renameSplit(split.id, trimmed);
    setNameDirty(false);
  };

  const onSaveDay = async (day: DayOfWeek, regions: MuscleRegion[], label: string) => {
    const newDays: SplitDay[] = split.days.map((d) =>
      d.day === day ? { ...d, targetRegions: regions, label: label.trim() || undefined } : d
    );
    await updateSplitDays(split.id, newDays);
    setEditingDay(null);
  };

  // Render days in week order. Default JS day-of-week starts Sunday=0,
  // but most lifters think Mon-Sun. We'll order Mon-Sun for display.
  const displayOrder: DayOfWeek[] = [1, 2, 3, 4, 5, 6, 0];

  return (
    <div className="space-y-4">
      {/* Split name */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={nameDraft}
          onChange={(e) => {
            setNameDraft(e.target.value);
            setNameDirty(true);
          }}
          placeholder="Split name (e.g., Push/Pull/Legs)"
          className="flex-1 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {nameDirty && (
          <button
            onClick={onSaveName}
            className="px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white text-sm rounded-md whitespace-nowrap"
          >
            Save name
          </button>
        )}
      </div>

      {/* Day cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
        {displayOrder.map((dow) => {
          const dayData = split.days.find((d) => d.day === dow) ?? {
            day: dow,
            targetRegions: [],
            label: undefined,
          };
          const isEditing = editingDay === dow;
          const isRest = dayData.targetRegions.length === 0;
          return (
            <DayCard
              key={dow}
              dow={dow}
              dayData={dayData}
              isEditing={isEditing}
              isRest={isRest}
              onStartEdit={() => setEditingDay(dow)}
              onCancelEdit={() => setEditingDay(null)}
              onSave={(regions, label) => onSaveDay(dow, regions, label)}
            />
          );
        })}
      </div>

      <div className="text-xs text-slate-500 dark:text-slate-400">
        Tap a day to edit. Empty days are rest days.
      </div>
    </div>
  );
}

// ============================================================
// DAY CARD — read mode + edit mode
// ============================================================
function DayCard({
  dow,
  dayData,
  isEditing,
  isRest,
  onStartEdit,
  onCancelEdit,
  onSave,
}: {
  dow: DayOfWeek;
  dayData: SplitDay;
  isEditing: boolean;
  isRest: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: (regions: MuscleRegion[], label: string) => void;
}) {
  // Local edit state — only initialized when entering edit mode
  const [draftRegions, setDraftRegions] = useState<Set<MuscleRegion>>(new Set());
  const [draftLabel, setDraftLabel] = useState('');

  useEffect(() => {
    if (isEditing) {
      setDraftRegions(new Set(dayData.targetRegions));
      setDraftLabel(dayData.label ?? '');
    }
  }, [isEditing, dayData.targetRegions, dayData.label]);

  const toggle = (region: MuscleRegion) => {
    setDraftRegions((prev) => {
      const next = new Set(prev);
      if (next.has(region)) next.delete(region);
      else next.add(region);
      return next;
    });
  };

  if (isEditing) {
    return (
      <div className="rounded-md border-2 border-blue-500 bg-blue-50/30 dark:bg-blue-950/20 p-3 col-span-1 sm:col-span-2 lg:col-span-7 space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="font-semibold text-base">{DAY_LABELS[dow]}</span>
          <button
            onClick={onCancelEdit}
            className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
          >
            Cancel
          </button>
        </div>

        {/* Label input */}
        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
            Day label (optional)
          </label>
          <input
            type="text"
            value={draftLabel}
            onChange={(e) => setDraftLabel(e.target.value)}
            placeholder="e.g., Push, Upper, Rest"
            className="w-full px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Region toggles */}
        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 block mb-2">
            Target muscle regions
          </label>
          <div className="flex flex-wrap gap-1.5">
            {ALL_REGIONS.map((region) => {
              const isOn = draftRegions.has(region);
              return (
                <button
                  key={region}
                  type="button"
                  onClick={() => toggle(region)}
                  className={
                    'px-3 py-1.5 rounded-md border text-sm transition-colors ' +
                    (isOn
                      ? 'border-blue-500 bg-blue-500 text-white'
                      : 'border-slate-300 dark:border-slate-600 hover:border-slate-400 text-slate-700 dark:text-slate-300')
                  }
                >
                  {REGION_LABEL[region]}
                </button>
              );
            })}
          </div>
          {draftRegions.size === 0 && (
            <div className="text-xs text-slate-400 dark:text-slate-500 mt-2 italic">
              No regions selected = rest day
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            onClick={() => onSave(Array.from(draftRegions), draftLabel)}
            className="px-4 py-1.5 bg-blue-500 hover:bg-blue-600 text-white text-sm rounded-md font-medium"
          >
            Save day
          </button>
        </div>
      </div>
    );
  }

  // Read mode — clickable card
  return (
    <button
      type="button"
      onClick={onStartEdit}
      className={
        'rounded-md border p-3 text-left transition-colors hover:border-slate-400 dark:hover:border-slate-500 ' +
        (isRest
          ? 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50'
          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900')
      }
    >
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {DAY_SHORT[dow]}
        </span>
        {dayData.label && (
          <span
            className={
              'text-xs font-medium ' +
              (isRest
                ? 'text-slate-400 dark:text-slate-500'
                : 'text-blue-600 dark:text-blue-400')
            }
          >
            {dayData.label}
          </span>
        )}
      </div>
      {isRest ? (
        <div className="text-sm text-slate-400 dark:text-slate-500 italic">Rest</div>
      ) : (
        <div className="text-xs text-slate-700 dark:text-slate-200 leading-snug">
          {dayData.targetRegions.map((r) => REGION_LABEL[r]).join(', ')}
        </div>
      )}
    </button>
  );
}
