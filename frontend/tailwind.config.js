/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#1B4FD8',
          dark: '#163FAD',
          light: '#E8EEFC',
        },
        accent: {
          DEFAULT: '#0D7377',
          light: '#E0F0F0',
        },
        sidebar: {
          DEFAULT: '#0F172A',
          hover: '#1E293B',
        },
        platform: {
          amazon: '#FF9900',
          flipkart: '#2874F0',
          myntra: '#FF3F6C',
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
