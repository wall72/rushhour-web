# Rush Hour — project notes

Series game (Summing / FruitsNINE / SameGame / Lights Out): keep the bright
series look, `logic.js` + tests, vanilla JS UI, localStorage keys prefixed
`rushhour.`, Apps Script leaderboard, PWA, GitHub Pages via Actions.

Rules that must not drift:

- One move = sliding one vehicle once, any distance.
- Puzzles are dealt only from `puzzles.js` (BFS-verified par bands: normal
  7–10, hard 14–20). Regenerate with `node tools/generate-puzzles.js [seed]`;
  never hand-edit the bank. `tests/puzzles.test.js` re-verifies every entry.
- Apply moves to state immediately; animation (CSS transition / drag transform)
  must never block input or mode switches.
- Bump `CACHE` in `sw.js` in the same commit whenever a shell file
  (index.html, styles.css, config.js, logic.js, puzzles.js, game.js,
  manifest, icon) changes, or returning visitors keep the old shell.
- `config.js` ships with an empty `leaderboardApiUrl`; the real Apps Script
  URL goes in the `LEADERBOARD_API_URL` repository variable, never in git.
