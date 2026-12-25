/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#18313b',
        teal: '#087e80',
        mint: '#e5f4ef',
        paper: '#f7f8f5',
      },
      boxShadow: {
        soft: '0 18px 55px rgba(24, 49, 59, 0.08)',
      },
    },
  },
  plugins: [],
}
