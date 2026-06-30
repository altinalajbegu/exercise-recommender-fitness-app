'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'motion/react';

/**
 * BOTTOM TAB BAR — the app's only primary navigation.
 *
 * Three equal, persistent top-level destinations (Apple HIG: 3–5 tabs,
 * always visible, brief labels):
 *   Train (home /)   — today's plan → live session → recent history
 *   Fuel (/nutrition) — calorie ring + macros + meal logging
 *   Profile (/profile) — personal info + split + settings
 *
 * 'use client' for usePathname active-state. Stage 2 adds motion
 * press-states; Stage 1 keeps lightweight CSS transitions.
 */

type Tab = {
  href: string;
  label: string;
  // Active when the current path is (or is under) one of these prefixes.
  match: (pathname: string) => boolean;
  icon: (active: boolean) => React.ReactNode;
};

// Order matters: Train sits in the MIDDLE — it's the focus. Fuel and
// Profile flank it as secondary destinations.
const TABS: Tab[] = [
  {
    href: '/nutrition',
    label: 'Fuel',
    match: (p) => p.startsWith('/nutrition'),
    icon: (active) => (
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={active ? 2.4 : 2} strokeLinecap="round" strokeLinejoin="round">
        {/* flame */}
        <path d="M12 3c1.5 3 4.5 4.2 4.5 8a4.5 4.5 0 0 1-9 0c0-1.6.7-2.7 1.4-3.6.5 1 1.1 1.4 1.6 1.4 0-2.4-.5-4.3.5-5.8Z" />
      </svg>
    ),
  },
  {
    href: '/',
    label: 'Train',
    match: (p) => p === '/',
    icon: (active) => (
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={active ? 2.4 : 2} strokeLinecap="round" strokeLinejoin="round">
        {/* dumbbell */}
        <path d="M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11" />
      </svg>
    ),
  },
  {
    href: '/profile',
    label: 'Profile',
    match: (p) => p.startsWith('/profile'),
    icon: (active) => (
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={active ? 2.4 : 2} strokeLinecap="round" strokeLinejoin="round">
        {/* person */}
        <circle cx="12" cy="8" r="3.4" />
        <path d="M5.5 19.5a6.5 6.5 0 0 1 13 0" />
      </svg>
    ),
  },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-line bg-bg/90 backdrop-blur-lg pb-safe">
      <div className="mx-auto flex max-w-[430px] items-stretch">
        {TABS.map((tab) => {
          const active = tab.match(pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={
                'relative flex-1 flex flex-col items-center justify-center gap-1 py-2.5 transition-colors ' +
                (active ? 'text-accent' : 'text-muted hover:text-content')
              }
            >
              {/* Sliding active indicator — animates between tabs. */}
              {active && (
                <motion.span
                  layoutId="navActive"
                  className="absolute top-0 h-[3px] w-7 rounded-pill bg-accent"
                  transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                />
              )}
              <motion.span
                whileTap={{ scale: 0.82 }}
                transition={{ type: 'spring', stiffness: 600, damping: 20 }}
                className="flex flex-col items-center gap-1"
              >
                {tab.icon(active)}
                <span className="text-[11px] font-mono uppercase tracking-label">
                  {tab.label}
                </span>
              </motion.span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
