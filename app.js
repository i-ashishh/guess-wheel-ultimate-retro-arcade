/**
 * GUESS//WHEEL: THE ULTIMATE RETRO ARCADE — Main Application Controller
 * Connects all 13 screens, central state machine, 6 game modes, 5 power-ups,
 * wheel physics, audio, visual FX, achievements, unlockables, and versioned local storage.
 */

import { GAME_STATES, GameStateMachine } from './game-state.js';
import { WheelEngine, WHEEL_THEMES } from './wheel-engine.js';
import {
  CATEGORIES,
  DIFFICULTIES,
  buildSessionQueue,
  shuffleQuestionOptions,
  getLocalDateKey,
  generateClue
} from './trivia-engine.js';
import { QUESTIONS, CONTENT_VERSION } from './question-bank.js';
import {
  START_CREDITS,
  calculateAccuracy,
  evaluateRoundOutcome,
  applyOutcomeToStats
} from './scoring.js';
import { ArcadeAudio, SOUND_PACKS } from './audio.js';
import { VisualEffects } from './effects.js';
import {
  ACHIEVEMENTS,
  UNLOCKABLES,
  BADGE_LABELS,
  evaluateAchievements
} from './achievements.js';
import {
  createDefaultSave,
  loadSave,
  saveState,
  exportSaveJson,
  importSaveJson
} from './storage.js';

const $ = (id) => document.getElementById(id);

const MODES = [
  { id: 'CLASSIC', name: 'CLASSIC ARCADE', desc: 'Original 25-round arcade progression with streaks & x5 multipliers.' },
  { id: 'QUICK_5', name: 'QUICK PLAY (5Q)', desc: 'Fast 5-question sprint for a quick arcade break.' },
  { id: 'QUICK_10', name: 'QUICK PLAY (10Q)', desc: 'Balanced 10-question arcade session.' },
  { id: 'QUICK_15', name: 'QUICK PLAY (15Q)', desc: 'Extended 15-question challenge.' },
  { id: 'ENDLESS', name: 'ENDLESS ARCADE', desc: 'Play until you quit. No repeats until the pool is exhausted.' },
  { id: 'TIME_ATTACK', name: 'TIME ATTACK (2 MIN)', desc: 'Answer as many questions as possible in 120 seconds with speed bonuses!' },
  { id: 'DAILY', name: 'DAILY CHALLENGE', desc: 'Deterministic 10-question daily seed shared by calendar date.' },
  { id: 'PRACTICE', name: 'PRACTICE MODE', desc: 'Learn with explanations and zero credit penalties.' }
];

const POWERUP_DEFS = [
  { id: 'doubleReward', label: '2X REWARD', maxUses: 2 },
  { id: 'safetyNet', label: 'SAFETY NET', maxUses: 2 },
  { id: 'slowMo', label: 'SLOW-MO', maxUses: 2 },
  { id: 'hintToken', label: 'HINT TOKEN', maxUses: 3 },
  { id: 'bonusStreak', label: 'STREAK SHIELD', maxUses: 1 }
];

const fsm = new GameStateMachine(GAME_STATES.START);
const audio = new ArcadeAudio();
const fx = new VisualEffects($('fx-canvas'), $('arcade-cabinet'));
const wheel = new WheelEngine($('wheel-canvas'), {
  onTick: () => audio.play('tick'),
  onSpeedChange: (vel, phase) => {
    const el = $('wheel-speed-status');
    if (el) {
      const label = phase === 'still' ? 'READY' : `${phase.toUpperCase()} (${Math.round(vel)}°/S)`;
      el.textContent = `STATUS: ${label}`;
    }
  },
  onSettle: (sectorIdx) => handleWheelSettled(sectorIdx)
});

let save = createDefaultSave();

const session = {
  mode: 'CLASSIC',
  category: 'ALL',
  difficulty: 'ALL',
  queue: [],
  qCursor: 0,
  currentQuestion: null,
  shuffledOptions: [],
  correctIndex: 0,
  streak: 0,
  multiplier: 1,
  startCredits: START_CREDITS,
  correctCount: 0,
  incorrectCount: 0,
  timeAttackScore: 0,
  timeRemaining: 120,
  timerHandle: null,
  questionStartedAt: 0,
  powerupsRemaining: {},
  activePowerups: {
    doubleReward: false,
    safetyNet: false,
    slowMo: false,
    hintUsed: false,
    bonusStreak: false
  }
};

let currentSubView = 'MENU'; // MENU | MODE | CATEGORY | DIFFICULTY | STATS | ACHIEVEMENTS | SETTINGS
let toastTimeout = null;

function showToast(msg) {
  const el = $('toast-banner');
  el.textContent = msg;
  el.classList.remove('hidden');
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.add('hidden'), 2800);
}

function showModal(title, body, onConfirm) {
  $('modal-title').textContent = title;
  $('modal-body').textContent = body;
  $('modal-backdrop').classList.remove('hidden');
  const confirmBtn = $('modal-confirm');
  const cancelBtn = $('modal-cancel');

  const cleanup = () => {
    $('modal-backdrop').classList.add('hidden');
    confirmBtn.onclick = null;
    cancelBtn.onclick = null;
  };
  cancelBtn.onclick = () => {
    audio.play('click');
    cleanup();
  };
  confirmBtn.onclick = () => {
    audio.play('click');
    cleanup();
    onConfirm();
  };
}

