/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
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
        display: ['Fredoka', 'Nunito', 'ui-rounded', 'system-ui', 'sans-serif'],
        sans: ['Nunito', 'ui-rounded', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
