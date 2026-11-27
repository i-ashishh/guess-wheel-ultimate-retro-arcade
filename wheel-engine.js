/**
 * GUESS//WHEEL — Wheel Physics, Geometry & Canvas Renderer
 * Frame-rate independent physics with DPR scaling, motion blur,
 * sector tick detection, and strictly fair pointer-based sector selection.
 */

export const SECTOR_COUNT = 6;
export const SECTOR_ANGLE = 360 / SECTOR_COUNT; // 60 deg
export const POINTER_ANGLE = 270; // Top of wheel in canvas degrees (0 = right, 90 = bottom, 270 = top)

export const DEFAULT_PHYSICS = {
  maxSpeed: 960,      // deg/s
  accel: 2500,        // deg/s^2
  brakeDecay: 1.45,   // exponential friction coefficient
  snapSpeed: 28,      // deg/s threshold to enter centering snap
  snapGain: 11        // easing factor for final centering
};

export function mod(a, n) {
  return ((a % n) + n) % n;
}

export function normDeg(a) {
  return mod(a + 180, 360) - 180;
}

export function degToRad(d) {
  return (d * Math.PI) / 180;
}

/**
 * Determines which sector index (0..5) is physically underneath the pointer.
 * Never inspects or manipulates answer correctness.
 */
export function sectorUnderPointer(rotationDeg, pointerAngle = POINTER_ANGLE, sectorCount = SECTOR_COUNT) {
  const sectorAngle = 360 / sectorCount;
  const localPointer = mod(pointerAngle - rotationDeg, 360);
  return Math.floor(localPointer / sectorAngle) % sectorCount;
}

/**
 * Computes the target rotation that centers the pointer on the sector
 * ALREADY underneath it. Never crosses into a neighboring sector.
 */
export function computeSnapTarget(rotationDeg, pointerAngle = POINTER_ANGLE, sectorCount = SECTOR_COUNT) {
  const sectorAngle = 360 / sectorCount;
  const sector = sectorUnderPointer(rotationDeg, pointerAngle, sectorCount);
  const localCenter = sector * sectorAngle + sectorAngle / 2;
  const target = pointerAngle - localCenter;
  return rotationDeg + normDeg(target - rotationDeg);
}

