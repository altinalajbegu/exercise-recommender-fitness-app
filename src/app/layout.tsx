import type { Metadata, Viewport } from 'next';
import { Archivo, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { BottomNav } from '@/components/BottomNav';
import { MotionProvider } from '@/components/MotionProvider';

// DISPLAY ONLY: Archivo — an athletic grotesk reserved for huge hero
// titles ("Push."-style). Body/UI text uses the native system stack (SF
// Pro on iOS) per Apple HIG — see --font-sans in globals.css.
const archivo = Archivo({
  subsets: ['latin'],
  weight: ['700', '800', '900'],
  variable: '--font-display',
});

// Mono: micro-labels, timers, tabular stats.
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'Stimulus — body-aware training',
  description: 'Train smart. Never miss a muscle.',
};

// Mobile-only app: lock zoom-less viewport and cover the notch area.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#08090b',
};

/**
 * Inline theme script — runs before hydration to prevent a flash.
 *
 * The redesign is DARK-FIRST: default is dark. We manage two classes so
 * both the new semantic tokens (globals.css) and any legacy `dark:`
 * Tailwind utilities stay consistent:
 *   dark  → add `dark`, remove `light`
 *   light → add `light`, remove `dark`   (light theme is deferred/secondary)
 */
const THEME_INIT = `(function(){try{
  var t = localStorage.getItem('fit_theme') || 'dark';
  var dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var c = document.documentElement.classList;
  c.toggle('dark', dark);
  c.toggle('light', !dark);
}catch(e){
  document.documentElement.classList.add('dark');
}})();`;

/**
 * Deletes the Anthropic API key that older versions saved for the removed
 * nutrition feature. Nothing reads it any more and there's no UI left to
 * clear it. Inline in the layout so it runs on every full page load, on
 * any route, even if the app bundle fails to load.
 */
const PURGE_LEGACY_API_KEY = `try{localStorage.removeItem('fit_anthropic_api_key')}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={`${archivo.variable} ${jetbrainsMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PURGE_LEGACY_API_KEY }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body className="min-h-screen bg-bg text-content">
        {/* Mobile column — the app is designed for phones only. */}
        <MotionProvider>
          <div className="mx-auto w-full max-w-[430px] min-h-screen flex flex-col">
            <main className="flex-1 px-4 pt-6 pb-28">{children}</main>
          </div>
          <BottomNav />
        </MotionProvider>
      </body>
    </html>
  );
}
