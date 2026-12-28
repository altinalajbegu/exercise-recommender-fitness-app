/** @type {import('tailwindcss').Config} */

// Semantic tokens map to the CSS vars defined in globals.css. The
// `<alpha-value>` shim lets utilities like `bg-surface/50` work.
const withAlpha = (v) => `rgb(var(${v}) / <alpha-value>)`;

export default {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  // 'class' strategy: dark is the default world (applied on <html> by the
  // inline theme script). The optional light fallback uses a `.light` class.
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Semantic, theme-aware tokens (preferred for all new UI).
        bg: withAlpha('--bg'),
        surface: withAlpha('--surface'),
        'surface-muted': withAlpha('--surface-muted'),
        content: withAlpha('--text'),
        muted: withAlpha('--text-muted'),
        faint: withAlpha('--text-faint'),
        line: withAlpha('--border'),
        'line-strong': withAlpha('--border-strong'),
        accent: {
          DEFAULT: withAlpha('--accent'),
          foreground: withAlpha('--accent-foreground'),
        },

        // Activation heatmap palette — used by the body map. Unchanged.
        activation: {
          none: '#e5e7eb',
          tertiary: '#fbbf24',
          secondary: '#f97316',
          primary: '#dc2626',
          covered: '#16a34a',
        },
      },
      fontFamily: {
        // Body/UI = native system stack (SF Pro on Apple) via --font-sans.
        sans: ['var(--font-sans)'],
        // Hero titles only — the athletic display grotesk.
        display: ['var(--font-display)', 'var(--font-sans)'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      letterSpacing: {
        label: '0.12em', // uppercase mono micro-labels
      },
      borderRadius: {
        pill: '9999px',
      },
    },
  },
  plugins: [],
};
