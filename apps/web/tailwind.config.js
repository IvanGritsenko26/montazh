/** @type {import('tailwindcss').Config} */
const v = (name) => `hsl(var(--${name}) / <alpha-value>)`;
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: v('background'),
        foreground: v('foreground'),
        card: v('card'),
        'card-foreground': v('foreground'),
        muted: v('muted'),
        'muted-foreground': v('muted-foreground'),
        primary: v('primary'),
        'primary-foreground': v('primary-foreground'),
        brand: v('primary'),
        'brand-foreground': v('primary-foreground'),
        accent: v('muted'),
        border: v('border'),
        input: v('border'),
        destructive: v('destructive'),
        ok: v('ok'),
        warn: v('warn'),
      },
      borderRadius: { lg: '10px', md: '8px', sm: '6px' },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Oswald', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
