/** Compiled to public/assets/tailwind.css by `npm run build:css` */
module.exports = Object.assign({

    darkMode: 'class',

    theme: {

      extend: {

        fontFamily: {
          sans: ['Figtree', 'system-ui', 'sans-serif'],
          display: ['Figtree', 'system-ui', 'sans-serif'],
          mono: ['IBM Plex Mono', 'ui-monospace', 'monospace'],
        },
        colors: {
          darkbg: 'var(--bg)',
          darksurface: 'var(--surface)',
          darkcard: 'var(--raised)',
          darkborder: 'var(--line)',
          brand: { 50: 'var(--accent-soft)', 100: 'var(--accent-soft)', 400: 'var(--accent)', 500: 'var(--accent)', 600: 'var(--accent)', 700: 'var(--accent-hover)', 900: 'var(--accent-hover)' },
          accent: { 500: 'var(--accent)', 600: 'var(--accent-hover)' }
        }
      }

    }

  }, { content: ['./public/index.html', './public/news-channels.js'] });
