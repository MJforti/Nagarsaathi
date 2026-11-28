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

## Backend

- `server.js` (Express plus a `data.json` file) runs the news-channel login locally only. It is not deployed on Vercel, because it needs a database first. The channel login button stays hidden until `/api/news` answers.
