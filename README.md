# Rush Hour (Traffic Jam)

A web port of the classic sliding-block puzzle, part of the wall72 PalmOS-port
series (Summing, FruitsNINE, SameGame, Lights Out). Slide the vehicles and drive
the red car out through the exit on the right.

- 6×6 board, cars (2 cells) and trucks (3 cells), drag or tap-to-select + tap
  destination; arrow keys slide the focused vehicle.
- **One move = sliding one vehicle once, any distance** (original rules).
- Puzzles come from an offline-generated bank (`puzzles.js`): every puzzle was
  BFS-verified, Normal par 7–10 moves, Hard par 14–20. Par (the optimum) is
  shown in the header.
- Leaderboard per mode, ranked by moves then time. Undo and hint (next slide of
  a shortest solution) 3 times each per game.
- EN/KO, installable PWA, works fully offline / without a leaderboard server.

## Run locally

```bash
npm start          # python3 -m http.server 8000
npm test           # unit tests (node --test), incl. full puzzle-bank verification
npm run test:e2e   # Playwright (needs: npm ci && npx playwright install chromium)
```

## Deploy (GitHub Pages)

1. Create the repository and push `main`.
2. **Settings > Pages > Source: GitHub Actions** (before the first workflow run;
   otherwise the deploy job fails at configure-pages).
3. The workflow (`.github/workflows/pages.yml`) runs unit + e2e tests, then
   deploys the site files.

## Leaderboard server (optional)

Without configuration, records stay in the browser (`localStorage`, keys
prefixed `rushhour.`). For a shared leaderboard, deploy the Google Apps Script
in `server/apps-script/` (see its README) and either paste the web-app URL into
`config.js` locally, or set the repository variable `LEADERBOARD_API_URL`
(Settings > Secrets and variables > Actions > Variables) so the deploy workflow
injects it. Do not commit a real URL.

## Puzzle bank

`tools/generate-puzzles.js` regenerates `puzzles.js` from a seed: it deals
random boards (with two forced exit-row blockers, which lifts the hard-band
yield), BFS-solves each, and keeps only boards whose optimum is in band, with
per-par caps so the distribution does not collapse onto the easiest par.

## Layout

- `logic.js` — pure game logic + BFS solver (also used by tests and the generator)
- `puzzles.js` — generated puzzle bank
- `game.js` — UI, drag/tap input, i18n, leaderboard client
- `styles.css` — series look (light-blue gradient, rainbow title, white panels)
- `sw.js` — service worker; bump `CACHE` whenever a shell file changes
- `tests/`, `e2e/` — unit and Playwright tests
- `server/apps-script/` — optional leaderboard backend
