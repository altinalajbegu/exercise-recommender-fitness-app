'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Top navigation. Three primary destinations: Dashboard, Workout,
 * Nutrition. Settings tucked to the right.
 *
 * 'use client' because we use the active-route state (usePathname)
 * to highlight the current tab. Could be done server-side but adding
 * that complexity isn't worth it.
 */

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard' },
  { href: '/workout', label: 'Workout' },
  { href: '/history', label: 'History' },
  { href: '/nutrition', label: 'Nutrition' },
  { href: '/split', label: 'Split' },
];

export function TopNav() {
  const pathname = usePathname();

  return (
    <nav className="border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 sticky top-0 z-10">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 flex items-center gap-2 h-14">
        <Link href="/" className="font-semibold text-lg tracking-tight flex-shrink-0">
          Stimulus<span className="text-blue-500">.</span>
        </Link>

        {/* Scrollable nav row — handles overflow on narrow screens */}
        <div className="flex-1 flex items-center gap-1 overflow-x-auto scrollbar-none -mx-1 px-1">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={
                  'px-2.5 sm:px-3 py-1.5 rounded-md text-sm transition-colors flex-shrink-0 ' +
                  (isActive
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800')
                }
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        <Link
          href="/settings"
          className={
            'flex-shrink-0 px-2.5 sm:px-3 py-1.5 rounded-md text-sm transition-colors ' +
            (pathname.startsWith('/settings')
              ? 'bg-slate-100 dark:bg-slate-800'
              : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800')
          }
          aria-label="Settings"
        >
          ⚙
        </Link>
      </div>
    </nav>
  );
}
