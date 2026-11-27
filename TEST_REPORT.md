# Test Report — GUESS//WHEEL: THE ULTIMATE RETRO ARCADE

**Test Date:** 2026-11-27  
**Environment:** Node.js v18.20.4, Python 3.11.2, Headless Chromium + Selenium 4.8.3

## 1. Automated Unit Tests (`node --test tests/unit.test.mjs`)
All **8 / 8** unit tests passed:
1. Wheel angle normalization and `mod` wrap-around (`[-180, 180)`).
2. Sector selection accuracy under top pointer (`270°`), including boundary angles (`29.99°`, `30.01°`, `359.99°`).
3. `computeSnapTarget()` invariant verified across `0°–360°` in `0.5°` increments: centering never crosses into a neighboring sector.
4. `shuffleQuestionOptions()` preserves exact `correctIndex` tracking across 30 seeded shuffles.
5. Scoring, streak progression, x5 multiplier cap, Double Reward, Safety Net, Streak Shield, negative credit (debt) allowance, and category/difficulty stats accumulation.
6. Non-repeating question selection and deterministic date-seeded Daily Challenge consistency.
7. `GameStateMachine` transition guards and Pause/Resume state restoration.
8. `storage.js` corrupted JSON recovery, `v1` -> `v2` save migration, and field sanitization.

## 2. Static Web App Audit (`check_web_app.py`)
- **Result:** `OK: no issues found.` (0 errors, 0 warnings).

## 3. Real Headless Chromium E2E Tests
All **13** end-to-end browser checks passed:
- Insert Coin splash -> Main Menu transition.
- Statistics, Achievements & Unlocks, and Settings screens navigation + CRT toggle.
- Mode (`QUICK_5`), Category, and Difficulty selectors -> Question screen.
- Hint Token power-up activation and clue display.
- Pause & Resume mid-round.
- Wheel `[ RUN ]` -> acceleration -> `[ STOP ]` -> exponential braking -> settle -> Result screen with explanation and source link.
- Next Question transition and Final Session Summary screen.
- Responsive layout verified at Mobile Portrait (`390x844`) and Mobile Landscape (`844x390`) with zero horizontal overflow.
- Zero `SEVERE` JavaScript or application console errors.

## 4. Environment Disclosures
- In the offline sandbox VM, Chromium cannot reach external Google Fonts (`fonts.googleapis.com`), so the browser cleanly falls back to system monospace fonts.
- `localStorage` is disabled by Chromium on `data:` URLs; `storage.js` was verified to handle unavailable `localStorage` without throwing, and full `localStorage` corruption/migration was verified in Node.js unit tests.