export const WHEEL_THEMES = {
  classic: {
    id: 'classic',
    name: 'ARCADE NEON',
    sectors: ['#FF003C', '#FFE600', '#00F0FF', '#FF2BD6', '#00FF66', '#FF7A00'],
    textColors: ['#FFFFFF', '#07111A', '#07111A', '#FFFFFF', '#07111A', '#07111A'],
    rimColor: '#FFFFFF',
    hubBg: '#07111A',
    hubAccent: '#FFE600',
    hubCore: '#FF2BD6'
  },
  cyber: {
    id: 'cyber',
    name: 'CYBER OCEAN',
    sectors: ['#00F0FF', '#245BFF', '#8A35FF', '#FF2BD6', '#00FFA3', '#122B40'],
    textColors: ['#07111A', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#07111A', '#00F0FF'],
    rimColor: '#00F0FF',
    hubBg: '#040B12',
    hubAccent: '#00F0FF',
    hubCore: '#FF2BD6'
  },
  sunset: {
    id: 'sunset',
    name: 'SYNTHWAVE 84',
    sectors: ['#FF2A6D', '#FF7A00', '#FFE600', '#D300C5', '#7700A6', '#05D9E8'],
    textColors: ['#FFFFFF', '#07111A', '#07111A', '#FFFFFF', '#FFFFFF', '#07111A'],
    rimColor: '#FFE600',
    hubBg: '#120428',
    hubAccent: '#FF2A6D',
    hubCore: '#05D9E8'
  },
  mono: {
    id: 'mono',
    name: 'PHOSPHOR GREEN',
    sectors: ['#00FF66', '#008F39', '#33FF88', '#005C24', '#00CC52', '#0A2E1A'],
    textColors: ['#001408', '#FFFFFF', '#001408', '#00FF66', '#001408', '#00FF66'],
    rimColor: '#00FF66',
    hubBg: '#001408',
    hubAccent: '#00FF66',
    hubCore: '#FFFFFF'
  }
};

export class WheelEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks; // { onTick, onSettle, onSpeedChange }

    this.rotation = 0;
    this.velocity = 0;
    this.spinPhase = 'still'; // 'still' | 'accel' | 'cruise' | 'brake' | 'snap'
    this.snapTarget = null;
    this.lastTickSector = -1;

    this.options = ['', '', '', '', '', ''];
    this.theme = WHEEL_THEMES.classic;
    this.motionBlur = true;
    this.reducedMotion = false;
    this.slowMoActive = false;

    this.rafId = null;
    this.lastTs = 0;
    this.logicalSize = 520;
  }

  setOptions(options) {
    this.options = options.slice(0, SECTOR_COUNT);
    while (this.options.length < SECTOR_COUNT) this.options.push('');
    this.draw();
  }

  setTheme(themeId) {
    this.theme = WHEEL_THEMES[themeId] || WHEEL_THEMES.classic;
    this.draw();
  }

  setVisualPrefs({ motionBlur, reducedMotion }) {
    if (typeof motionBlur === 'boolean') this.motionBlur = motionBlur;
    if (typeof reducedMotion === 'boolean') this.reducedMotion = reducedMotion;
    this.draw();
  }

  setSlowMotion(enabled) {
    this.slowMoActive = Boolean(enabled);
  }

  resize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const size = Math.max(220, Math.min(540, Math.floor(rect.width || 400)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.logicalSize = size;
    this.canvas.width = Math.floor(size * dpr);
    this.canvas.height = Math.floor(size * dpr);
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  reset() {
    this.stopLoop();
    this.rotation = 0;
    this.velocity = 0;
    this.spinPhase = 'still';
    this.snapTarget = null;
    this.lastTickSector = -1;
    this.slowMoActive = false;
    this.draw();
  }

  startSpin() {
    this.spinPhase = 'accel';
    this.snapTarget = null;
    this.lastTickSector = sectorUnderPointer(this.rotation);
    this.startLoop();
  }

  requestStop() {
    if (this.spinPhase === 'accel' || this.spinPhase === 'cruise') {
      this.spinPhase = 'brake';
    }
  }

  startLoop() {
    this.stopLoop();
    this.lastTs = 0;
    this.rafId = requestAnimationFrame((ts) => this._tick(ts));
  }

  stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _tick(ts) {
    this.rafId = null;
    if (!this.lastTs) this.lastTs = ts;
    let dt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    if (dt > 0.05) dt = 0.05; // Clamp for tab-switch safety

    const speedScale = this.slowMoActive ? 0.52 : 1.0;
    const maxSpeed = DEFAULT_PHYSICS.maxSpeed * speedScale;
    const accel = DEFAULT_PHYSICS.accel * speedScale;
    const brakeDecay = this.slowMoActive ? DEFAULT_PHYSICS.brakeDecay * 1.25 : DEFAULT_PHYSICS.brakeDecay;

    if (this.spinPhase === 'accel') {
      this.velocity += accel * dt;
      if (this.velocity >= maxSpeed) {
        this.velocity = maxSpeed;
        this.spinPhase = 'cruise';
      }
    } else if (this.spinPhase === 'cruise') {
      // Gently converge if slow-mo toggled mid-spin
      this.velocity += (maxSpeed - this.velocity) * Math.min(1, dt * 6);
    } else if (this.spinPhase === 'brake') {
      this.velocity *= Math.exp(-brakeDecay * dt);
      if (this.velocity <= DEFAULT_PHYSICS.snapSpeed) {
        this.velocity = DEFAULT_PHYSICS.snapSpeed;
        this.spinPhase = 'snap';
        this.snapTarget = computeSnapTarget(this.rotation);
      }
    } else if (this.spinPhase === 'snap') {
      const diff = this.snapTarget - this.rotation;
      this.rotation += diff * Math.min(1, dt * DEFAULT_PHYSICS.snapGain);
      this.velocity = DEFAULT_PHYSICS.snapSpeed;
      if (Math.abs(diff) < 0.22) {
        this.rotation = mod(this.snapTarget, 360);
        this.velocity = 0;
        this.spinPhase = 'still';
        this.draw();
        const finalSector = sectorUnderPointer(this.rotation);
        if (this.callbacks.onSpeedChange) this.callbacks.onSpeedChange(0, 'still');
        if (this.callbacks.onSettle) this.callbacks.onSettle(finalSector);
        return;
      }
    }

    if (this.spinPhase === 'accel' || this.spinPhase === 'cruise' || this.spinPhase === 'brake') {
      this.rotation += this.velocity * dt;
    }
    this.rotation = mod(this.rotation, 360);

    const currentSector = sectorUnderPointer(this.rotation);
    if (currentSector !== this.lastTickSector) {
      this.lastTickSector = currentSector;
      if (this.velocity > 18 && this.callbacks.onTick) {
        this.callbacks.onTick(currentSector, this.velocity);
      }
    }

    if (this.callbacks.onSpeedChange) {
      this.callbacks.onSpeedChange(this.velocity, this.spinPhase);
    }

    this.draw();

    if (this.spinPhase !== 'still') {
      this.rafId = requestAnimationFrame((nextTs) => this._tick(nextTs));
    }
  }

  draw() {
    const ctx = this.ctx;
    const S = this.logicalSize;
    const cx = S / 2;
    const cy = S / 2;
    const R = S / 2 - 12;

    ctx.clearRect(0, 0, S, S);

    const useBlur = this.motionBlur && !this.reducedMotion && Math.abs(this.velocity) > 220;
    const blurPx = useBlur ? Math.min(3.5, (Math.abs(this.velocity) - 220) / 220) : 0;
    try {
      ctx.filter = blurPx > 0.25 ? `blur(${blurPx.toFixed(1)}px)` : 'none';
    } catch (_) {
      // Ignore if canvas filter unsupported
    }

    // 6 Sectors
    for (let i = 0; i < SECTOR_COUNT; i++) {
      const a0 = degToRad(this.rotation + i * SECTOR_ANGLE);
      const a1 = degToRad(this.rotation + (i + 1) * SECTOR_ANGLE);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, a0, a1);
      ctx.closePath();
      ctx.fillStyle = this.theme.sectors[i];
      ctx.fill();
      ctx.strokeStyle = '#07111A';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Sector labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < SECTOR_COUNT; i++) {
      const mid = this.rotation + i * SECTOR_ANGLE + SECTOR_ANGLE / 2;
      const norm = mod(mid, 360);
      const flip = norm > 90 && norm < 270;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(degToRad(mid));
      if (flip) ctx.rotate(Math.PI);

      const label = String(this.options[i] || '');
      const maxW = R * 0.62;
      let fontSize = Math.max(8, Math.round(S * 0.025));
      ctx.font = `${fontSize}px "Press Start 2P", monospace`;
      while (ctx.measureText(label).width > maxW && fontSize > 6) {
        fontSize--;
        ctx.font = `${fontSize}px "Press Start 2P", monospace`;
      }

      ctx.fillStyle = this.theme.textColors[i];
      const textOffset = flip ? -R * 0.58 : R * 0.58;
      ctx.fillText(label, textOffset, 0);
      ctx.restore();
    }

    try {
      ctx.filter = 'none';
    } catch (_) {}

    // Outer rim & 12 tick pegs
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = this.theme.rimColor;
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, R - 7, 0, Math.PI * 2);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.stroke();

    for (let t = 0; t < 360; t += 30) {
      const angleRad = degToRad(this.rotation + t);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angleRad) * (R - 12), cy + Math.sin(angleRad) * (R - 12));
      ctx.lineTo(cx + Math.cos(angleRad) * (R - 2), cy + Math.sin(angleRad) * (R - 2));
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Center hub
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = this.theme.hubBg;
    ctx.fill();
    ctx.strokeStyle = this.theme.hubAccent;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.07, 0, Math.PI * 2);
    ctx.fillStyle = this.theme.hubCore;
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
