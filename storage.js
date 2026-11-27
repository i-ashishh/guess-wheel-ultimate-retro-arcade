/**
 * GUESS//WHEEL — Versioned Local Storage, Validation & Migration
 * Offline-first, zero tracking, graceful fallback on corrupted or unavailable storage.
 */

import { START_CREDITS, createInitialStats } from './scoring.js';

export const SAVE_KEY = 'guesswheel_save_v2';
export const LEGACY_V1_KEY = 'guesswheel_save_v1';
export const SAVE_VERSION = 2;

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    credits: START_CREDITS,
    settings: {
      sfxEnabled: true,
      musicEnabled: false,
      masterVolume: 0.85,
      crtEffects: true,
      reducedMotion: false,
      motionBlur: true,
      soundPack: 'classic8bit',
      wheelTheme: 'classic',
      bgTheme: 'gridCyan',
      pointerStyle: 'triangle',
      victoryFx: 'burst',
      badge: 'rookie'
    },
    stats: createInitialStats(),
    achievements: [], // array of unlocked achievement IDs
    unlocks: {
      wheelThemes: ['classic'],
      bgThemes: ['gridCyan'],
      pointerStyles: ['triangle'],
      victoryFx: ['burst'],
      soundPacks: ['classic8bit'],
      badges: ['rookie']
    },
    records: {
      bestTimeAttackScore: 0,
      bestClassicCredits: START_CREDITS,
      dailyResults: {} // { [YYYY-MM-DD]: { score, correct, total, completedAt } }
    }
  };
}

export function validateAndSanitizeSave(rawObj) {
  const def = createDefaultSave();
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return def;
  }

  const out = createDefaultSave();

  if (typeof rawObj.credits === 'number' && Number.isFinite(rawObj.credits)) {
    out.credits = Math.round(rawObj.credits);
  }

  if (rawObj.settings && typeof rawObj.settings === 'object') {
    const s = rawObj.settings;
    if (typeof s.sfxEnabled === 'boolean') out.settings.sfxEnabled = s.sfxEnabled;
    if (typeof s.musicEnabled === 'boolean') out.settings.musicEnabled = s.musicEnabled;
    if (typeof s.masterVolume === 'number' && Number.isFinite(s.masterVolume)) {
      out.settings.masterVolume = Math.max(0, Math.min(1, s.masterVolume));
    }
    if (typeof s.crtEffects === 'boolean') out.settings.crtEffects = s.crtEffects;
    if (typeof s.reducedMotion === 'boolean') out.settings.reducedMotion = s.reducedMotion;
    if (typeof s.motionBlur === 'boolean') out.settings.motionBlur = s.motionBlur;
    if (typeof s.soundPack === 'string') out.settings.soundPack = s.soundPack;
    if (typeof s.wheelTheme === 'string') out.settings.wheelTheme = s.wheelTheme;
    if (typeof s.bgTheme === 'string') out.settings.bgTheme = s.bgTheme;
    if (typeof s.pointerStyle === 'string') out.settings.pointerStyle = s.pointerStyle;
    if (typeof s.victoryFx === 'string') out.settings.victoryFx = s.victoryFx;
    if (typeof s.badge === 'string') out.settings.badge = s.badge;
  }

  if (rawObj.stats && typeof rawObj.stats === 'object') {
    const st = rawObj.stats;
    for (const k of [
      'roundsCompleted', 'correctAnswers', 'incorrectAnswers', 'highestCredits',
      'currentStreak', 'bestStreak', 'highestMultiplier', 'totalCreditsEarned',
      'totalCreditsLost', 'totalGamesCompleted', 'highestSessionAccuracy'
    ]) {
      if (typeof st[k] === 'number' && Number.isFinite(st[k])) {
        out.stats[k] = st[k];
      }
    }
    if (st.byCategory && typeof st.byCategory === 'object') {
      out.stats.byCategory = st.byCategory;
    }
    if (st.byDifficulty && typeof st.byDifficulty === 'object') {
      out.stats.byDifficulty = st.byDifficulty;
    }
  }

  if (Array.isArray(rawObj.achievements)) {
    out.achievements = rawObj.achievements.filter((id) => typeof id === 'string');
  }

  if (rawObj.unlocks && typeof rawObj.unlocks === 'object') {
    for (const key of Object.keys(out.unlocks)) {
      if (Array.isArray(rawObj.unlocks[key])) {
        const merged = new Set([...out.unlocks[key], ...rawObj.unlocks[key].filter((x) => typeof x === 'string')]);
        out.unlocks[key] = Array.from(merged);
      }
    }
  }

  if (rawObj.records && typeof rawObj.records === 'object') {
    const r = rawObj.records;
    if (typeof r.bestTimeAttackScore === 'number' && Number.isFinite(r.bestTimeAttackScore)) {
      out.records.bestTimeAttackScore = r.bestTimeAttackScore;
    }
    if (typeof r.bestClassicCredits === 'number' && Number.isFinite(r.bestClassicCredits)) {
      out.records.bestClassicCredits = r.bestClassicCredits;
    }
    if (r.dailyResults && typeof r.dailyResults === 'object' && !Array.isArray(r.dailyResults)) {
      out.records.dailyResults = r.dailyResults;
    }
  }

  return out;
}

export function migrateV1ToV2(v1Obj) {
  const migrated = createDefaultSave();
  if (typeof v1Obj.credits === 'number' && Number.isFinite(v1Obj.credits)) {
    migrated.credits = Math.round(v1Obj.credits);
  }
  if (typeof v1Obj.soundOn === 'boolean') {
    migrated.settings.sfxEnabled = v1Obj.soundOn;
    migrated.settings.musicEnabled = v1Obj.soundOn;
  }
  return migrated;
}

function getSafeStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function loadSave(storage) {
  storage = getSafeStorage(storage);
  if (!storage) return { data: createDefaultSave(), corrupted: false };
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { data: validateAndSanitizeSave(parsed), corrupted: false };
    }
    // Check v1 migration
    const rawV1 = storage.getItem(LEGACY_V1_KEY);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1);
      const migrated = migrateV1ToV2(parsedV1);
      saveState(migrated, storage);
      return { data: migrated, corrupted: false, migratedFromV1: true };
    }
    return { data: createDefaultSave(), corrupted: false };
  } catch (_) {
    return { data: createDefaultSave(), corrupted: true };
  }
}

export function saveState(data, storage) {
  storage = getSafeStorage(storage);
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify({ ...data, version: SAVE_VERSION }));
    return true;
  } catch (_) {
    return false;
  }
}

export function exportSaveJson(data) {
  return JSON.stringify({ ...data, version: SAVE_VERSION }, null, 2);
}

export function importSaveJson(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  return validateAndSanitizeSave(parsed);
}
