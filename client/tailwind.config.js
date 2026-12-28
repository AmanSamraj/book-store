/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FAF8F5',
        paper: '#FFFFFF',
        ink: '#1F2937',
        muted: '#64748B',
        accent: '#8B4513',
        'accent-dark': '#71380F',
        // Retain aliases used by the earlier placeholder pages.
        olive: '#8B4513',
        'olive-dark': '#71380F',
        line: '#E7E5E4',
        clay: '#B8795B',
      },
      fontFamily: {
        sans: ['DM Sans', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['DM Serif Display', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
