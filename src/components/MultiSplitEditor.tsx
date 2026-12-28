'use client';

import { useEffect, useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'motion/react';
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
 * MULTI-SPLIT EDITOR (embeddable)
 * ================================
 * The former /split route, rebuilt as a component for the Profile tab:
 * switch / create / duplicate / delete saved splits, and edit the active
 * one's 7-day schedule. Save is INLINE (appears when dirty) rather than a
 * fixed bottom bar, so it doesn't collide with Profile's own save bar.
 *
 * Selected (editing) split can differ from the ACTIVE split (the one the
 * recommender uses) — lets you tweak next month's split without breaking
 * this week.
 */

const ALL_REGIONS: MuscleRegion[] = [
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'legs', 'core',
];

const DAY_SHORT: Record<DayOfWeek, string> = {
  0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat',
};

const LABEL_SUGGESTIONS = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body', 'Rest'];

export function MultiSplitEditor() {
  useEffect(() => {
    ensureActiveSplit().catch(console.error);
  }, []);

  const splits = useLiveQuery(() => getAllSplits());

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftDays, setDraftDays] = useState<SplitDay[]>([]);
  const [syncedFromId, setSyncedFromId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Falls back to the active split when nothing is selected or the
  // selected split no longer exists (e.g. it was just deleted).
  const selected = useMemo(
    () =>
      splits?.find((s) => s.id === selectedId) ??
      splits?.find((s) => s.isActive) ??
      splits?.[0] ??
      null,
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
    return JSON.stringify(draftDays) !== JSON.stringify(selected.days);
  }, [draftName, draftDays, selected]);

  if (!splits || !selected) {
    return <div className="text-sm text-muted italic">Loading split...</div>;
  }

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

  const setDayLabel = (day: DayOfWeek, label: string) => {
    setDraftDays((prev) => prev.map((d) => (d.day === day ? { ...d, label } : d)));
  };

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
    if (!confirm(`Reset "${selected.name}" to default PPL days?`)) return;
    await resetSplitToDefault(selected.id);
    setSyncedFromId(null);
  };

  const onMakeActive = async () => {
    if (selected.isActive) return;
    await setActiveSplit(selected.id);
  };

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
    const created = await createSplit(uniqueSplitName(`${selected.name} (copy)`), selected.id);
    setSelectedId(created.id);
    setSyncedFromId(null);
  };

  const onDelete = async () => {
    if (splits.length <= 1) {
      alert('You need at least one split. Create another before deleting this one.');
      return;
    }
    if (!confirm(`Delete the split "${selected.name}"? This can't be undone.`)) return;
    setDeleteError(null);
    try {
      await deleteSplit(selected.id);
    } catch (err) {
      console.error(err);
      setDeleteError(`Couldn't delete "${selected.name}". Nothing was changed. Please try again.`);
      return;
    }
    setSelectedId(null);
    setSyncedFromId(null);
  };

  const sortedDays = [...draftDays].sort((a, b) => a.day - b.day);

  return (
    <div className="space-y-4">
      {/* Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {splits.map((s) => (
          <SplitChip
            key={s.id}
            split={s}
            isSelected={s.id === selected.id}
            onSelect={() => {
              if (isDirty && s.id !== selected.id) {
                if (!confirm(`Discard unsaved changes to "${selected.name}"?`)) return;
              }
              setSelectedId(s.id);
              setDeleteError(null);
              setSyncedFromId(null);
            }}
          />
        ))}
        <button
          onClick={onCreateNew}
          className="px-3 py-1.5 rounded-pill border border-dashed border-line text-sm text-muted hover:text-content hover:border-line-strong transition-colors"
        >
          + New
        </button>
      </div>

      {/* Active + actions */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        {selected.isActive ? (
          <span className="font-mono text-[10px] uppercase tracking-label px-2 py-1 rounded-pill bg-accent/15 text-accent">
            ✓ Active
          </span>
        ) : (
          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={onMakeActive}
            className="px-3 py-1 text-xs bg-accent text-accent-foreground rounded-pill font-semibold"
          >
            Make active
          </motion.button>
        )}
        <div className="flex items-center gap-3 text-xs">
          <button onClick={onDuplicate} className="text-muted hover:text-content">Duplicate</button>
          <button onClick={onDelete} className="text-muted hover:text-rose-400">Delete</button>
        </div>
      </div>

      {deleteError && (
        <p role="alert" className="text-xs text-rose-400">
          {deleteError}
        </p>
      )}

      {/* Name */}
      <input
        type="text"
        value={draftName}
        onChange={(e) => setDraftName(e.target.value)}
        placeholder="Split name (e.g., Push/Pull/Legs)"
        className="w-full px-3 py-2 rounded-md border border-line bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent"
      />

      {/* Day grid */}
      <div className="grid grid-cols-1 gap-2">
        {sortedDays.map((d) => (
          <DayRow
            key={d.day}
            day={d}
            onToggleRegion={(r) => toggleRegion(d.day, r)}
            onLabel={(label) => setDayLabel(d.day, label)}
          />
        ))}
      </div>

      <button
        onClick={onReset}
        className="text-xs text-muted hover:text-rose-400 underline-offset-2 hover:underline"
      >
        Reset days to default PPL
      </button>

      {/* Inline save (no fixed bar — avoids clashing with Profile's save bar) */}
      {isDirty && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2"
        >
          <span className="text-xs text-muted">Unsaved changes to “{selected.name}”</span>
          <div className="flex items-center gap-2">
            <button onClick={onDiscard} className="text-xs text-muted hover:text-content px-2 py-1">
              Discard
            </button>
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={onSave}
              className="px-3 py-1.5 bg-accent text-accent-foreground text-xs font-semibold rounded-pill"
            >
              Save
            </motion.button>
          </div>
        </motion.div>
      )}
    </div>
  );
}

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
    <motion.button
      whileTap={{ scale: 0.95 }}
      onClick={onSelect}
      className={
        'px-3 py-1.5 rounded-pill text-sm border transition-colors ' +
        (isSelected
          ? 'border-accent bg-accent/15 text-accent font-semibold'
          : 'border-line text-muted hover:bg-surface-muted')
      }
    >
      {split.name}
      {split.isActive && <span className="ml-1.5 text-accent">●</span>}
    </motion.button>
  );
}

