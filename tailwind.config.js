/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        // Dark backgrounds
        background: {
          primary: '#0D0D0D',
          secondary: '#1A1A2E',
          tertiary: '#16213E',
          card: 'rgba(255, 255, 255, 0.05)',
          elevated: 'rgba(255, 255, 255, 0.08)',
        },
        // Accent colors - Neon gradients
        accent: {
          purple: '#8B5CF6',
          cyan: '#06B6D4',
          blue: '#3B82F6',
          pink: '#EC4899',
        },
        // Status colors
        success: '#10B981',
        danger: '#EF4444',
        warning: '#F59E0B',
        // Text colors
        text: {
          primary: '#FFFFFF',
          secondary: '#A1A1AA',
          muted: '#71717A',
        },
        // Border colors
        border: {
          default: 'rgba(255, 255, 255, 0.1)',
          focus: 'rgba(139, 92, 246, 0.5)',
        },
      },
      fontFamily: {
        sans: ['Inter_400Regular', 'system-ui', 'sans-serif'],
        medium: ['Inter_500Medium', 'system-ui', 'sans-serif'],
        semibold: ['Inter_600SemiBold', 'system-ui', 'sans-serif'],
        bold: ['Inter_700Bold', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      spacing: {
        '18': '4.5rem',
        '22': '5.5rem',
      },
    },
  },
  plugins: [],
};