function applyVisualSettings() {
  const s = save.settings;
  const sysReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reduced = Boolean(s.reducedMotion || sysReduced);

  document.body.className = `bg-${s.bgTheme || 'gridCyan'}${(!s.crtEffects || reduced) ? ' reduced-fx' : ''}`;

  const ptr = $('wheel-pointer');
  if (ptr) {
    ptr.className = `pointer-triangle ${s.pointerStyle || 'triangle'}`;
  }

  wheel.setTheme(s.wheelTheme);
  wheel.setVisualPrefs({ motionBlur: s.motionBlur, reducedMotion: reduced });
  fx.setReducedMotion(reduced);

  audio.configure({
    sfxEnabled: s.sfxEnabled,
    musicEnabled: s.musicEnabled,
    masterVolume: s.masterVolume,
    soundPack: s.soundPack
  });

  $('btn-sound-top').textContent = s.sfxEnabled ? 'SFX: ON' : 'SFX: OFF';
  $('brand-sub').textContent = `${BADGE_LABELS[s.badge] || 'ARCADE ROOKIE'} // AMUSEMENT ONLY`;
}

function updateHUD() {
  const modeLabel = session.mode.replace('_', ' ');
  $('hud-mode').textContent = modeLabel;

  const total = session.mode === 'ENDLESS' || session.mode === 'TIME_ATTACK'
    ? '∞'
    : String(session.queue.length).padStart(2, '0');
  const cur = String(session.qCursor + 1).padStart(2, '0');
  $('hud-round').textContent = `${cur}/${total}`;

  const credEl = $('hud-credits');
  credEl.textContent = save.credits < 0 ? `DEBT ${save.credits}` : String(save.credits);
  credEl.className = `hud-val${save.credits < 0 ? ' debt' : ''}`;

  const streakEl = $('hud-streak');
  streakEl.textContent = String(session.streak);
  streakEl.className = `hud-val ${session.streak >= 3 ? 'streak-hot' : 'cyan'}`;

  $('hud-mult').textContent = `x${session.multiplier}`;
}

function hideAllScreens() {
  for (const id of [
    'screen-start', 'screen-menu', 'screen-mode', 'screen-category',
    'screen-difficulty', 'screen-question', 'screen-wheel', 'screen-result',
    'screen-pause', 'screen-stats', 'screen-achievements', 'screen-settings',
    'screen-summary'
  ]) {
    $(id).classList.add('hidden');
  }
}

function renderActiveScreen() {
  hideAllScreens();
  const state = fsm.getState();

  const inGame = [
    GAME_STATES.QUESTION, GAME_STATES.READY, GAME_STATES.SPINNING,
    GAME_STATES.BRAKING, GAME_STATES.RESULT, GAME_STATES.PAUSED
  ].includes(state);

  $('btn-pause-top').disabled = !([GAME_STATES.QUESTION, GAME_STATES.READY, GAME_STATES.SPINNING, GAME_STATES.BRAKING].includes(state));
  $('btn-menu-top').disabled = state === GAME_STATES.START;

  if (state === GAME_STATES.START) {
    $('screen-start').classList.remove('hidden');
    $('hud-strip').classList.add('hidden');
    $('header-actions').classList.add('hidden');
    return;
  }

  $('hud-strip').classList.remove('hidden');
  $('header-actions').classList.remove('hidden');

  if (state === GAME_STATES.MENU) {
    if (currentSubView === 'MODE') $('screen-mode').classList.remove('hidden');
    else if (currentSubView === 'CATEGORY') $('screen-category').classList.remove('hidden');
    else if (currentSubView === 'DIFFICULTY') $('screen-difficulty').classList.remove('hidden');
    else if (currentSubView === 'STATS') {
      renderStatsScreen();
      $('screen-stats').classList.remove('hidden');
    } else if (currentSubView === 'ACHIEVEMENTS') {
      renderAchievementsScreen();
      $('screen-achievements').classList.remove('hidden');
    } else if (currentSubView === 'SETTINGS') {
      renderSettingsScreen();
      $('screen-settings').classList.remove('hidden');
    } else {
      updateDailyMenuDesc();
      $('screen-menu').classList.remove('hidden');
    }
  } else if (state === GAME_STATES.QUESTION) {
    $('screen-question').classList.remove('hidden');
  } else if (state === GAME_STATES.READY || state === GAME_STATES.SPINNING || state === GAME_STATES.BRAKING) {
    $('screen-wheel').classList.remove('hidden');
    wheel.resize();
  } else if (state === GAME_STATES.RESULT) {
    $('screen-result').classList.remove('hidden');
  } else if (state === GAME_STATES.PAUSED) {
    $('screen-pause').classList.remove('hidden');
  } else if (state === GAME_STATES.GAME_COMPLETE) {
    $('screen-summary').classList.remove('hidden');
  }

  if (!inGame) {
    updateHUD();
  }
}

function updateDailyMenuDesc() {
  const today = getLocalDateKey();
  const rec = save.records.dailyResults[today];
  $('daily-status-desc').textContent = rec
    ? `Completed today (${today}): ${rec.correct}/${rec.total} correct (${rec.score >= 0 ? '+' : ''}${rec.score} CR).`
    : `Play today's (${today}) deterministic 10-round challenge.`;
}

