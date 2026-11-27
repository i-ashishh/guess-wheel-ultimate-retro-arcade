# Changelog

## [2.0.0] - 2026-11-27
### Added
- Unified **GUESS//WHEEL: THE ULTIMATE RETRO ARCADE** architecture merging Source A's retro arcade identity, streaks/multipliers (up to x5), particle bursts, screen shake, and sector ticks with Source B's central finite state machine, delta-time wheel physics, and persistent local storage.
- Expanded trivia database from 25 to **95 verified questions** across 9 categories and 4 difficulties (`EASY`, `NORMAL`, `HARD`, `EXPERT`), documented in `docs/QUESTION_SOURCES.md`.
- Added 6 game modes: Classic Arcade, Quick Play (5/10/15), Endless Arcade, Time Attack (2-min), Daily Challenge (offline date-seeded), and Practice Mode.
- Added 5 power-ups: Double Reward, Safety Net, Slow Motion, Hint Token, and Streak Shield.
- Added Achievements, virtual-credit Unlockables, Statistics dashboard, Settings screen, Pause/Resume, and Final Session Summary (13 connected screens).
- Added procedural Web Audio engine with separate SFX, Music, Master Volume, and unlockable sound packs.
- Added versioned `localStorage` (`v2`) with `v1` migration, corruption recovery, JSON export/import, and offline PWA (`manifest.webmanifest` + `sw.js`).
- Added automated Node.js unit tests (`tests/unit.test.mjs`) and GitHub Actions CI workflow.
