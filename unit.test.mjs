import test from 'node:test';
import assert from 'node:assert/strict';

import {
  mod,
  normDeg,
  sectorUnderPointer,
  computeSnapTarget,
  SECTOR_ANGLE,
  POINTER_ANGLE
} from '../js/wheel-engine.js';

import {
  START_CREDITS,
  calculateMultiplier,
  evaluateRoundOutcome,
  applyOutcomeToStats,
  createInitialStats
} from '../js/scoring.js';

import {
  shuffleQuestionOptions,
  buildSessionQueue,
  createSeededRng
} from '../js/trivia-engine.js';

import {
  GameStateMachine,
  GAME_STATES
} from '../js/game-state.js';

import {
  validateAndSanitizeSave,
  migrateV1ToV2,
  loadSave
} from '../js/storage.js';

test('Wheel angle normalization and mod wrap-around', () => {
  assert.equal(mod(-60, 360), 300);
  assert.equal(mod(420, 360), 60);
  assert.equal(normDeg(270), -90);
  assert.equal(normDeg(-270), 90);
});

test('Sector selection matches physical sector under top pointer (270 deg)', () => {
  // At rotation 0: sector 0 is [0,60), sector 4 is [240,300) -> 270 is inside sector 4
  assert.equal(sectorUnderPointer(0), 4);
  // Rotate +60 deg: sector 3 moves under 270
  assert.equal(sectorUnderPointer(60), 3);
  // Boundary tests near sector edges (240 and 300)
  assert.equal(sectorUnderPointer(29.99), 4);
  assert.equal(sectorUnderPointer(30.01), 3);
  assert.equal(sectorUnderPointer(359.99), 4);
});

test('computeSnapTarget centers within the SAME sector and never flips outcome', () => {
  for (let angle = 0; angle < 360; angle += 0.5) {
    // Skip exact integer boundary 30, 90, 150... where float division sits on edge
    if (Math.abs((angle + 30) % 60) < 0.01) continue;
    const before = sectorUnderPointer(angle);
    const snapped = computeSnapTarget(angle);
    const after = sectorUnderPointer(snapped);
    assert.equal(after, before, `Angle ${angle} snapped from sector ${before} to ${after}`);
    // Verify snapped is centered at sectorCenter (localPointer % 60 === 30)
    const localPointer = mod(POINTER_ANGLE - snapped, 360);
    const offsetInSector = localPointer % SECTOR_ANGLE;
    assert.ok(Math.abs(offsetInSector - 30) < 1e-6, `Expected centered at 30, got ${offsetInSector}`);
  }
});

test('Option shuffling preserves exact correct answer tracking', () => {
  const sampleQ = {
    id: 'TEST-1',
    options: ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta'],
    correctIndex: 2 // 'Gamma'
  };
  for (let i = 0; i < 30; i++) {
    const rng = createSeededRng(`seed-${i}`);
    const shuffled = shuffleQuestionOptions(sampleQ, rng);
    assert.equal(shuffled.options.length, 6);
    assert.equal(shuffled.options[shuffled.correctIndex], 'Gamma');
    assert.equal(new Set(shuffled.options).size, 6);
  }
});

