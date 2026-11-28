NagarSaathi - local test (nothing is published)

1. Install Node.js 18 or newer from https://nodejs.org (once).
2. Open a terminal in this folder and run:
      npm install
      npm start
   (Windows: set ADMIN_PASSWORD=MyStrongPass && npm start
    Mac/Linux: ADMIN_PASSWORD=MyStrongPass npm start)
3. Open http://localhost:3000 in your browser.
   On your phone (same Wi-Fi): http://<your-computer-IP>:3000

Test the news channel flow
 a. Open the Admin Panel (existing PIN) -> News tab. A green "News Channel Accounts" card is at the top.
 b. Type the server admin password (default: admin123), click "Load channels".
 c. Create a channel, e.g. name "Tinsukia Times", username "tinsukiatimes", password "Test@12345".
 d. Click the "News Channel Login" button (bottom-left of the site), log in, publish a news link.
 e. Reload the home page, or open it in another browser: the news is there (stored on the server in data.json).

Delete data.json to start fresh.

BEFORE PUBLISHING (so Google can find the site)
 1. Replace YOUR-DOMAIN.com in public/robots.txt and public/sitemap.xml with your real domain.
 2. Add your domain in Google Search Console (search.google.com/search-console), verify it, and submit sitemap.xml.
 3. Create a Google Business Profile for NagarSaathi (Tinsukia) and link the website.
 4. For verified reviews: create a Google OAuth Client ID (Admin -> Site Reviews explains the steps).

STYLES
 The page uses a prebuilt Tailwind file (public/assets/tailwind.css) and a self-hosted
 Font Awesome copy (public/vendor/fontawesome). After changing classes in index.html run:
      npm install
      npm run build:css

VERCEL
 vercel.json deploys public/ as a static site plus one function, api/index.js, which runs
 the API from lib/. News channels, news, service listings (with photos), reviews and the
 blood/help forms are stored in a private Vercel Blob store, so every visitor sees the same
 data. The project needs ADMIN_PASSWORD and TOKEN_SECRET environment variables;
 ADMIN_PASSWORD is the admin panel password. Change it in Vercel: Project > Settings >
 Environment Variables, then redeploy.
