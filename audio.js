/**
 * GUESS//WHEEL — Procedural Web Audio Engine
 * Respects browser autoplay restrictions, provides separate SFX, Music, and Master Volume,
 * and supports unlockable sound packs without external audio files.
 */

export const SOUND_PACKS = {
  classic8bit: { id: 'classic8bit', name: '8-BIT ARCADE', wave: 'square', tickFreq: 840 },
  synthPulse: { id: 'synthPulse', name: 'SYNTH PULSE', wave: 'sawtooth', tickFreq: 680 },
  chiptuneFm: { id: 'chiptuneFm', name: 'CHIPTUNE SOFT', wave: 'triangle', tickFreq: 980 }
};

const MELODY = [
  440.0, 523.25, 659.25, 783.99,
  880.0, 783.99, 659.25, 523.25,
  440.0, 523.25, 659.25, 880.0,
  987.77, 880.0, 659.25, 523.25
];
const BASS = [110.0, 110.0, 87.31, 98.0];

export class ArcadeAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxEnabled = true;
    this.musicEnabled = false;
    this.masterVolume = 0.85;
    this.pack = SOUND_PACKS.classic8bit;
    this.musicTimer = null;
    this.musicStep = 0;
    this.unlocked = false;
  }

  unlock() {
    this.unlocked = true;
    if (!this.ctx) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.masterVolume;
        this.masterGain.connect(this.ctx.destination);
      } catch (_) {
        this.ctx = null;
        return false;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicEnabled && !this.musicTimer) {
      this.startMusic();
    }
    return true;
  }

  configure({ sfxEnabled, musicEnabled, masterVolume, soundPack }) {
    if (typeof sfxEnabled === 'boolean') this.sfxEnabled = sfxEnabled;
    if (typeof musicEnabled === 'boolean') this.musicEnabled = musicEnabled;
    if (typeof masterVolume === 'number') {
      this.masterVolume = Math.max(0, Math.min(1, masterVolume));
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
      }
    }
    if (soundPack && SOUND_PACKS[soundPack]) {
      this.pack = SOUND_PACKS[soundPack];
    }

    if (this.unlocked) {
      if (this.musicEnabled) this.startMusic();
      else this.stopMusic();
    }
  }

  _tone(freq, dur, type, vol, when = 0, slideTo = null, bypassSfxCheck = false) {
    if (!this.ctx || !this.masterGain) return;
    if (!bypassSfxCheck && !this.sfxEnabled) return;
    try {
      const t = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || this.pack.wave;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (_) {}
  }

  _noise(dur, vol) {
    if (!this.ctx || !this.masterGain || !this.sfxEnabled) return;
    try {
      const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start();
    } catch (_) {}
  }

  play(event) {
    if (!this.unlocked || !this.ctx || !this.sfxEnabled) return;
    switch (event) {
      case 'coin':
        this._tone(987.77, 0.08, 'square', 0.14, 0);
        this._tone(1318.51, 0.25, 'square', 0.14, 0.08);
        break;
      case 'click':
        this._noise(0.04, 0.14);
        this._tone(680, 0.05, this.pack.wave, 0.08);
        break;
      case 'tick':
        this._tone(this.pack.tickFreq, 0.035, this.pack.wave, 0.045);
        break;
      case 'spin':
        this._tone(180, 0.32, 'sawtooth', 0.12, 0, 880);
        this._tone(340, 0.28, this.pack.wave, 0.08, 0.04, 1320);
        break;
      case 'brake':
        this._noise(0.18, 0.22);
        this._tone(480, 0.38, 'sawtooth', 0.10, 0, 120);
        break;
      case 'win':
        this._tone(523.25, 0.09, this.pack.wave, 0.13, 0);
        this._tone(659.25, 0.09, this.pack.wave, 0.13, 0.09);
        this._tone(783.99, 0.09, this.pack.wave, 0.13, 0.18);
        this._tone(1046.5, 0.24, this.pack.wave, 0.16, 0.27);
        break;
      case 'lose':
        this._tone(240, 0.16, 'sawtooth', 0.12, 0, 180);
        this._tone(160, 0.32, 'sawtooth', 0.13, 0.16, 95);
        break;
      case 'powerup':
        this._tone(440, 0.08, 'triangle', 0.14, 0, 880);
        this._tone(880, 0.14, 'square', 0.12, 0.08, 1320);
        break;
      case 'achievement':
        this._tone(587.33, 0.08, 'square', 0.14, 0);
        this._tone(739.99, 0.08, 'square', 0.14, 0.08);
        this._tone(880.0, 0.08, 'square', 0.14, 0.16);
        this._tone(1174.66, 0.28, 'square', 0.16, 0.24);
        break;
    }
  }

  startMusic() {
    if (!this.unlocked || !this.ctx || !this.musicEnabled || this.musicTimer) return;
    this.musicTimer = setInterval(() => {
      if (!this.ctx || !this.musicEnabled) return;
      const i = this.musicStep % 16;
      this._tone(MELODY[i], 0.10, this.pack.wave, 0.035, 0, null, true);
      if (i % 4 === 0) {
        this._tone(BASS[(this.musicStep >> 2) % 4], 0.20, 'triangle', 0.06, 0, null, true);
      }
      this.musicStep++;
    }, 135);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  destroy() {
    this.stopMusic();
    if (this.ctx && typeof this.ctx.close === 'function') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
