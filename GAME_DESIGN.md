# GUESS//WHEEL: Game Design Document

## Core Loop
1. Player reads the trivia question (with category and difficulty badges).
2. Player advances to the 6-sector wheel (`READY`), optionally activating power-ups.
3. Player presses `RUN` (`SPINNING`); the wheel accelerates smoothly to cruise velocity.
4. Player presses `STOP` (`BRAKING`); exponential friction slows the wheel until `snapSpeed`, then eases to the center of the **already-selected** sector.
5. `sectorUnderPointer()` determines the physical outcome with zero manipulation.
6. Credits, streak, multiplier (up to x5), statistics, and achievements update and persist to `localStorage`.

## Architecture
- `js/game-state.js`: Finite state machine (`START`, `MENU`, `QUESTION`, `READY`, `SPINNING`, `BRAKING`, `RESULT`, `PAUSED`, `GAME_COMPLETE`).
- `js/wheel-engine.js`: Delta-time physics, DPR-aware Canvas rendering, motion blur, sector tick callbacks.
- `js/trivia-engine.js`: Category/difficulty filtering, non-repeating queues, date-seeded Daily Challenge, option shuffle tracking.
- `js/scoring.js`: Virtual credit economy, streak/multiplier math, power-up modifiers, stats aggregation.
- `js/audio.js`: Procedural Web Audio synthesizer with separate SFX, Music, and Master Volume controls.
- `js/storage.js`: Versioned `v2` persistence with `v1` migration and corruption recovery.