/* ============================================================
   SELECTORS RENDERING
   ============================================================ */
function renderModeSelector() {
  const grid = $('mode-grid');
  grid.innerHTML = '';
  for (const m of MODES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `card-btn${session.mode === m.id ? ' selected' : ''}`;
    btn.dataset.modeId = m.id;
    btn.innerHTML = `<span class="card-title">${m.name}</span><span class="card-desc">${m.desc}</span>`;
    btn.onclick = () => {
      audio.play('click');
      session.mode = m.id;
      renderModeSelector();
    };
    grid.appendChild(btn);
  }
}

function renderCategorySelector() {
  const grid = $('category-grid');
  grid.innerHTML = '';
  const allCats = ['ALL', ...CATEGORIES];
  for (const cat of allCats) {
    const count = cat === 'ALL' ? QUESTIONS.length : QUESTIONS.filter((q) => q.category === cat).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `card-btn${session.category === cat ? ' selected' : ''}`;
    btn.innerHTML = `<span class="card-title">${cat === 'ALL' ? 'ALL CATEGORIES' : cat.toUpperCase()}</span><span class="card-desc">${count} QUESTIONS</span>`;
    btn.onclick = () => {
      audio.play('click');
      session.category = cat;
      renderCategorySelector();
    };
    grid.appendChild(btn);
  }
}

function renderDifficultySelector() {
  const grid = $('difficulty-grid');
  grid.innerHTML = '';
  const allDiffs = [
    { id: 'ALL', desc: 'Balanced mix of Easy, Normal, Hard, and Expert.' },
    { id: 'EASY', desc: 'Accessible general knowledge.' },
    { id: 'NORMAL', desc: 'Moderately challenging factual questions.' },
    { id: 'HARD', desc: 'Specialised knowledge and less obvious facts.' },
    { id: 'EXPERT', desc: 'Challenging questions with tight distractors.' }
  ];
  for (const d of allDiffs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `card-btn${session.difficulty === d.id ? ' selected' : ''}`;
    btn.innerHTML = `<span class="card-title">${d.id === 'ALL' ? 'ALL DIFFICULTIES' : d.id}</span><span class="card-desc">${d.desc}</span>`;
    btn.onclick = () => {
      audio.play('click');
      session.difficulty = d.id;
      renderDifficultySelector();
    };
    grid.appendChild(btn);
  }
}

/* ============================================================
   GAMEPLAY SESSION FLOW
   ============================================================ */
function stopTimeAttackTimer() {
  if (session.timerHandle) {
    clearInterval(session.timerHandle);
    session.timerHandle = null;
  }
}

function startTimeAttackTimer() {
  stopTimeAttackTimer();
  session.timerHandle = setInterval(() => {
    if (fsm.getState() === GAME_STATES.PAUSED) return;
    session.timeRemaining -= 1;
    updateTimerDisplay();
    if (session.timeRemaining <= 0) {
      session.timeRemaining = 0;
      stopTimeAttackTimer();
      wheel.stopLoop();
      completeSession('TIME UP!');
    }
  }, 1000);
}

function updateTimerDisplay() {
  const show = session.mode === 'TIME_ATTACK';
  $('q-badge-timer').classList.toggle('hidden', !show);
  $('wheel-timer-status').classList.toggle('hidden', !show);
  if (show) {
    const txt = `${Math.max(0, session.timeRemaining)}S`;
    $('q-badge-timer').textContent = txt;
    $('wheel-timer-status').textContent = `TIME: ${txt}`;
  }
}

function startSession(modeOverride = null) {
  if (modeOverride) session.mode = modeOverride;
  stopTimeAttackTimer();

  let engineMode = session.mode;
  let count = 25;
  if (session.mode === 'QUICK_5') { engineMode = 'QUICK'; count = 5; }
  else if (session.mode === 'QUICK_10') { engineMode = 'QUICK'; count = 10; }
  else if (session.mode === 'QUICK_15') { engineMode = 'QUICK'; count = 15; }

  session.queue = buildSessionQueue(QUESTIONS, {
    mode: engineMode,
    category: session.mode === 'DAILY' ? 'ALL' : session.category,
    difficulty: session.mode === 'DAILY' ? 'ALL' : session.difficulty,
    count,
    dateKey: getLocalDateKey(),
    contentVersion: CONTENT_VERSION
  });

  session.qCursor = 0;
  session.streak = 0;
  session.multiplier = 1;
  session.startCredits = save.credits;
  session.correctCount = 0;
  session.incorrectCount = 0;
  session.timeAttackScore = 0;
  session.timeRemaining = 120;

  session.powerupsRemaining = {};
  for (const p of POWERUP_DEFS) {
    session.powerupsRemaining[p.id] = session.mode === 'PRACTICE' ? 0 : p.maxUses;
  }

  if (session.mode === 'TIME_ATTACK') {
    startTimeAttackTimer();
  }

  loadQuestionRound();
}