function DayRow({
  day,
  onToggleRegion,
  onLabel,
}: {
  day: SplitDay;
  onToggleRegion: (region: MuscleRegion) => void;
  onLabel: (label: string) => void;
}) {
  const [showSug, setShowSug] = useState(false);
  const isRest = day.targetRegions.length === 0;

  return (
    <div className="rounded-xl border border-line bg-surface p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs uppercase tracking-label text-muted w-10">
          {DAY_SHORT[day.day]}
        </span>
        <div className="relative flex-1">
          <input
            type="text"
            value={day.label ?? ''}
            onChange={(e) => onLabel(e.target.value)}
            onFocus={() => setShowSug(true)}
            onBlur={() => setTimeout(() => setShowSug(false), 150)}
            placeholder={isRest ? 'Rest' : 'Label (optional)'}
            className="w-full px-2 py-1 text-sm rounded border border-line bg-surface-muted focus:outline-none focus:ring-1 focus:ring-accent"
          />
          {showSug && (
            <div className="absolute top-full left-0 right-0 z-10 mt-1 rounded-md border border-line bg-surface shadow-lg p-1">
              {LABEL_SUGGESTIONS.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onLabel(sug);
                    setShowSug(false);
                  }}
                  className="block w-full text-left px-2 py-1 text-sm rounded hover:bg-surface-muted"
                >
                  {sug}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ALL_REGIONS.map((region) => {
          const isOn = day.targetRegions.includes(region);
          return (
            <button
              key={region}
              onClick={() => onToggleRegion(region)}
              className={
                'px-2 py-1 rounded text-xs font-medium transition-colors ' +
                (isOn
                  ? 'bg-accent text-accent-foreground'
                  : 'bg-surface-muted text-muted hover:text-content')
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
