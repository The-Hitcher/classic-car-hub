# Classic Car Hub — build notes

A one-day learning exercise (10 May 2026) building a static, multi-language, installable PWA from scratch with Claude Code. This file captures the **decisions and milestones** of the build, in the order they happened, with the reasoning behind each.

It's deliberately a narrative, not an exhaustive log — the verbatim conversation is in `~/Documents/classic-car-hub-build.md`.

## Starting point

A folder with a single `data.json` containing six British marques (Triumph, MG, Jaguar, Mini, Morris, Austin-Healey), a few popular models per marque, and starter lists of UK clubs and parts suppliers per marque.

## Decisions, in order

### Stack: plain HTML + CSS + vanilla JS, no build step

Considered Vite + React but rejected — the page is two cascading dropdowns reading one local JSON file. A framework would add a build step and `node_modules` for no benefit. Plain HTML stays deployable to any static host by dragging a folder, and is easier for a non-developer to reason about.

### Mobile-first CSS, system fonts, single 720px breakpoint

Mobile-first because most owners would check the site from a phone in a garage. System fonts (`-apple-system`, etc.) so the type feels native on each platform without shipping web fonts.

### PWA from day one (manifest + service worker + iOS meta tags)

Decided early because "installable, works offline, looks native on home screen" was a stated goal. Service worker caches the app shell; data.json uses network-first so content edits don't need a cache bump.

### Light + dark themes, with the hero deliberately staying dark in both

The hero photo is a black-and-white E-Type with a dark green gradient overlay. We tried inverting it for light mode but the cream wash washed out the photo. Easier and more striking to keep the hero as a "cinematic header zone" that stays dark regardless of theme, like Apple's site.

### Country selection as a separate axis to the marque/model

Started UK-only. When American and German marques came in, country selection was added as a third dropdown rather than splitting the dataset. Each club/supplier/garage/marketplace entry has a `country` field; the filter applies country first, then marque covers, then model covers. A `country: "any"` value was added later for global suppliers like RockAuto.

### Three-language i18n at the UI level, then extended to all 263 `notes`

UI strings were translatable from the moment we added the country picker. Later we converted every `notes` field (the descriptive text under each card) from a plain string to a `{en, fr, de}` object. The legacy plain-string form is still accepted as a fallback so future entries can be added in English first and translated later.

### Map: Leaflet + OpenStreetMap, self-hosted, divIcon markers

Leaflet was the obvious choice — open-source, no API key, no Mapbox account needed. Self-hosted in `vendor/leaflet/` so the only network dependency at runtime is the tile fetches. Marker is a CSS `divIcon` (gold pin with deep-green outline) rather than the default raster marker, so it themes with the app.

### Federated parts search instead of a real parts catalogue

Real-time stock requires API access we don't have. Building a parts catalogue locally would decay in days. Compromise: a search box that opens search URLs on each supplier's site. Defaulted to a Google site-search fallback for any supplier without an explicit `searchUrlTemplate`. We then probed 13 supplier sites by hitting candidate search URLs and verified which actually return real search pages, and added explicit templates for those. The rest keep the Google fallback, which works reliably.

### "Find a part" later merged with "Parts and service suppliers"

They originally lived as two adjacent sections — the second was effectively a search across the suppliers in the first. Merged into one richer Suppliers section: search box at the top, supplier list below. When the search box has a value, each supplier card transforms into a "Search 'X' on Supplier" link in place. Clearer, less repetition.

### Sticky controls bar with compact form

After scrolling tested badly (you'd lose access to country/marque/model and the section nav), the form + section nav moved into a `position: sticky` block below the topbar. Form is compact: 3-column row, labels visually-hidden but kept for screen readers. Frosted-glass background that adapts to theme.

### Recent picks instead of three random featured ones

The "Or jump straight in:" pills started as three hardcoded curated picks (UK Triumph TR6 / US Chevrolet Corvette / DE VW Beetle). Once the user pointed out it felt arbitrary, we added recent-history tracking: the last three (country, marque, model) tuples the user has selected, persisted in `localStorage`. Falls back to the curated featured picks when there's no history, fills any gaps after 1–2 selections.

### Section nav with counts

Each pill shows a small count badge — `Clubs 3`, `Suppliers 6`, etc. Empty sections (count = 0) render with a dimmed, hollow-looking pill so users see at a glance there's nothing in that section before clicking. Knowledge-base pill is hidden entirely for marques with no curated articles, rather than always showing "0".

### Two memorable bugs we caught

1. **Frozen dropdowns after the sticky-controls refactor**: the move from a non-sticky form to `.controls__form` left behind an `@media (min-width: 720px)` block that assigned `grid-area: country/marque/model` to the labels. With `grid-template-areas: none` in the new compact grid, those named areas didn't exist, and the browser collapsed all three labels into the same cell — clicks only reached the topmost. Fix: deleted the stale `@media` block.

2. **Map overlay always showing on top of pins**: the `.map-empty` overlay had `display: flex` which silently overrode the user-agent default of `display: none` from the `[hidden]` attribute. JS toggling `el.hidden = true` had no visible effect. Fix: a single global rule `[hidden] { display: none !important; }` to make the attribute robust against any later `display:` declaration.

### Out of scope, deliberately

- **User accounts / submissions / approval workflow**: a static site can't really support this without a backend. Discussed three off-ramps (form service, GitHub Issue button, full serverless backend) and parked it for "a later version" per user preference.
- **Real-time stock or live listings on-page**: unavailable without supplier APIs. Federated search was the honest substitute.
- **A photo per marque or per model**: would multiply asset weight. One atmospheric hero photo was deemed enough.

## Numbers at the end of the day

| | Count |
|---|---|
| Marques | 11 (6 British, 4 American, 1 German) |
| Models | 58 |
| Clubs | 80 |
| Suppliers | 93 |
| Garages | 46 |
| Knowledge-base articles | 17 (Triumph only) |
| Marketplaces | 16 (4 per country) |
| Umbrella resources | 11 |
| UI languages | 3 (en / fr / de) |
| Themes | 2 (light / dark) |
| Total entries with translated `notes` | 263 |
| Lines of HTML / CSS / JS | ~57 KB combined |
| Page weight (excluding hero photo + Leaflet) | ~80 KB |
| Hero photo | 252 KB desktop, 117 KB mobile |
| Leaflet vendor | 162 KB |
| `data.json` | 174 KB (with all translations) |

## Live deploy

<https://the-hitcher.github.io/classic-car-hub/>

GitHub repo: <https://github.com/The-Hitcher/classic-car-hub>

Published the same day via GitHub Pages. Push to `main` triggers a rebuild.

## What's still left for the human

- Click through every URL in `data.json` and replace any 404s. Especially non-UK clubs and the `searchUrlTemplate` values we only tested with the keyword "carb".
- Native FR / DE speaker review of the 263 translated `notes`. They're idiomatic best-effort but a fluent reader will catch occasional awkward phrasings.
- Verify garage coordinates — pins land on town centres, not building precision.
- Optional custom domain instead of the `*.github.io/classic-car-hub/` subpath.