function loadQuestionRound() {
  // Refill pool in Endless or Time Attack if exhausted
  if (session.qCursor >= session.queue.length) {
    if (session.mode === 'ENDLESS' || session.mode === 'TIME_ATTACK') {
      session.queue = buildSessionQueue(QUESTIONS, {
        mode: session.mode,
        category: session.category,
        difficulty: session.difficulty
      });
      session.qCursor = 0;
    } else {
      completeSession('SESSION COMPLETE!');
      return;
    }
  }

  session.currentQuestion = session.queue[session.qCursor];
  session.questionStartedAt = Date.now();
  session.activePowerups = {
    doubleReward: false,
    safetyNet: false,
    slowMo: false,
    hintUsed: false,
    bonusStreak: false
  };
  wheel.setSlowMotion(false);
  $('wheel-hint-banner').classList.add('hidden');

  const q = session.currentQuestion;
  const totalTxt = (session.mode === 'ENDLESS' || session.mode === 'TIME_ATTACK') ? '∞' : String(session.queue.length).padStart(2, '0');
  $('q-badge-num').textContent = `Q.${String(session.qCursor + 1).padStart(2, '0')}/${totalTxt}`;
  $('q-badge-cat').textContent = q.category.toUpperCase();
  $('q-badge-diff').textContent = q.difficulty;
  $('q-text').textContent = q.question;

  updateTimerDisplay();
  updateHUD();
  fsm.transition(GAME_STATES.QUESTION);
  renderActiveScreen();
}

function onContinueToWheel() {
  if (!fsm.is(GAME_STATES.QUESTION)) return;
  audio.play('click');

  const shuffled = shuffleQuestionOptions(session.currentQuestion);
  session.shuffledOptions = shuffled.options;
  session.correctIndex = shuffled.correctIndex;

  wheel.reset();
  wheel.setOptions(session.shuffledOptions);
  $('btn-run').disabled = false;
  $('btn-stop').disabled = true;
  $('wheel-speed-status').textContent = 'STATUS: READY';

  fsm.transition(GAME_STATES.READY);
  renderPowerupBar();
  renderActiveScreen();
}

function renderPowerupBar() {
  const bar = $('powerup-bar');
  bar.innerHTML = '';
  if (session.mode === 'PRACTICE') return;

  for (const p of POWERUP_DEFS) {
    const left = session.powerupsRemaining[p.id] || 0;
    const isActive = (p.id === 'hintToken' && session.activePowerups.hintUsed) || Boolean(session.activePowerups[p.id]);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `powerup-btn${isActive ? ' active' : ''}`;
    btn.textContent = `${p.label} (${left})`;
    btn.disabled = left <= 0 || isActive || !fsm.is(GAME_STATES.READY);
    btn.onclick = () => activatePowerup(p.id);
    bar.appendChild(btn);
  }
}

function activatePowerup(id) {
  if (!fsm.is(GAME_STATES.READY)) return;
  if ((session.powerupsRemaining[id] || 0) <= 0) return;

  audio.play('powerup');
  session.powerupsRemaining[id] -= 1;

  if (id === 'slowMo') {
    session.activePowerups.slowMo = true;
    wheel.setSlowMotion(true);
  } else if (id === 'hintToken') {
    session.activePowerups.hintUsed = true;
    const banner = $('wheel-hint-banner');
    banner.textContent = generateClue(session.currentQuestion);
    banner.classList.remove('hidden');
  } else {
    session.activePowerups[id] = true;
  }

  renderPowerupBar();
}

function onRunWheel() {
  if (!fsm.is(GAME_STATES.READY)) return;
  audio.play('click');
  audio.play('spin');
  fsm.transition(GAME_STATES.SPINNING);
  $('btn-run').disabled = true;
  $('btn-stop').disabled = false;
  renderPowerupBar();
  wheel.startSpin();
}

function onStopWheel() {
  if (!fsm.is(GAME_STATES.SPINNING)) return;
  audio.play('click');
  audio.play('brake');
  fsm.transition(GAME_STATES.BRAKING);
  $('btn-stop').disabled = true;
  wheel.requestStop();
}

