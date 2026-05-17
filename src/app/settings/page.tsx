'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
import { getProfile, computeTargets } from '@/repositories/profile';
import { SplitEditor } from '@/components/SplitEditor';

/**
 * Settings — minimal first version.
 * - Theme toggle (light / dark / system)
 * - View profile + link to edit (re-uses onboarding page in edit mode later)
 * - API key entry for nutrition AI estimation (stored in localStorage)
 *
 * The API key lives in localStorage (NOT IndexedDB) because:
 *  1. It's not bulk data — a single short string
 *  2. localStorage is synchronous, simpler for instant read on page mount
 *  3. We treat it as session-bound config, not user history
 *
 * The key NEVER leaves the user's browser — it's used directly to call
 * the Anthropic API from the nutrition page (CORS is enabled on
 * api.anthropic.com via the anthropic-dangerous-direct-browser-access
 * header). For a portfolio demo this is fine; for a production product
 * you'd proxy through your own server.
 */

const API_KEY_STORAGE = 'fit_anthropic_api_key';

export default function SettingsPage() {
  const profile = useLiveQuery(() => getProfile());
  const targets = profile ? computeTargets(profile) : null;

  // Theme. Default is light — explicit. Layout script applies the
  // saved theme on initial page load before hydration, so we just
  // read here for display purposes. We don't call applyTheme() on
  // mount because that would cause a visible flash if the saved
  // value is 'system' but the OS preference differs (e.g., system
  // theme is dark but saved value happened to be light moments ago).
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('light');
  useEffect(() => {
    const saved = (localStorage.getItem('fit_theme') as typeof theme) || 'light';
    setTheme(saved);
  }, []);

  const updateTheme = (t: typeof theme) => {
    setTheme(t);
    localStorage.setItem('fit_theme', t);
    applyTheme(t);
  };

  // API key
  const [apiKey, setApiKey] = useState('');
  const [keySaved, setKeySaved] = useState(false);
  useEffect(() => {
    const saved = localStorage.getItem(API_KEY_STORAGE) || '';
    setApiKey(saved);
    setKeySaved(saved.length > 0);
  }, []);

  const saveKey = () => {
    if (apiKey.trim()) {
      localStorage.setItem(API_KEY_STORAGE, apiKey.trim());
      setKeySaved(true);
    } else {
      localStorage.removeItem(API_KEY_STORAGE);
      setKeySaved(false);
    }
  };

  const clearKey = () => {
    setApiKey('');
    localStorage.removeItem(API_KEY_STORAGE);
    setKeySaved(false);
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <header>
        <h1 className="text-2xl font-semibold">Settings</h1>
      </header>

      {/* Theme */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="font-medium mb-3">Appearance</h2>
        <div className="inline-flex rounded-md border border-slate-300 dark:border-slate-600 overflow-hidden text-sm">
          {(['light', 'dark', 'system'] as const).map((t) => (
            <button
              key={t}
              onClick={() => updateTheme(t)}
              className={
                'px-4 py-1.5 capitalize transition-colors ' +
                (theme === t
                  ? 'bg-blue-500 text-white'
                  : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800')
              }
            >
              {t}
            </button>
          ))}
        </div>
      </section>

      {/* Profile */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <div className="flex justify-between items-baseline mb-3">
          <h2 className="font-medium">Profile</h2>
          <Link href="/profile" className="text-sm text-blue-500 hover:text-blue-600">
            Edit →
          </Link>
        </div>
        {profile && targets ? (
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-slate-500">Sex</dt>
            <dd className="capitalize">{profile.sex}</dd>
            <dt className="text-slate-500">Age</dt>
            <dd>{profile.ageYears}</dd>
            <dt className="text-slate-500">Goal</dt>
            <dd className="capitalize">{profile.goal}</dd>
            <dt className="text-slate-500">Daily calories</dt>
            <dd>{targets.calorieTargetKcal} kcal</dd>
            <dt className="text-slate-500">Macros</dt>
            <dd>P {targets.proteinG} · C {targets.carbsG} · F {targets.fatG}</dd>
          </dl>
        ) : (
          <p className="text-sm text-slate-500 italic">No profile set up.</p>
        )}
      </section>

      {/* Training split */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="font-medium mb-1">Training split</h2>
        <p className="text-xs text-slate-500 mb-4">
          Plan which muscle groups you'll train each day. The workout page uses this to
          pre-select your daily targets — you can still override per session.
        </p>
        <SplitEditor />
      </section>

      {/* API key */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="font-medium mb-1">Anthropic API key</h2>
        <p className="text-xs text-slate-500 mb-3">
          Enables AI macro estimation in nutrition logging. Stored locally in your browser only —
          never sent anywhere except directly to Anthropic.
          {' '}<a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener" className="text-blue-500 hover:underline">
            Get a key →
          </a>
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-ant-…"
            className="flex-1 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={saveKey}
            className="px-4 py-1.5 bg-blue-500 hover:bg-blue-600 text-white text-sm rounded-md"
          >
            Save
          </button>
          {keySaved && (
            <button
              onClick={clearKey}
              className="px-4 py-1.5 text-slate-500 hover:text-slate-700 text-sm"
            >
              Clear
            </button>
          )}
        </div>
        {keySaved && (
          <p className="text-xs text-green-600 mt-2">✓ Key saved. AI estimation enabled.</p>
        )}
        {!keySaved && (
          <p className="text-xs text-slate-500 mt-2">
            No key set — nutrition logging will use demo mode (one hardcoded example).
          </p>
        )}
      </section>
    </div>
  );
}

// Apply theme. We could use next-themes but rolling our own is 8 lines.
function applyTheme(theme: 'light' | 'dark' | 'system') {
  const root = document.documentElement;
  if (theme === 'system') {
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.classList.toggle('dark', isDark);
  } else {
    root.classList.toggle('dark', theme === 'dark');
  }
}
