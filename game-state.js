/**
 * GUESS//WHEEL — Central Game State Machine
 * Enforces valid transitions across all 9 required states:
 * START, MENU, QUESTION, READY, SPINNING, BRAKING, RESULT, PAUSED, GAME_COMPLETE
 */

export const GAME_STATES = {
  START: 'START',
  MENU: 'MENU',
  QUESTION: 'QUESTION',
  READY: 'READY',
  SPINNING: 'SPINNING',
  BRAKING: 'BRAKING',
  RESULT: 'RESULT',
  PAUSED: 'PAUSED',
  GAME_COMPLETE: 'GAME_COMPLETE'
};

export const VALID_TRANSITIONS = {
  START: ['MENU'],
  MENU: ['QUESTION', 'MENU'],
  QUESTION: ['READY', 'PAUSED', 'MENU', 'GAME_COMPLETE'],
  READY: ['SPINNING', 'PAUSED', 'MENU', 'GAME_COMPLETE'],
  SPINNING: ['BRAKING', 'PAUSED', 'GAME_COMPLETE'],
  BRAKING: ['RESULT', 'PAUSED', 'GAME_COMPLETE'],
  RESULT: ['QUESTION', 'GAME_COMPLETE', 'MENU'],
  PAUSED: ['QUESTION', 'READY', 'SPINNING', 'BRAKING', 'MENU', 'GAME_COMPLETE'],
  GAME_COMPLETE: ['MENU', 'QUESTION']
};

export class GameStateMachine {
  constructor(initial = GAME_STATES.START) {
    this.state = initial;
    this.resumeState = null;
    this.listeners = [];
  }

  getState() {
    return this.state;
  }

  is(target) {
    return this.state === target;
  }

  canTransition(to) {
    const allowed = VALID_TRANSITIONS[this.state] || [];
    return allowed.includes(to);
  }

  transition(to) {
    if (!this.canTransition(to)) {
      return false;
    }
    const prev = this.state;
    if (to === GAME_STATES.PAUSED && prev !== GAME_STATES.PAUSED) {
      this.resumeState = prev;
    }
    this.state = to;
    for (const fn of this.listeners) {
      fn(to, prev);
    }
    return true;
  }

  pause() {
    if (
      this.state === GAME_STATES.QUESTION ||
      this.state === GAME_STATES.READY ||
      this.state === GAME_STATES.SPINNING ||
      this.state === GAME_STATES.BRAKING
    ) {
      return this.transition(GAME_STATES.PAUSED);
    }
    return false;
  }

  resume() {
    if (this.state !== GAME_STATES.PAUSED || !this.resumeState) {
      return false;
    }
    const target = this.resumeState;
    this.resumeState = null;
    return this.transition(target);
  }

  subscribe(fn) {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }
}