function handleWheelSettled(selectedSectorIndex) {
  if (!fsm.is(GAME_STATES.BRAKING)) return;

  const isCorrect = selectedSectorIndex === session.correctIndex;
  const elapsedSec = (Date.now() - session.questionStartedAt) / 1000;
  const speedBonus = (session.mode === 'TIME_ATTACK' && isCorrect && elapsedSec < 12) ? 50 : 0;

  const outcome = evaluateRoundOutcome({
    credits: save.credits,
    streak: session.streak,
    multiplier: session.multiplier,
    isCorrect,
    category: session.currentQuestion.category,
    difficulty: session.currentQuestion.difficulty,
    practiceMode: session.mode === 'PRACTICE',
    doubleReward: session.activePowerups.doubleReward,
    safetyNet: session.activePowerups.safetyNet,
    bonusStreak: session.activePowerups.bonusStreak,
    timeAttackSpeedBonus: speedBonus
  });

  save.credits = outcome.credits;
  session.streak = outcome.streak;
  session.multiplier = outcome.multiplier;
  if (isCorrect) {
    session.correctCount += 1;
    session.timeAttackScore += Math.max(100, outcome.delta);
  } else {
    session.incorrectCount += 1;
  }

  save.stats = applyOutcomeToStats(save.stats, outcome, {
    isCorrect,
    category: session.currentQuestion.category,
    difficulty: session.currentQuestion.difficulty
  });

  // Check achievements
  const newlyUnlocked = evaluateAchievements(save.achievements, save.stats);
  for (const ach of newlyUnlocked) {
    save.achievements.push(ach.id);
    save.credits += ach.reward;
    audio.play('achievement');
    showToast(`ACHIEVEMENT: ${ach.title} (+${ach.reward} CR)`);
  }

  saveState(save);
  updateHUD();

  // Populate Result Screen
  const verdictEl = $('res-verdict');
  if (isCorrect) {
    audio.play('win');
    verdictEl.textContent = speedBonus > 0 ? '★ SPEED JACKPOT ★' : '★ JACKPOT ★';
    verdictEl.className = 'result-verdict win';
    const rect = $('wheel-canvas').getBoundingClientRect();
    fx.burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 75, save.settings.victoryFx);
  } else {
    audio.play('lose');
    fx.shake();
    verdictEl.textContent = outcome.protectedBySafetyNet ? '■ SHIELDED MISS ■' : '■ MISS ■';
    verdictEl.className = 'result-verdict lose';
  }

  $('res-selected').textContent = session.shuffledOptions[selectedSectorIndex];
  $('res-correct').textContent = session.shuffledOptions[session.correctIndex];

  if (outcome.practiceMode) {
    $('res-credit-change').textContent = 'PRACTICE (0 CR)';
  } else if (outcome.delta > 0) {
    $('res-credit-change').textContent = `+${outcome.delta} CR`;
  } else if (outcome.delta < 0) {
    $('res-credit-change').textContent = `${outcome.delta} CR`;
  } else {
    $('res-credit-change').textContent = '0 CR (SAFETY NET)';
  }

  $('res-streak-mult').textContent = `${session.streak} (x${session.multiplier})`;
  $('res-explanation').textContent = session.currentQuestion.explanation;
  $('res-source').innerHTML = `Source: <a href="${session.currentQuestion.sourceUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--cyan);">${session.currentQuestion.source}</a>`;

  fsm.transition(GAME_STATES.RESULT);
  renderActiveScreen();
}

function onNextQuestion() {
  if (!fsm.is(GAME_STATES.RESULT)) return;
  audio.play('click');
  session.qCursor += 1;
  loadQuestionRound();
}

function completeSession(titleText = 'SESSION COMPLETE!') {
  stopTimeAttackTimer();
  wheel.stopLoop();

  const totalPlayed = session.correctCount + session.incorrectCount;
  const acc = calculateAccuracy(session.correctCount, totalPlayed);
  const netCredits = save.credits - session.startCredits;

  save.stats.totalGamesCompleted += 1;
  if (acc > save.stats.highestSessionAccuracy) {
    save.stats.highestSessionAccuracy = acc;
  }

  if (session.mode === 'CLASSIC' && save.credits > save.records.bestClassicCredits) {
    save.records.bestClassicCredits = save.credits;
  }
  if (session.mode === 'TIME_ATTACK' && session.timeAttackScore > save.records.bestTimeAttackScore) {
    save.records.bestTimeAttackScore = session.timeAttackScore;
  }
  if (session.mode === 'DAILY') {
    const today = getLocalDateKey();
    save.records.dailyResults[today] = {
      score: netCredits,
      correct: session.correctCount,
      total: totalPlayed,
      completedAt: new Date().toISOString()
    };
  }

  const newlyUnlocked = evaluateAchievements(save.achievements, save.stats, {
    completedMode: session.mode,
    sessionCorrect: session.correctCount
  });
  for (const ach of newlyUnlocked) {
    save.achievements.push(ach.id);
    save.credits += ach.reward;
    audio.play('achievement');
    showToast(`ACHIEVEMENT: ${ach.title} (+${ach.reward} CR)`);
  }

  saveState(save);
  updateHUD();

  $('summary-title').textContent = titleText;
  $('summary-content').innerHTML = `
    <div class="stat-row"><span>MODE</span><span>${session.mode.replace('_', ' ')}</span></div>
    <div class="stat-row"><span>ROUNDS PLAYED</span><span>${totalPlayed}</span></div>
    <div class="stat-row"><span>CORRECT / INCORRECT</span><span>${session.correctCount} / ${session.incorrectCount}</span></div>
    <div class="stat-row"><span>SESSION ACCURACY</span><span>${acc}%</span></div>
    <div class="stat-row"><span>NET CREDIT CHANGE</span><span>${netCredits >= 0 ? '+' : ''}${netCredits} CR</span></div>
    <div class="stat-row"><span>CURRENT CREDITS</span><span>${save.credits} CR</span></div>
  `;

  fsm.transition(GAME_STATES.GAME_COMPLETE);
  renderActiveScreen();
}

/* ============================================================
   STATS, ACHIEVEMENTS, SETTINGS SCREENS
   ============================================================ */
