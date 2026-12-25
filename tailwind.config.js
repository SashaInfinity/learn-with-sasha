/** @type {import('tailwindcss').Config} */
export default {
  // Scan all source files for class usage so unused utilities are tree-shaken.
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        // Single typeface per the design system — Manrope everywhere.
        sans: ['Manrope', 'sans-serif'],
      },
      colors: {
        // Semantic tokens — reference the CSS vars in src/index.css so the
        // design system stays the single source of truth.
        canvas: 'var(--lws-canvas)',
        primary: {
          DEFAULT: 'var(--lws-primary)',
          strong: 'var(--lws-primary-strong)',
          soft: 'var(--lws-primary-soft)',
          softline: 'var(--lws-primary-soft-line)',
        },
        link: 'var(--lws-link)',
        accent: {
          strong: 'var(--lws-amber-700)',
          soft: 'var(--lws-amber-50)',
          softline: 'var(--lws-amber-200)',
        },
        tealsoft: {
          DEFAULT: 'var(--lws-teal-50)',
          line: 'var(--lws-teal-100)',
          ink: 'var(--lws-teal-700)',
        },
      },
      boxShadow: {
        card: 'var(--lws-shadow-1)',
        raised: 'var(--lws-shadow-2)',
        float: 'var(--lws-shadow-3)',
      },
    },
  },
  plugins: [],
};
