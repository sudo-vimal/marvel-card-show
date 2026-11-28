/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        marvel: {
          red: '#E23636',
          gold: '#F0B90B',
          dark: '#090B10',
          panel: '#121622',
          border: '#1F2638'
        }
      },
      fontFamily: {
        display: ['"Orbitron"', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif']
      }
    }
  },
  plugins: []
};