function renderStatsScreen() {
  const st = save.stats;
  const totalAcc = calculateAccuracy(st.correctAnswers, st.roundsCompleted);
  let html = `
    <div class="stat-row"><span>TOTAL ROUNDS COMPLETED</span><span>${st.roundsCompleted}</span></div>
    <div class="stat-row"><span>CORRECT / INCORRECT</span><span>${st.correctAnswers} / ${st.incorrectAnswers}</span></div>
    <div class="stat-row"><span>OVERALL ACCURACY</span><span>${totalAcc}%</span></div>
    <div class="stat-row"><span>CURRENT / BEST STREAK</span><span>${st.currentStreak} / ${st.bestStreak}</span></div>
    <div class="stat-row"><span>HIGHEST MULTIPLIER</span><span>x${st.highestMultiplier}</span></div>
    <div class="stat-row"><span>HIGHEST CREDIT BALANCE</span><span>${st.highestCredits} CR</span></div>
    <div class="stat-row"><span>TOTAL EARNED / LOST</span><span>+${st.totalCreditsEarned} / -${st.totalCreditsLost}</span></div>
    <div class="stat-row"><span>BEST TIME ATTACK SCORE</span><span>${save.records.bestTimeAttackScore}</span></div>
    <div class="stat-row"><span>BEST SESSION ACCURACY</span><span>${st.highestSessionAccuracy}%</span></div>
    <div class="stat-row"><span>GAMES COMPLETED</span><span>${st.totalGamesCompleted}</span></div>
    <div style="margin:14px 0 6px; color:var(--yellow); font-size:10px;">CATEGORY PERFORMANCE</div>
  `;

  for (const cat of CATEGORIES) {
    const c = st.byCategory[cat] || { played: 0, correct: 0 };
    const acc = calculateAccuracy(c.correct, c.played);
    html += `<div class="stat-row"><span>${cat.toUpperCase()}</span><span>${c.correct}/${c.played} (${acc}%)</span></div>`;
  }

  html += `<div style="margin:14px 0 6px; color:var(--yellow); font-size:10px;">DIFFICULTY PERFORMANCE</div>`;
  for (const diff of DIFFICULTIES) {
    const d = st.byDifficulty[diff] || { played: 0, correct: 0 };
    const acc = calculateAccuracy(d.correct, d.played);
    html += `<div class="stat-row"><span>${diff}</span><span>${d.correct}/${d.played} (${acc}%)</span></div>`;
  }

  $('stats-content').innerHTML = html;
}

function renderAchievementsScreen() {
  let html = `<div style="margin-bottom:10px; color:var(--cyan); font-size:10px;">UNLOCKED ${save.achievements.length} / ${ACHIEVEMENTS.length} ACHIEVEMENTS</div>`;
  for (const ach of ACHIEVEMENTS) {
    const isUnlocked = save.achievements.includes(ach.id);
    html += `
      <div class="ach-item${isUnlocked ? ' unlocked' : ''}">
        <div>
          <div style="font-size:10px; color:var(--yellow);">${isUnlocked ? '★ ' : ''}${ach.title}</div>
          <div style="font-size:8px; color:var(--paper); margin-top:4px; line-height:1.5;">${ach.desc}</div>
        </div>
        <div style="font-size:9px; color:var(--green); white-space:nowrap;">${isUnlocked ? 'UNLOCKED' : `+${ach.reward} CR`}</div>
      </div>
    `;
  }

  html += `<div style="margin:16px 0 10px; color:var(--magenta); font-size:10px;">VIRTUAL CREDIT UNLOCKS (BALANCE: ${save.credits} CR)</div>`;
  for (const item of UNLOCKABLES) {
    const owned = (save.unlocks[item.category] || []).includes(item.id);
    const equipped = save.settings[item.settingKey] === item.id;
    html += `
      <div class="ach-item${owned ? ' unlocked' : ''}">
        <div>
          <div style="font-size:9px; color:var(--yellow);">${item.name}</div>
          <div style="font-size:8px; color:var(--cyan); margin-top:4px;">${owned ? (equipped ? 'EQUIPPED' : 'OWNED') : `COST: ${item.cost} VIRTUAL CR`}</div>
        </div>
        <button class="btn-mini" data-unlock-id="${item.id}" type="button">
          ${equipped ? 'ACTIVE' : (owned ? 'EQUIP' : 'UNLOCK')}
        </button>
      </div>
    `;
  }

  const container = $('ach-content');
  container.innerHTML = html;
  container.querySelectorAll('[data-unlock-id]').forEach((btn) => {
    btn.onclick = () => {
      const item = UNLOCKABLES.find((u) => u.id === btn.dataset.unlockId);
      if (!item) return;
      const owned = (save.unlocks[item.category] || []).includes(item.id);
      if (owned) {
        audio.play('click');
        save.settings[item.settingKey] = item.id;
        applyVisualSettings();
        saveState(save);
        renderAchievementsScreen();
      } else if (save.credits >= item.cost) {
        audio.play('powerup');
        save.credits -= item.cost;
        save.unlocks[item.category].push(item.id);
        save.settings[item.settingKey] = item.id;
        applyVisualSettings();
        saveState(save);
        updateHUD();
        renderAchievementsScreen();
        showToast(`UNLOCKED: ${item.name}`);
      } else {
        audio.play('lose');
        showToast(`NEED ${item.cost} VIRTUAL CREDITS`);
      }
    };
  });
}

