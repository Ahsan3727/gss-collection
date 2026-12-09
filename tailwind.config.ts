import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: '#0B0B0B',
        'ink-2': '#525252',
        'ink-3': '#6E6E6E',
        ground: '#F5F5F3',
        mist: '#EEEEEC',
        line: '#E2E2DF',
        border: '#6E6E6E',
        gold: '#8A5300',
        sapphire: '#0B0B0B',
        ice: '#E5E5E5',
        error: '#B3261E',
        ok: '#1B6B3A',
        rust: '#B3261E',
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        body: ['var(--font-inter)', 'system-ui', '-apple-system', 'sans-serif'],
      },
      maxWidth: {
        site: '1320px',
      },
      transitionTimingFunction: {
        luxury: 'cubic-bezier(0.22, 1, 0.36, 1)',
        press: 'cubic-bezier(0.2, 0, 0, 1)',
      },
      keyframes: {
        'hero-up': {
          '0%': { transform: 'translate3d(0, 12px, 0)' },
          '100%': { transform: 'translate3d(0, 0, 0)' },
        },
        'hero-ken': {
          '0%': { transform: 'scale(1.045)' },
          '100%': { transform: 'scale(1)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'sheet-right': {
          '0%': { clipPath: 'inset(0 0 0 100%)', opacity: '0.85' },
          '100%': { clipPath: 'inset(0 0 0 0)', opacity: '1' },
        },
        'sheet-left': {
          '0%': { clipPath: 'inset(0 100% 0 0)', opacity: '0.85' },
          '100%': { clipPath: 'inset(0 0 0 0)', opacity: '1' },
        },
        'sheet-up': {
          '0%': { clipPath: 'inset(100% 0 0 0)', opacity: '0.85' },
          '100%': { clipPath: 'inset(0 0 0 0)', opacity: '1' },
        },
        'dialog-pop': {
          '0%': { opacity: '0', transform: 'translate(-50%, -48%) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translate(-50%, -50%) scale(1)' },
        },
        'badge-pop': {
          '0%': { transform: 'scale(0.75)' },
          '50%': { transform: 'scale(1.22)' },
          '100%': { transform: 'scale(1)' },
        },
        'heart-pop': {
          '0%': { transform: 'scale(1)' },
          '35%': { transform: 'scale(1.26)' },
          '70%': { transform: 'scale(0.94)' },
          '100%': { transform: 'scale(1)' },
        },
        'check-draw': {
          '0%': { strokeDashoffset: '36' },
          '100%': { strokeDashoffset: '0' },
        },
        'seal-ring': {
          '0%': { opacity: '0', transform: 'scale(0.84)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.45', transform: 'scale(0.86)' },
        },
      },
      animation: {
        'hero-up': 'hero-up 620ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'hero-ken': 'hero-ken 1100ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 220ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'sheet-right': 'sheet-right 320ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'sheet-left': 'sheet-left 300ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'sheet-up': 'sheet-up 320ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'dialog-pop': 'dialog-pop 280ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'badge-pop': 'badge-pop 340ms cubic-bezier(0.22, 1, 0.36, 1)',
        'heart-pop': 'heart-pop 360ms cubic-bezier(0.22, 1, 0.36, 1)',
        'check-draw': 'check-draw 600ms cubic-bezier(0.22, 1, 0.36, 1) 180ms both',
        'seal-ring': 'seal-ring 480ms cubic-bezier(0.22, 1, 0.36, 1) both',
        shimmer: 'shimmer 1.6s linear infinite',
        'pulse-soft': 'pulse-soft 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
export default config;


