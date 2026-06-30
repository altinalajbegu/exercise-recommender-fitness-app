'use client';

import { useEffect, useState } from 'react';

/**
 * APP SETTINGS — theme + Anthropic API key.
 *
 * Lifted out of the former /settings route (now redirected) so it can
 * live as a subsection inside the Profile tab. The API key is stored in
 * localStorage (a single short config string, read synchronously on the
 * nutrition page) and never leaves the browser except in direct calls to
 * Anthropic.
 */

const API_KEY_STORAGE = 'fit_anthropic_api_key';
type Theme = 'light' | 'dark' | 'system';

export function AppSettings() {
  // Theme. Redesign default is dark. The layout's inline script applies
  // the saved theme before hydration; here we just read it for display.
  const [theme, setTheme] = useState<Theme>('dark');
  useEffect(() => {
    const saved = (localStorage.getItem('fit_theme') as Theme) || 'dark';
    setTheme(saved);
  }, []);

  const updateTheme = (t: Theme) => {
    setTheme(t);
    localStorage.setItem('fit_theme', t);
    applyTheme(t);
  };

  // API key.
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
    <div className="space-y-5">
      {/* Appearance */}
      <div>
        <div className="text-sm font-medium mb-2">Appearance</div>
        <div className="inline-flex rounded-pill border border-line overflow-hidden text-sm">
          {(['dark', 'light', 'system'] as const).map((t) => (
            <button
              key={t}
              onClick={() => updateTheme(t)}
              className={
                'px-4 py-1.5 capitalize transition-colors ' +
                (theme === t
                  ? 'bg-accent text-accent-foreground font-semibold'
                  : 'text-muted hover:text-content')
              }
            >
              {t}
            </button>
          ))}
        </div>
        <p className="text-xs text-faint mt-2">
          The redesign is built for dark. Light is a basic fallback for now.
        </p>
      </div>

      {/* API key */}
      <div>
        <div className="text-sm font-medium mb-1">Anthropic API key</div>
        <p className="text-xs text-muted mb-3">
          Enables AI macro estimation in Fuel. Stored locally in your browser
          only — never sent anywhere except directly to Anthropic.{' '}
          <a
            href="https://console.anthropic.com/settings/keys"
            target="_blank"
            rel="noopener"
            className="text-accent hover:underline"
          >
            Get a key →
          </a>
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-ant-…"
            className="flex-1 px-3 py-2 rounded-xl border border-line bg-surface-muted text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <button
            onClick={saveKey}
            className="px-4 py-2 bg-accent text-accent-foreground text-sm font-semibold rounded-pill active:scale-[0.96] transition-transform"
          >
            Save
          </button>
          {keySaved && (
            <button
              onClick={clearKey}
              className="px-3 py-2 text-muted hover:text-content text-sm"
            >
              Clear
            </button>
          )}
        </div>
        {keySaved ? (
          <p className="text-xs text-accent mt-2">✓ Key saved. AI estimation enabled.</p>
        ) : (
          <p className="text-xs text-muted mt-2">
            No key set — Fuel logging uses demo mode (one hardcoded example).
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Apply theme by managing BOTH classes so the new semantic tokens and any
 * legacy `dark:` Tailwind utilities stay consistent:
 *   dark  → add `dark`, remove `light`
 *   light → add `light`, remove `dark`
 */
function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const dark =
    theme === 'dark' ||
    (theme === 'system' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', dark);
  root.classList.toggle('light', !dark);
}
