/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Rubick AI greenish-blue palette: teal accents over a deep navy shell
        // (navy + cyan/green pulled from rubick.ai's brand system).
        brand: {
          DEFAULT: '#0D9488',
          dark: '#0F766E',
          light: '#CCFBF1',
        },
        accent: {
          DEFAULT: '#00A6ED',
          light: '#E0F2FB',
        },
        sidebar: {
          DEFAULT: '#0B1220',
          hover: '#1B2940',
        },
        platform: {
          amazon: '#FF9900',
          flipkart: '#2874F0',
          books: '#14b8a6',
        },
      },
      keyframes: {
        pulsePrice: {
          '0%, 100%': { opacity: 1 },
          '50%': { opacity: 0.35 },
        },
      },
      animation: {
        pulsePrice: 'pulsePrice 1s ease-in-out 2',
      },
    },
  },
  plugins: [],
};
