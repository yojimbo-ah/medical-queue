/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: 'var(--color-ink)',
        teal: '#087e80',
        mint: 'var(--color-mint)',
        paper: 'var(--color-paper)',
      },
      boxShadow: {
        soft: '0 18px 55px rgba(24, 49, 59, 0.08)',
      },
    },
  },
  plugins: [],
}
