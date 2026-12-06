import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: 'hsl(var(--ink))',
        paper: 'hsl(var(--paper))',
        forest: 'hsl(var(--forest))',
        lime: 'hsl(var(--lime))',
        coral: 'hsl(var(--coral))',
        line: 'hsl(var(--line))',
        muted: 'hsl(var(--muted))',
      },
      fontFamily: {
        sans: ['var(--font-dm-sans)', 'sans-serif'],
        display: ['var(--font-newsreader)', 'serif'],
      },
      boxShadow: {
        quiet: '0 12px 32px rgba(24, 43, 35, 0.06)',
      },
    },
  },
  plugins: [],
};

export default config;
