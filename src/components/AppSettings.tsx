'use client';

import { useEffect, useState } from 'react';

/**
 * APP SETTINGS — theme.
 *
 * Lifted out of the former /settings route (now redirected) so it can
 * live as a subsection inside the Profile tab.
 */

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
