/**
 * GUESS//WHEEL — Visual Effects (Particles & Screen Shake)
 * Respects reducedMotion preference and avoids rapid photosensitivity hazards.
 */

export class VisualEffects {
  constructor(fxCanvas, shakeTarget) {
    this.canvas = fxCanvas;
    this.ctx = fxCanvas ? fxCanvas.getContext('2d') : null;
    this.shakeTarget = shakeTarget;
    this.particles = [];
    this.reducedMotion = false;
    this.rafId = null;
    this.resize();
  }

  setReducedMotion(val) {
    this.reducedMotion = Boolean(val);
    if (this.reducedMotion) {
      this.particles = [];
      if (this.ctx && this.canvas) {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      }
    }
  }

  resize() {
    if (!this.canvas) return;
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  burst(x, y, count = 65, style = 'burst') {
    if (this.reducedMotion || !this.ctx) return;
    const palettes = {
      burst: ['#FFE600', '#00F0FF', '#FF2BD6', '#00FF66'],
      fountain: ['#FFE600', '#FF7A00', '#FFFFFF'],
      cyber: ['#00F0FF', '#245BFF', '#8A35FF', '#00FFA3']
    };
    const colors = palettes[style] || palettes.burst;

    for (let i = 0; i < count; i++) {
      const vyBase = style === 'fountain' ? -14 - Math.random() * 8 : (Math.random() - 0.5) * 18 - 4;
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 16,
        vy: vyBase,
        size: Math.random() * 7 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 1.0
      });
    }
    this._ensureLoop();
  }

  shake() {
    if (this.reducedMotion || !this.shakeTarget) return;
    this.shakeTarget.classList.remove('screen-shake');
    void this.shakeTarget.offsetWidth;
    this.shakeTarget.classList.add('screen-shake');
  }

  _ensureLoop() {
    if (this.rafId !== null) return;
    const step = () => {
      this.rafId = null;
      if (!this.ctx || !this.canvas) return;
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.45;
        p.life -= 0.022;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        this.ctx.fillStyle = p.color;
        this.ctx.globalAlpha = Math.max(0, p.life);
        this.ctx.fillRect(p.x, p.y, p.size, p.size);
      }
      this.ctx.globalAlpha = 1.0;
      if (this.particles.length > 0) {
        this.rafId = requestAnimationFrame(step);
      }
    };
    this.rafId = requestAnimationFrame(step);
  }
}
