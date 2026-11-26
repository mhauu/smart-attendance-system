/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        academic: {
          sky: '#A8D0E6',
          coral: '#F76C6C',
          yellow: '#F8E9A1',
          'soft-yellow': '#F8E9A1',
          royal: '#374785',
          navy: '#24305E',
        },
      },
    },
  },
  plugins: [],
}
