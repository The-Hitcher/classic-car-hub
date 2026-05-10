# Classic Car Hub

A static, single-page web app that helps owners of classic cars find owners' clubs, parts suppliers, specialist garages (with a map), live for-sale listings, and curated knowledge-base content — filtered by **country** (UK / US / FR / DE) and by **marque + model**.

11 marques covered (British, American, German classics), 263 curated entries, EN / FR / DE UI and content, light + dark themes, installable as a PWA on iOS / Android / desktop.

## Run it locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. No build step, no `node_modules`.

The service worker requires a `localhost` or `https://` origin to activate — opening `index.html` as a `file://` URL will skip the offline / install behaviour but the rest of the app still works.

## Deploy

It's a pile of static files. Drag the project folder into Netlify, push it to a GitHub Pages branch, or upload to any static host. No backend, no database, no API keys.

## Editing content

Everything is in **`data.json`**. You can add a new marque, model, club, supplier, garage, article, or marketplace by editing only that file — no code changes needed. After editing:

1. **Reload** in your browser. The service worker is configured **network-first for `data.json`**, so edits show up immediately when you're online.
2. If you've changed any **static assets** (HTML, CSS, JS, icons, images), bump the `CACHE_NAME` in `sw.js` (e.g. `cch-v1` → `cch-v2`). Otherwise installed PWAs will keep serving the old cache.

### `notes` field — multilingual

Each entry's `notes` can be either a plain English string (legacy / quick-add) **or** a `{en, fr, de}` object:

```json
"notes": {
  "en": "Lincoln-based. One of the largest catalogues for Triumph and Rover.",
  "fr": "Basé à Lincoln. L'un des plus grands catalogues pour Triumph et Rover.",
  "de": "Sitz in Lincoln. Einer der größten Kataloge für Triumph und Rover."
}
```

If you provide only `{en: "..."}`, the entry shows in English in all UI languages.

## Install as an app

- **Desktop Chrome / Edge**: address bar → install icon (the small computer-with-arrow icon).
- **iPhone / iPad**: open in **Safari** → Share → *Add to Home Screen*.
- **Android Chrome**: menu → *Install app* (or wait for the Add-to-Home-Screen prompt).

Once installed, the app launches without browser chrome, respects the iPhone notch, and works offline (except for map tiles, which need a network).

## File layout

```
ClassicCarSearch/
├── index.html              — single-page app
├── styles.css              — themes (light + dark), layout, components
├── app.js                  — i18n, filtering, rendering, map, theme, recent picks
├── data.json               — all content (countries, marques, models, clubs, suppliers, ...)
├── sw.js                   — service worker (offline support)
├── manifest.webmanifest    — PWA manifest
├── hero.jpg / hero-mobile.jpg — hero photo (Jaguar E-Type, by Raymond Morland on Unsplash)
├── icons/                  — app icons (SVG source + PNG variants)
└── vendor/leaflet/         — Leaflet 1.9.4 (self-hosted; maps fetch tiles from openstreetmap.org)
```

## Honest caveats

- **All URLs and descriptions in `data.json` are best-effort and need verification before you share publicly.** Particularly the non-UK content, the search-URL templates on suppliers/marketplaces, and the French/German translations of `notes`.
- **Map tiles** come from openstreetmap.org at runtime and need a network connection. The map area shows an empty fallback when offline.
- **No live stock data** — the parts-finder routes to each supplier's own site search; live availability lives there.

## License

Code: do whatever you want. Content in `data.json`: best-effort, verify before relying on it.
Hero photo by [Raymond Morland](https://unsplash.com/photos/a-black-and-white-photo-of-a-classic-car-SW1MH9jr97U) on Unsplash, used under the Unsplash license.
Map tiles © OpenStreetMap contributors.