test('Scoring, streak, multiplier (max x5), debt allowance, and power-ups', () => {
  assert.equal(calculateMultiplier(0), 1);
  assert.equal(calculateMultiplier(1), 1);
  assert.equal(calculateMultiplier(2), 2);
  assert.equal(calculateMultiplier(5), 5);
  assert.equal(calculateMultiplier(9), 5);

  let state = { credits: START_CREDITS, streak: 0, multiplier: 1 };
  // 1st win: +100 * 1 = 1100, streak 1, mult 1
  let res = evaluateRoundOutcome({ ...state, isCorrect: true });
  assert.equal(res.credits, 1100);
  assert.equal(res.streak, 1);
  assert.equal(res.multiplier, 1);

  // 2nd win: +100 * 1 = 1200, streak 2, mult 2
  res = evaluateRoundOutcome({ credits: res.credits, streak: res.streak, multiplier: res.multiplier, isCorrect: true });
  assert.equal(res.credits, 1200);
  assert.equal(res.streak, 2);
  assert.equal(res.multiplier, 2);

  // Double Reward power-up at x2: +100 * 2 * 2 = +400
  res = evaluateRoundOutcome({ credits: 1200, streak: 2, multiplier: 2, isCorrect: true, doubleReward: true });
  assert.equal(res.delta, 400);
  assert.equal(res.credits, 1600);

  // Safety Net + Bonus Streak on miss
  res = evaluateRoundOutcome({ credits: 50, streak: 4, multiplier: 4, isCorrect: false, safetyNet: true, bonusStreak: true });
  assert.equal(res.credits, 50);
  assert.equal(res.delta, 0);
  assert.equal(res.streak, 4);
  assert.equal(res.multiplier, 4);

  // Negative credits allowed (debt)
  res = evaluateRoundOutcome({ credits: 20, streak: 2, multiplier: 2, isCorrect: false });
  assert.equal(res.credits, -80);
  assert.equal(res.streak, 0);
  assert.equal(res.multiplier, 1);

  // Stats update
  let stats = createInitialStats();
  stats = applyOutcomeToStats(stats, res, { isCorrect: false, category: 'Science and Technology', difficulty: 'EASY' });
  assert.equal(stats.roundsCompleted, 1);
  assert.equal(stats.incorrectAnswers, 1);
  assert.equal(stats.totalCreditsLost, 100);
});

test('Question selection has no duplicates and Daily Challenge is date-deterministic', () => {
  const bank = Array.from({ length: 30 }, (_, i) => ({
    id: `Q-${i}`,
    category: i % 2 === 0 ? 'Science and Technology' : 'Geography',
    difficulty: 'EASY',
    options: ['A', 'B', 'C', 'D', 'E', 'F'],
    correctIndex: 0,
    isOriginalClassic: i < 25
  }));

  const q10 = buildSessionQueue(bank, { mode: 'QUICK', count: 10 });
  assert.equal(q10.length, 10);
  assert.equal(new Set(q10.map((q) => q.id)).size, 10);

  const d1 = buildSessionQueue(bank, { mode: 'DAILY', dateKey: '2026-11-27' });
  const d2 = buildSessionQueue(bank, { mode: 'DAILY', dateKey: '2026-11-27' });
  const d3 = buildSessionQueue(bank, { mode: 'DAILY', dateKey: '2026-11-28' });
  assert.deepEqual(d1.map((q) => q.id), d2.map((q) => q.id));
  assert.notDeepEqual(d1.map((q) => q.id), d3.map((q) => q.id));
});

test('Central GameStateMachine prevents invalid transitions and supports pause/resume', () => {
  const fsm = new GameStateMachine(GAME_STATES.START);
  assert.equal(fsm.transition(GAME_STATES.SPINNING), false);
  assert.equal(fsm.transition(GAME_STATES.MENU), true);
  assert.equal(fsm.transition(GAME_STATES.QUESTION), true);
  assert.equal(fsm.transition(GAME_STATES.READY), true);
  assert.equal(fsm.pause(), true);
  assert.equal(fsm.getState(), GAME_STATES.PAUSED);
  assert.equal(fsm.resume(), true);
  assert.equal(fsm.getState(), GAME_STATES.READY);
});

test('Storage handles corrupted data and v1 migration gracefully', () => {
  const fakeStorage = {
    store: { guesswheel_save_v2: '{corrupted json' },
    getItem(k) { return this.store[k] ?? null; },
    setItem(k, v) { this.store[k] = v; }
  };
  const loaded = loadSave(fakeStorage);
  assert.equal(loaded.corrupted, true);
  assert.equal(loaded.data.credits, START_CREDITS);

  const v1 = migrateV1ToV2({ credits: 2450, soundOn: false });
  assert.equal(v1.credits, 2450);
  assert.equal(v1.settings.sfxEnabled, false);

  const sanitized = validateAndSanitizeSave({ credits: NaN, settings: { masterVolume: 5 } });
  assert.equal(sanitized.credits, START_CREDITS);
  assert.equal(sanitized.settings.masterVolume, 1);
});
