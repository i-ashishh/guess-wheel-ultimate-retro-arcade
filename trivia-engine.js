/**
 * GUESS//WHEEL — Trivia Engine
 * Question filtering, non-repeating session pools, deterministic Daily Challenge seeding,
 * and option shuffling with strict correctIndex preservation.
 */

export const CATEGORIES = [
  'Science and Technology',
  'Geography',
  'World History',
  'Space and Astronomy',
  'Sports',
  'Nature and Wildlife',
  'Entertainment and Pop Culture',
  'Mathematics and General Knowledge',
  'Everyday Facts'
];

export const DIFFICULTIES = ['EASY', 'NORMAL', 'HARD', 'EXPERT'];

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seedStr) {
  let a = hashString(seedStr) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shuffleArray(arr, rng = Math.random) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Shuffles the 6 options of a question while preserving exact tracking
 * of which sector index holds the correct answer.
 */
export function shuffleQuestionOptions(question, rng = Math.random) {
  const tagged = question.options.map((text, idx) => ({
    text,
    isCorrect: idx === question.correctIndex
  }));
  const shuffled = shuffleArray(tagged, rng);
  const correctIndex = shuffled.findIndex((item) => item.isCorrect);
  return {
    options: shuffled.map((item) => item.text),
    correctIndex
  };
}

export function filterQuestions(bank, { category = 'ALL', difficulty = 'ALL' } = {}) {
  return bank.filter((q) => {
    const catOk = category === 'ALL' || q.category === category;
    const diffOk = difficulty === 'ALL' || q.difficulty === difficulty;
    return catOk && diffOk;
  });
}

/**
 * Builds a non-repeating question queue for a session.
 */
export function buildSessionQueue(bank, {
  mode = 'CLASSIC',
  category = 'ALL',
  difficulty = 'ALL',
  count = 25,
  dateKey = getLocalDateKey(),
  contentVersion = '2.0.0'
} = {}) {
  if (mode === 'DAILY') {
    const rng = createSeededRng(`DAILY|${dateKey}|${contentVersion}`);
    const pool = shuffleArray(bank, rng);
    return pool.slice(0, Math.min(10, pool.length));
  }

  let pool = filterQuestions(bank, { category, difficulty });
  if (pool.length === 0) {
    // Fallback to category-only, then full bank
    pool = filterQuestions(bank, { category, difficulty: 'ALL' });
  }
  if (pool.length === 0) {
    pool = bank.slice();
  }

  if (mode === 'CLASSIC') {
    const classicOriginals = pool.filter((q) => q.isOriginalClassic);
    if (category === 'ALL' && difficulty === 'ALL' && classicOriginals.length >= 25) {
      return shuffleArray(classicOriginals.slice(0, 25));
    }
  }

  const shuffled = shuffleArray(pool);
  if (mode === 'ENDLESS' || mode === 'TIME_ATTACK') {
    return shuffled;
  }
  return shuffled.slice(0, Math.min(count, shuffled.length));
}

/**
 * Generates a non-spoiler clue for the Hint Token power-up.
 */
export function generateClue(question) {
  const ans = question.options[question.correctIndex];
  const digits = ans.replace(/[^0-9]/g, '');
  if (digits.length >= 4 && /^\d{4}$/.test(digits)) {
    const decade = Math.floor(Number(digits) / 10) * 10;
    return `HINT: IT OCCURRED IN THE ${decade}S.`;
  }
  if (digits.length > 0) {
    return `HINT: THE ANSWER CONTAINS ${digits.length} DIGIT${digits.length > 1 ? 'S' : ''} AND STARTS WITH "${ans[0]}".`;
  }
  return `HINT: CATEGORY IS ${question.category.toUpperCase()} (${ans.length} CHARACTERS, STARTS WITH "${ans[0]}").`;
}
