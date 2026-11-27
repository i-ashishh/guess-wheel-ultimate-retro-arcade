# GUESS//WHEEL: THE ULTIMATE RETRO ARCADE

A retro-inspired trivia arcade game featuring a six-sector answer wheel, knowledge challenges, virtual credits, streaks, multipliers, and skill-based wheel stopping.

> **Amusement Only:** All credits, rewards, and unlocks in this game are 100% virtual and carry **no cash value**. No real-money transactions, no backend servers, and no tracking.

## Features
- **Retro Arcade Cabinet UI:** Hard-edged neon panels, pixel typography, controlled CRT scanlines, particle bursts, screen-shake feedback, and procedural Web Audio SFX/music.
- **Fair Skill-Based Wheel Physics:** Frame-rate-independent delta-time physics (`accel`, `cruise`, exponential `brake`, and same-sector centering `snap`) with device-pixel-ratio scaling and pointer-based sector detection.
- **95 Verified Trivia Questions:** Preserves all 25 original classic questions and expands to 95 verified questions across 9 categories and 4 difficulty tiers (`EASY`, `NORMAL`, `HARD`, `EXPERT`).
- **6 Game Modes:**
  1. **Classic Arcade** (25 rounds)
  2. **Quick Play** (5, 10, or 15 questions)
  3. **Endless Arcade** (non-repeating until pool exhaustion)
  4. **Time Attack** (120-second speed challenge with speed bonuses)
  5. **Daily Challenge** (offline deterministic daily seed by local calendar date)
  6. **Practice Mode** (learn with explanations and zero credit penalties)
- **5 Balanced Power-Ups:** Double Reward, Safety Net, Slow Motion, Hint Token, and Streak Shield.
- **Progression & Unlocks:** 9 achievements, virtual-credit unlocks (wheel themes, backgrounds, pointers, victory FX, sound packs, badges), and detailed category/difficulty statistics.
- **Offline PWA & Versioned Save:** Works offline via Service Worker (`sw.js`), migrates `v1` saves, validates corrupted storage, and supports JSON export/import.

## Running Locally & Testing
Because `index.html` uses native ES modules (`<script type="module">`), serve the directory over HTTP:
```bash
npx serve .
# or
python3 -m http.server 8080
```
Run the automated unit test suite (Node.js 18+):
```bash
node --test tests/*.test.mjs
```

## GitHub Pages Deployment
See [GITHUB_SETUP.md](GITHUB_SETUP.md) for repository metadata, topics, and step-by-step GitHub Pages deployment instructions.
