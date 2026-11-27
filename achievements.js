/**
 * GUESS//WHEEL — Achievements & Virtual-Credit Unlockables
 * Strictly virtual earned credits only; zero real-money transactions.
 */

export const ACHIEVEMENTS = [
  {
    id: 'first_jackpot',
    title: 'FIRST JACKPOT',
    desc: 'Get your first correct answer.',
    reward: 100,
    check: (stats) => stats.correctAnswers >= 1
  },
  {
    id: 'perfect_five',
    title: 'PERFECT FIVE',
    desc: 'Achieve 5 consecutive correct answers.',
    reward: 250,
    check: (stats) => stats.bestStreak >= 5
  },
  {
    id: 'high_roller',
    title: 'HIGH ROLLER',
    desc: 'Reach the maximum x5 multiplier.',
    reward: 300,
    check: (stats) => stats.highestMultiplier >= 5
  },
  {
    id: 'knowledge_machine',
    title: 'KNOWLEDGE MACHINE',
    desc: 'Complete 50 trivia rounds.',
    reward: 400,
    check: (stats) => stats.roundsCompleted >= 50
  },
  {
    id: 'science_master',
    title: 'SCIENCE MASTER',
    desc: 'Reach >= 80% accuracy in Science and Technology (min 5 rounds).',
    reward: 350,
    check: (stats) => {
      const s = stats.byCategory['Science and Technology'];
      return Boolean(s && s.played >= 5 && s.correct / s.played >= 0.8);
    }
  },
  {
    id: 'arcade_legend',
    title: 'ARCADE LEGEND',
    desc: 'Complete a full 25-round Classic Arcade session.',
    reward: 500,
    check: (stats, ctx) => Boolean(ctx && ctx.completedMode === 'CLASSIC')
  },
  {
    id: 'daily_challenger',
    title: 'DAILY CHALLENGER',
    desc: 'Complete a Daily Challenge.',
    reward: 200,
    check: (stats, ctx) => Boolean(ctx && ctx.completedMode === 'DAILY')
  },
  {
    id: 'time_blitz',
    title: 'TIME BLITZ',
    desc: 'Score 5+ correct answers in a single Time Attack run.',
    reward: 300,
    check: (stats, ctx) => Boolean(ctx && ctx.completedMode === 'TIME_ATTACK' && ctx.sessionCorrect >= 5)
  },
  {
    id: 'credit_tycoon',
    title: 'CREDIT TYCOON',
    desc: 'Hold at least 3,000 virtual credits.',
    reward: 250,
    check: (stats) => stats.highestCredits >= 3000
  }
];

export const UNLOCKABLES = [
  { category: 'wheelThemes', settingKey: 'wheelTheme', id: 'cyber', name: 'CYBER OCEAN WHEEL', cost: 400 },
  { category: 'wheelThemes', settingKey: 'wheelTheme', id: 'sunset', name: 'SYNTHWAVE 84 WHEEL', cost: 600 },
  { category: 'wheelThemes', settingKey: 'wheelTheme', id: 'mono', name: 'PHOSPHOR GREEN WHEEL', cost: 800 },

  { category: 'bgThemes', settingKey: 'bgTheme', id: 'gridMagenta', name: 'MAGENTA GRID BG', cost: 300 },
  { category: 'bgThemes', settingKey: 'bgTheme', id: 'deepSpace', name: 'DEEP SPACE VOID BG', cost: 500 },

  { category: 'pointerStyles', settingKey: 'pointerStyle', id: 'laser', name: 'CYAN LASER POINTER', cost: 350 },
  { category: 'pointerStyles', settingKey: 'pointerStyle', id: 'crown', name: 'GOLD CROWN POINTER', cost: 550 },

  { category: 'victoryFx', settingKey: 'victoryFx', id: 'fountain', name: 'GOLD FOUNTAIN FX', cost: 400 },
  { category: 'victoryFx', settingKey: 'victoryFx', id: 'cyber', name: 'CYBER BURST FX', cost: 450 },

  { category: 'soundPacks', settingKey: 'soundPack', id: 'synthPulse', name: 'SYNTH PULSE SFX', cost: 350 },
  { category: 'soundPacks', settingKey: 'soundPack', id: 'chiptuneFm', name: 'CHIPTUNE SOFT SFX', cost: 450 },

  { category: 'badges', settingKey: 'badge', id: 'wizard', name: 'TRIVIA WIZARD BADGE', cost: 300 },
  { category: 'badges', settingKey: 'badge', id: 'champion', name: 'ARCADE CHAMPION BADGE', cost: 700 }
];

export const BADGE_LABELS = {
  rookie: 'ARCADE ROOKIE',
  wizard: 'TRIVIA WIZARD',
  champion: 'ARCADE CHAMPION'
};

export function evaluateAchievements(unlockedIds, stats, context = {}) {
  const newlyUnlocked = [];
  const existing = new Set(unlockedIds);
  for (const ach of ACHIEVEMENTS) {
    if (!existing.has(ach.id) && ach.check(stats, context)) {
      newlyUnlocked.push(ach);
    }
  }
  return newlyUnlocked;
}
