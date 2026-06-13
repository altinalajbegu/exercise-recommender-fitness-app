import type { Metadata } from 'next';
import './globals.css';
import { TopNav } from '@/components/TopNav';

export const metadata: Metadata = {
  title: 'Stimulus — body-aware training',
  description: 'Track nutrition and never miss a muscle.',
};

/**
 * Inline theme script — runs synchronously before hydration so the
 * page doesn't flash light-mode then snap to dark (or vice versa).
 *
 * Reads `fit_theme` from localStorage. If unset, defaults to 'light'.
 * 'system' follows the OS preference via prefers-color-scheme.
 *
 * Default changed from 'system' to 'light' per user feedback: the
 * settings page was visibly switching themes on mount because the
 * default was 'system' but actual OS was dark. Light-by-default is
 * predictable; users who want dark explicitly opt in.
 */
const THEME_INIT = `(function(){try{
  var t = localStorage.getItem('fit_theme') || 'light';
  var dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.classList.add('dark');
}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body className="min-h-screen flex flex-col">
        <TopNav />
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6">
          {children}
        </main>
      </body>
    </html>
  );
}
