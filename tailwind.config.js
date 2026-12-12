/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // The side-by-side desktop layout needs a wide AND landscape screen, so a portrait
    // iPad (1024px+ wide but taller than wide) stacks top-to-bottom like a phone.
    screens: {
      sm: '640px',
      md: '768px',
      lg: { raw: '(min-width: 1024px) and (min-aspect-ratio: 5/4)' },
    },
    extend: {
      // Sampled from the pixel-art assets
      colors: {
        paper: '#FFF4F8',
        linen: '#FEEED5',
        blush: { DEFAULT: '#FDD1E5', deep: '#FFAFCC' },
        rose: { DEFAULT: '#E285A4', dark: '#9A3E67' },
        berry: '#AE466B',
        champagne: '#FFF8E8',
        ink: { DEFAULT: '#6B2747', soft: '#8A3A5E', mute: '#C07A9A' },
        line: '#F3C2D6',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