function renderSettingsScreen() {
  const s = save.settings;
  const container = $('settings-content');
  container.innerHTML = `
    <div class="setting-row">
      <span>SOUND EFFECTS (SFX)</span>
      <button class="btn-mini" id="set-sfx" type="button">${s.sfxEnabled ? 'ON' : 'OFF'}</button>
    </div>
    <div class="setting-row">
      <span>BACKGROUND MUSIC</span>
      <button class="btn-mini" id="set-music" type="button">${s.musicEnabled ? 'ON' : 'OFF'}</button>
    </div>
    <div class="setting-row">
      <span>OVERALL VOLUME (${Math.round(s.masterVolume * 100)}%)</span>
      <input type="range" id="set-vol" min="0" max="100" value="${Math.round(s.masterVolume * 100)}">
    </div>
    <div class="setting-row">
      <span>CRT SCANLINES</span>
      <button class="btn-mini" id="set-crt" type="button">${s.crtEffects ? 'ON' : 'OFF'}</button>
    </div>
    <div class="setting-row">
      <span>REDUCED MOTION</span>
      <button class="btn-mini" id="set-reduced" type="button">${s.reducedMotion ? 'ON' : 'OFF'}</button>
    </div>
    <div class="setting-row">
      <span>WHEEL MOTION BLUR</span>
      <button class="btn-mini" id="set-blur" type="button">${s.motionBlur ? 'ON' : 'OFF'}</button>
    </div>
    <div class="setting-row">
      <span>WHEEL THEME</span>
      <select id="set-wheel-theme" style="background:#040B14; color:var(--paper); border:2px solid var(--cyan); padding:6px;">
        ${save.unlocks.wheelThemes.map((id) => `<option value="${id}" ${s.wheelTheme === id ? 'selected' : ''}>${WHEEL_THEMES[id]?.name || id}</option>`).join('')}
      </select>
    </div>
    <div class="setting-row">
      <span>SOUND PACK</span>
      <select id="set-sound-pack" style="background:#040B14; color:var(--paper); border:2px solid var(--cyan); padding:6px;">
        ${save.unlocks.soundPacks.map((id) => `<option value="${id}" ${s.soundPack === id ? 'selected' : ''}>${SOUND_PACKS[id]?.name || id}</option>`).join('')}
      </select>
    </div>
    <div class="setting-row">
      <span>EXPORT / IMPORT SAVE DATA</span>
      <div style="display:flex; gap:8px;">
        <button class="btn-mini" id="set-export" type="button">EXPORT</button>
        <button class="btn-mini" id="set-import" type="button">IMPORT</button>
      </div>
    </div>
    <div class="setting-row">
      <span>RESET ALL PROGRESS</span>
      <button class="btn-mini danger" id="set-reset" type="button">RESET PROGRESS</button>
    </div>
  `;

  $('set-sfx').onclick = () => {
    s.sfxEnabled = !s.sfxEnabled;
    applyVisualSettings();
    audio.play('click');
    saveState(save);
    renderSettingsScreen();
  };
  $('set-music').onclick = () => {
    audio.play('click');
    s.musicEnabled = !s.musicEnabled;
    applyVisualSettings();
    saveState(save);
    renderSettingsScreen();
  };
  $('set-vol').oninput = (e) => {
    s.masterVolume = Number(e.target.value) / 100;
    applyVisualSettings();
    saveState(save);
    renderSettingsScreen();
  };
  $('set-crt').onclick = () => {
    audio.play('click');
    s.crtEffects = !s.crtEffects;
    applyVisualSettings();
    saveState(save);
    renderSettingsScreen();
  };
  $('set-reduced').onclick = () => {
    audio.play('click');
    s.reducedMotion = !s.reducedMotion;
    applyVisualSettings();
    saveState(save);
    renderSettingsScreen();
  };
  $('set-blur').onclick = () => {
    audio.play('click');
    s.motionBlur = !s.motionBlur;
    applyVisualSettings();
    saveState(save);
    renderSettingsScreen();
  };
  $('set-wheel-theme').onchange = (e) => {
    audio.play('click');
    s.wheelTheme = e.target.value;
    applyVisualSettings();
    saveState(save);
  };
  $('set-sound-pack').onchange = (e) => {
    s.soundPack = e.target.value;
    applyVisualSettings();
    audio.play('click');
    saveState(save);
  };
  $('set-export').onclick = () => {
    audio.play('click');
    const json = exportSaveJson(save);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `guess-wheel-save-${getLocalDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('SAVE EXPORTED');
  };
  $('set-import').onclick = () => {
    audio.play('click');
    $('import-textarea').value = '';
    $('import-backdrop').classList.remove('hidden');
  };
  $('set-reset').onclick = () => {
    audio.play('click');
    showModal(
      'RESET ALL PROGRESS?',
      'This will permanently erase credits, stats, achievements, and unlocks back to factory settings.',
      () => {
        save = createDefaultSave();
        saveState(save);
        applyVisualSettings();
        updateHUD();
        renderSettingsScreen();
        showToast('PROGRESS RESET');
      }
    );
  };
}

/* ============================================================
   EVENT BINDINGS & BOOT
   ============================================================ */
function insertCoin() {
  if (!fsm.is(GAME_STATES.START)) return;
  audio.unlock();
  audio.play('coin');
  currentSubView = 'MENU';
  fsm.transition(GAME_STATES.MENU);
  renderActiveScreen();
}

$('screen-start').addEventListener('click', insertCoin);

$('menu-play-btn').addEventListener('click', () => {
  audio.play('click');
  currentSubView = 'MODE';
  renderModeSelector();
  renderActiveScreen();
});

$('menu-daily-btn').addEventListener('click', () => {
  audio.play('click');
  startSession('DAILY');
});

$('menu-stats-btn').addEventListener('click', () => {
  audio.play('click');
  currentSubView = 'STATS';
  renderActiveScreen();
});

$('menu-ach-btn').addEventListener('click', () => {
  audio.play('click');
  currentSubView = 'ACHIEVEMENTS';
  renderActiveScreen();
});

$('menu-settings-btn').addEventListener('click', () => {
  audio.play('click');
  currentSubView = 'SETTINGS';
  renderActiveScreen();
});

$('mode-back-btn').addEventListener('click', () => {
  audio.play('click');
  currentSubView = 'MENU';
  renderActiveScreen();
});
$('mode-next-btn').addEventListener('click', () => {
  audio.play('click');
  if (session.mode === 'DAILY') {
    startSession('DAILY');
    return;
  }
  currentSubView = 'CATEGORY';
  renderCategorySelector();
  renderActiveScreen();
});

$('cat-back-btn').addEventListener('click', () => {
  audio.play('click');
  currentSubView = 'MODE';
  renderActiveScreen();
});
$('cat-next-btn').addEventListener('click', () => {
  audio.play('click');
  currentSubView = 'DIFFICULTY';
  renderDifficultySelector();
  renderActiveScreen();
});

$('diff-back-btn').addEventListener('click', () => {
  audio.play('click');
  currentSubView = 'CATEGORY';
  renderActiveScreen();
});
$('diff-start-btn').addEventListener('click', () => {
  audio.play('click');
  startSession();
});

$('btn-continue').addEventListener('click', onContinueToWheel);
$('btn-run').addEventListener('click', onRunWheel);
$('btn-stop').addEventListener('click', onStopWheel);
$('btn-next').addEventListener('click', onNextQuestion);

$('btn-sound-top').addEventListener('click', () => {
  audio.unlock();
  save.settings.sfxEnabled = !save.settings.sfxEnabled;
  applyVisualSettings();
  if (save.settings.sfxEnabled) audio.play('click');
  saveState(save);
});

$('btn-pause-top').addEventListener('click', () => {
  if (fsm.pause()) {
    audio.play('click');
    wheel.stopLoop();
    renderActiveScreen();
  }
});

$('btn-resume').addEventListener('click', () => {
  if (fsm.resume()) {
    audio.play('click');
    const st = fsm.getState();
    if (st === GAME_STATES.SPINNING || st === GAME_STATES.BRAKING) {
      wheel.startLoop();
    }
    renderActiveScreen();
  }
});

$('btn-quit-session').addEventListener('click', () => {
  audio.play('click');
  completeSession('SESSION ENDED');
});

$('btn-menu-top').addEventListener('click', () => {
  audio.play('click');
  const st = fsm.getState();
  if (st === GAME_STATES.MENU || st === GAME_STATES.GAME_COMPLETE) {
    currentSubView = 'MENU';
    fsm.transition(GAME_STATES.MENU);
    renderActiveScreen();
  } else {
    showModal('RETURN TO MAIN MENU?', 'End the current round and return to the main arcade menu?', () => {
      stopTimeAttackTimer();
      wheel.stopLoop();
      currentSubView = 'MENU';
      fsm.transition(GAME_STATES.MENU);
      renderActiveScreen();
    });
  }
});

$('stats-back-btn').addEventListener('click', () => { audio.play('click'); currentSubView = 'MENU'; renderActiveScreen(); });
$('ach-back-btn').addEventListener('click', () => { audio.play('click'); currentSubView = 'MENU'; renderActiveScreen(); });
$('settings-back-btn').addEventListener('click', () => { audio.play('click'); currentSubView = 'MENU'; renderActiveScreen(); });

$('summary-replay-btn').addEventListener('click', () => { audio.play('click'); startSession(session.mode); });
$('summary-menu-btn').addEventListener('click', () => {
  audio.play('click');
  currentSubView = 'MENU';
  fsm.transition(GAME_STATES.MENU);
  renderActiveScreen();
});

$('import-cancel').addEventListener('click', () => {
  audio.play('click');
  $('import-backdrop').classList.add('hidden');
});
$('import-confirm').addEventListener('click', () => {
  audio.play('click');
  try {
    save = importSaveJson($('import-textarea').value);
    saveState(save);
    applyVisualSettings();
    updateHUD();
    $('import-backdrop').classList.add('hidden');
    renderSettingsScreen();
    showToast('SAVE IMPORTED');
  } catch (_) {
    showToast('INVALID SAVE JSON');
  }
});

// Keyboard controls
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (!$('modal-backdrop').classList.contains('hidden') || !$('import-backdrop').classList.contains('hidden')) return;

  if (e.code === 'Enter') {
    if (fsm.is(GAME_STATES.START)) insertCoin();
    else if (fsm.is(GAME_STATES.QUESTION)) onContinueToWheel();
    else if (fsm.is(GAME_STATES.RESULT)) onNextQuestion();
  } else if (e.code === 'Space') {
    if (fsm.is(GAME_STATES.READY)) { e.preventDefault(); onRunWheel(); }
    else if (fsm.is(GAME_STATES.SPINNING)) { e.preventDefault(); onStopWheel(); }
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (fsm.is(GAME_STATES.PAUSED)) {
      $('btn-resume').click();
    } else if (fsm.pause()) {
      wheel.stopLoop();
      renderActiveScreen();
    }
  }
});

window.addEventListener('resize', () => {
  fx.resize();
  wheel.resize();
});

// Register Service Worker for offline PWA support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Boot
const loaded = loadSave();
save = loaded.data;
if (loaded.corrupted) {
  showToast('CORRUPTED SAVE RECOVERED TO DEFAULTS');
}
applyVisualSettings();
renderActiveScreen();
