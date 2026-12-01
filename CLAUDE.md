# NagarSaathi

City directory for Tinsukia, Assam. A static single-page site in `public/` (all views and JS live in `public/index.html`), deployed on Vercel.

## Workflow

- Always merge finished work into `main` and push it, without asking first. `main` is the Vercel production branch, so each push goes live at https://nagarsaathi-xi.vercel.app.
- After pushing `main`, check that the Vercel production deployment reaches READY.

## Build

- Styles come from a prebuilt Tailwind file, `public/assets/tailwind.css`. After adding or changing Tailwind classes in `public/index.html` or `public/news-channels.js`, run `npm install` once, then `npm run build:css`, and commit the rebuilt CSS.
- Font Awesome is self-hosted in `public/vendor/fontawesome`. Don't switch back to CDN links.
- `vercel.json` serves `public/` as a static site with no install or build step.

## Design

- Tokens live in the `<style>` block in `public/index.html`: warm paper neutrals, a tea-green accent, and red only for emergencies and blood requests. Light and dark themes use the same CSS variables.
- Type is Figtree for the interface and IBM Plex Mono for phone numbers and figures. Use weights 400 to 600 and sentence case.
- Icons are Font Awesome. Don't add emoji to the interface.
- Inner pages use the `ns-page-head` header pattern. The home hero has an inline SVG tea-garden scene coloured by `--scene-*` variables.
- `public/hero-crowd.js` draws townspeople walking across that scene on a canvas, with need and "Found" bubbles drawn from real categories and localities (no invented businesses or counts). It holds a still frame for reduced motion and pauses when the hero is off-screen or the tab is hidden.

## Backend

- The API lives in `lib/app.js` (Express: news channels) and `lib/content.js` (service listings, reviews, blood/help forms, photos). On Vercel it runs as the function `api/index.js`; `vercel.json` rewrites `/api/*` to it. Locally `npm start` runs `server.js`, which serves `public/` plus the same API.
- Storage (`lib/store.js`) is a private Vercel Blob store (`nagarsaathi-news`, Mumbai): one JSON file for all records plus one file per listing photo, served through `/api/photos/:name`. Used whenever `BLOB_READ_WRITE_TOKEN` is set; otherwise `data.json` and `uploads/`. Writes use ETag checks and retry on conflict.
- `public/server-sync.js` connects the page to the API: it loads listings and forms from the server, sends submissions and admin actions there, and switches admin sign-in to the server password. If `/api` is unreachable it does nothing and the site falls back to browser storage.
- The public API only returns approved listings (without reviewer emails), donors who consented, and approved help requests. Pending items and blood requests are admin-only. The server escapes `<>"'` in all submitted text because the page inserts it into HTML unescaped.
- Production needs the `ADMIN_PASSWORD` and `TOKEN_SECRET` environment variables (set as sensitive on the Vercel project). `ADMIN_PASSWORD` is also the admin panel password. Without them, admin and login routes return 503. Locally the admin password defaults to `admin123`.
- Still stored per browser: job seekers, service centres, emergency numbers, ads, contributors and their points, site reviews, suggestions, analytics.
