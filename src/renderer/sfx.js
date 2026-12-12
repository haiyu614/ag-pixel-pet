'use strict';

/**
 * Zero-asset 8-bit GameBoy pulse/square wave SFX generator via WebAudio API.
 */
class RetroSfx {
  constructor() {
    this.ctx = null;
    this.enabled = false;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  ensureContext() {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, startOffset, duration, type = 'square', volume = 0.045) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  split() {
    this.playTone(523.25, 0.00, 0.055);
    this.playTone(659.25, 0.05, 0.055);
    this.playTone(783.99, 0.10, 0.075);
  }

  merge() {
    this.playTone(783.99, 0.00, 0.05);
    this.playTone(587.33, 0.045, 0.05);
    this.playTone(523.25, 0.09, 0.08);
  }

  step() {
    this.playTone(659.25, 0.00, 0.04, 'square', 0.032);
    this.playTone(880.00, 0.04, 0.05, 'square', 0.032);
  }

  complete() {
    this.playTone(523.25, 0.00, 0.06);
    this.playTone(659.25, 0.06, 0.06);
    this.playTone(783.99, 0.12, 0.06);
    this.playTone(1046.5, 0.18, 0.14);
  }

  alert() {
    this.playTone(440.0, 0.00, 0.09, 'square', 0.05);
    this.playTone(349.23, 0.11, 0.11, 'square', 0.05);
  }

  error() {
    // Low descending retro "wah-wah" error tone
    this.playTone(329.63, 0.00, 0.10, 'sawtooth', 0.05);
    this.playTone(220.00, 0.11, 0.18, 'sawtooth', 0.05);
  }

  needsInput() {
    // Friendly upward 8-bit "ding-dong" beckoning chime
    this.playTone(587.33, 0.00, 0.075, 'square', 0.045);
    this.playTone(880.00, 0.085, 0.12, 'square', 0.045);
  }

  poke() {
    // Cute retro 8-bit happy squeak / hop chirp on poke!
    this.playTone(659.25, 0.00, 0.045, 'square', 0.036);
    this.playTone(987.77, 0.045, 0.075, 'square', 0.036);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { RetroSfx };
}
if (typeof window !== 'undefined') {
  window.RetroSfx = RetroSfx;
}
