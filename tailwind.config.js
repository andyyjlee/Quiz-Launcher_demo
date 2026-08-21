/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary:   'var(--color-primary)',
        secondary: 'var(--color-secondary)',
        accent:    'var(--color-accent)',
        bg:        'var(--color-bg)',
        ink:       'var(--color-ink)',
        danger:    'var(--color-danger)',
      },
      fontFamily: {
        // Archivo Black carries no Korean glyphs, so every Korean heading
        // silently fell through to Noto Sans KR while the file downloaded.
        black: ['"Space Grotesk"', '"Noto Sans KR"', 'sans-serif'],
        sans: ['"Space Grotesk"', '"Noto Sans KR"', 'sans-serif'],
      },
      boxShadow: {
        neo: '6px 6px 0 #14181F',
        'neo-sm': '3px 3px 0 #14181F',
        'neo-btn': '4px 4px 0 #14181F',
        'neo-pressed': '1px 1px 0 #14181F',
      },
      animation: {
        feverPop: 'feverPop 1.1s ease forwards',
        shake: 'screenShake 220ms ease-in-out',
        shakeBig: 'screenShakeBig 450ms ease-in-out',
        shakeGameOver: 'screenShakeGameOver 700ms ease-in-out',
        newHighPop: 'newHighPop 3.2s ease forwards',
      },
      keyframes: {
        feverPop: {
          '0%':   { transform: 'translateX(-50%) scale(0)' },
          '30%':  { transform: 'translateX(-50%) scale(1.15)' },
          '45%':  { transform: 'translateX(-50%) scale(1)' },
          '85%':  { transform: 'translateX(-50%) scale(1)', opacity: '1' },
          '100%': { transform: 'translateX(-50%) scale(0.8)', opacity: '0' },
        },
        screenShake: {
          '0%, 100%': { transform: 'translate(0,0)' },
          '20%': { transform: 'translate(-4px,3px)' },
          '40%': { transform: 'translate(4px,-3px)' },
          '60%': { transform: 'translate(-3px,-2px)' },
          '80%': { transform: 'translate(3px,2px)' },
        },
        screenShakeBig: {
          '0%, 100%': { transform: 'translate(0,0)' },
          '10%': { transform: 'translate(-9px,6px)' },
          '20%': { transform: 'translate(9px,-6px)' },
          '30%': { transform: 'translate(-8px,-5px)' },
          '40%': { transform: 'translate(8px,5px)' },
          '50%': { transform: 'translate(-6px,4px)' },
          '60%': { transform: 'translate(6px,-4px)' },
          '70%': { transform: 'translate(-4px,-3px)' },
          '80%': { transform: 'translate(4px,3px)' },
          '90%': { transform: 'translate(-2px,1px)' },
        },
        newHighPop: {
          '0%':   { transform: 'scale(0.7) translateY(-8px)', opacity: '0' },
          '18%':  { transform: 'scale(1.08) translateY(0)',   opacity: '1' },
          '30%':  { transform: 'scale(0.97)' },
          '42%':  { transform: 'scale(1)' },
          '72%':  { transform: 'scale(1)',                    opacity: '1' },
          '100%': { transform: 'scale(0.92) translateY(-6px)', opacity: '0' },
        },
        screenShakeGameOver: {
          '0%':   { transform: 'translate(0,0) rotate(0deg)' },
          '8%':   { transform: 'translate(-15px,8px) rotate(-1.5deg)' },
          '16%':  { transform: 'translate(15px,-8px) rotate(1.5deg)' },
          '24%':  { transform: 'translate(-13px,-7px) rotate(-1deg)' },
          '32%':  { transform: 'translate(13px,7px) rotate(1deg)' },
          '40%':  { transform: 'translate(-10px,6px) rotate(-0.8deg)' },
          '48%':  { transform: 'translate(10px,-6px) rotate(0.8deg)' },
          '56%':  { transform: 'translate(-7px,4px) rotate(-0.4deg)' },
          '64%':  { transform: 'translate(7px,-4px) rotate(0.4deg)' },
          '72%':  { transform: 'translate(-4px,2px)' },
          '82%':  { transform: 'translate(4px,-2px)' },
          '91%':  { transform: 'translate(-2px,1px)' },
          '100%': { transform: 'translate(0,0) rotate(0deg)' },
        },
      },
    },
  },
  plugins: [],
}
