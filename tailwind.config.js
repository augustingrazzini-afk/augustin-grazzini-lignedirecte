/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0f0f10',
        panel: '#1a1a1c',
        panel2: '#232326',
        line: '#2a2a2e',
        accent: '#22d3ee',
        ink: '#e5e5e5',
        mute: '#8b8b93',
      },
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'] },
      borderRadius: { DEFAULT: '8px' },
      transitionDuration: { DEFAULT: '150ms' },
    },
  },
  plugins: [],
};
