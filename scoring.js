/**
 * GUESS//WHEEL — Arcade Economy, Streak, Multiplier & Stats Engine
 * All credits are fictional amusement-only points with NO CASH VALUE.
 */

export const START_CREDITS = 1000;
export const BASE_REWARD = 100;
export const BASE_PENALTY = 100;
export const MAX_MULTIPLIER = 5;

export function createInitialStats() {
  return {
    roundsCompleted: 0,
    correctAnswers: 0,
    incorrectAnswers: 0,
    highestCredits: START_CREDITS,
    currentStreak: 0,
    bestStreak: 0,
    highestMultiplier: 1,
    totalCreditsEarned: 0,
    totalCreditsLost: 0,
    totalGamesCompleted: 0,
    highestSessionAccuracy: 0,
    byCategory: {},   // { [cat]: { played, correct } }
    byDifficulty: {}  // { [diff]: { played, correct } }
  };
}

export function calculateMultiplier(streak) {
  if (streak <= 1) return 1;
  return Math.min(streak, MAX_MULTIPLIER);
}

export function calculateAccuracy(correct, total) {
  if (!total || total <= 0) return 0;
  return Math.round((correct / total) * 1000) / 10;
}

/**
 * Evaluates one round's economy outcome and returns updated state + delta summary.
 * Gameplay is NEVER blocked when credits reach 0 or go negative.
 */
export function evaluateRoundOutcome({
  credits,
  streak,
  multiplier,
  isCorrect,
  category,
  difficulty,
  practiceMode = false,
  doubleReward = false,
  safetyNet = false,
  bonusStreak = false,
  timeAttackSpeedBonus = 0
}) {
  let nextCredits = credits;
  let nextStreak = streak;
  let nextMultiplier = multiplier;
  let delta = 0;
  let protectedBySafetyNet = false;
  let protectedByBonusStreak = false;

  if (practiceMode) {
    if (isCorrect) {
      nextStreak = streak + 1;
      nextMultiplier = calculateMultiplier(nextStreak);
    } else if (bonusStreak) {
      protectedByBonusStreak = true;
    } else {
      nextStreak = 0;
      nextMultiplier = 1;
    }
    return {
      credits: nextCredits,
      streak: nextStreak,
      multiplier: nextMultiplier,
      delta: 0,
      protectedBySafetyNet: false,
      protectedByBonusStreak,
      practiceMode: true
    };
  }

  if (isCorrect) {
    const activeMult = Math.max(1, Math.min(multiplier, MAX_MULTIPLIER));
    let reward = BASE_REWARD * activeMult;
    if (doubleReward) reward *= 2;
    reward += Math.max(0, timeAttackSpeedBonus);

    delta = reward;
    nextCredits += delta;
    nextStreak = streak + 1;
    nextMultiplier = calculateMultiplier(nextStreak);
  } else {
    if (safetyNet) {
      delta = 0;
      protectedBySafetyNet = true;
    } else {
      delta = -BASE_PENALTY;
      nextCredits += delta;
    }

    if (bonusStreak) {
      protectedByBonusStreak = true;
    } else {
      nextStreak = 0;
      nextMultiplier = 1;
    }
  }

  return {
    credits: nextCredits,
    streak: nextStreak,
    multiplier: nextMultiplier,
    delta,
    protectedBySafetyNet,
    protectedByBonusStreak,
    practiceMode: false,
    category,
    difficulty
  };
}

export function applyOutcomeToStats(stats, outcome, { isCorrect, category, difficulty }) {
  const next = {
    ...stats,
    byCategory: { ...stats.byCategory },
    byDifficulty: { ...stats.byDifficulty }
  };

  next.roundsCompleted += 1;
  if (isCorrect) {
    next.correctAnswers += 1;
  } else {
    next.incorrectAnswers += 1;
  }

  if (outcome.credits > next.highestCredits) {
    next.highestCredits = outcome.credits;
  }
  next.currentStreak = outcome.streak;
  if (outcome.streak > next.bestStreak) {
    next.bestStreak = outcome.streak;
  }
  if (outcome.multiplier > next.highestMultiplier) {
    next.highestMultiplier = outcome.multiplier;
  }

  if (outcome.delta > 0) {
    next.totalCreditsEarned += outcome.delta;
  } else if (outcome.delta < 0) {
    next.totalCreditsLost += Math.abs(outcome.delta);
  }

  if (category) {
    const prevCat = next.byCategory[category] || { played: 0, correct: 0 };
    next.byCategory[category] = {
      played: prevCat.played + 1,
      correct: prevCat.correct + (isCorrect ? 1 : 0)
    };
  }

  if (difficulty) {
    const prevDiff = next.byDifficulty[difficulty] || { played: 0, correct: 0 };
    next.byDifficulty[difficulty] = {
      played: prevDiff.played + 1,
      correct: prevDiff.correct + (isCorrect ? 1 : 0)
    };
  }

  return next;
}
