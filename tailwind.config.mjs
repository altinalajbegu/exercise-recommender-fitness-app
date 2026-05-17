/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  // 'class' strategy means dark mode toggles via a class on <html>,
  // not via system preference. We expose a toggle in settings.
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Activation heatmap palette — used by the body map.
        // Cold (not hit) → tertiary → secondary → primary
        // We use HSL because it's easier to keep saturation/lightness
        // consistent across hues than RGB hex.
        activation: {
          none: '#e5e7eb',         // neutral gray-200
          tertiary: '#fbbf24',     // amber-400 — light "barely hit"
          secondary: '#f97316',    // orange-500 — moderate
          primary: '#dc2626',      // red-600 — fully worked
          covered: '#16a34a',      // green-600 — past threshold
        },
        // Brand accents — kept minimal, lifting on Tailwind defaults
        // for everything else.
        brand: {
          DEFAULT: '#0f172a',      // slate-900
          accent: '#3b82f6',       // blue-500
        },
      },
    },
  },
  plugins: [],
};
