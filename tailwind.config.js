/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FBF8F5',
        linen: '#F4EEE8',
        blush: { DEFAULT: '#F2D7D5', deep: '#E8C1BE' },
        rose: { DEFAULT: '#C98B8B', dark: '#A86F70' },
        champagne: '#D8C3A0',
        ink: { DEFAULT: '#3B2F2A', soft: '#6E5F57', mute: '#A39389' },
        line: '#E9E1DA',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"DM Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(59,47,42,.04), 0 8px 24px -8px rgba(59,47,42,.12)',
        lift: '0 2px 4px rgba(59,47,42,.05), 0 14px 32px -10px rgba(59,47,42,.18)',
        strip: '0 1px 2px rgba(59,47,42,.08), 0 10px 20px -6px rgba(59,47,42,.16), 0 30px 50px -20px rgba(59,47,42,.22)',
      },
      borderRadius: { card: '24px' },
    },
  },
  plugins: [],
};
