'use strict';

(function () {
/**
 * Unified 48x48 Pixel Sprite & Particle Engine for Ag Pixel Pet v1.1.
 * Delegates pixel composition to characters.js (7 HD 48x48 characters) and
 * provides crisp integer-block canvas rendering + retro square-pixel particles.
 */

const charsMod = (typeof module !== 'undefined' && module.exports)
  ? require('./characters')
  : (typeof window !== 'undefined' ? window.AgCharacters : null);

const GRID = charsMod ? charsMod.GRID : 48;

function buildSpriteBuffer(options) {
  const api = charsMod || (typeof window !== 'undefined' ? window.AgCharacters : null);
  return api.buildCharacterSprite(options || {});
}

/**
 * Draw a 48x48 pixel buffer onto a 2D canvas context with sharp nearest-neighbor pixel blocks.
 */
function renderSpriteToContext(ctx, buf, x, y, pixelSize, palette, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha !== undefined ? alpha : 1;
  const map = palette.sprite;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const ps = Math.max(1, pixelSize);

  for (let py = 0; py < GRID; py++) {
    const rowOff = py * GRID;
    for (let px = 0; px < GRID; px++) {
      const idx = buf[rowOff + px];
      if (idx === 0) continue;
      ctx.fillStyle = map[idx] || map[1];
      ctx.fillRect(
        Math.round(rx + px * ps),
        Math.round(ry + py * ps),
        Math.ceil(ps),
        Math.ceil(ps)
      );
    }
  }
  ctx.restore();
}

/**
 * Lightweight retro square-pixel particle emitter (split poof, merge trail, celebration confetti, poke hearts).
 */
class PixelParticleSystem {
  constructor() {
    this.particles = [];
  }

  emitSplit(x, y, count = 12, palette = null) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
      const speed = 45 + Math.random() * 65;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 15,
        size: i % 2 === 0 ? 4 : 3,
        colorKey: i % 3 === 0 ? 4 : i % 3 === 1 ? 3 : 1,
        palette,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.2,
        gravity: 90
      });
    }
  }

  emitCelebrate(x, y, count = 16, palette = null) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = 65 + Math.random() * 90;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: i % 2 === 0 ? 4 : 3,
        colorKey: i % 3 === 0 ? 6 : i % 3 === 1 ? 4 : 3,
        palette,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
        gravity: 180
      });
    }
  }

  emitPoke(x, y, count = 10, palette = null) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const speed = 40 + Math.random() * 60;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        size: i % 2 === 0 ? 4 : 3,
        colorKey: i % 2 === 0 ? 6 : 10,
        palette,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.25,
        gravity: 65
      });
    }
  }

  emitMergeTrail(fromX, fromY, toX, toY, palette = null) {
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      this.particles.push({
        x: fromX + (toX - fromX) * t + (Math.random() - 0.5) * 8,
        y: fromY + (toY - fromY) * t + (Math.random() - 0.5) * 8,
        vx: (toX - fromX) * 1.8,
        vy: (toY - fromY) * 1.8,
        size: 3,
        colorKey: i % 2 === 0 ? 4 : 3,
        palette,
        life: 0,
        maxLife: 0.32,
        gravity: 0
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  render(ctx, fallbackPalette) {
    if (this.particles.length === 0) return;
    ctx.save();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      const pal = p.palette || fallbackPalette;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pal.sprite[p.colorKey] || pal.sprite[4] || pal.sprite[1];
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.restore();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { GRID, buildSpriteBuffer, renderSpriteToContext, PixelParticleSystem };
}
if (typeof window !== 'undefined') {
  window.AgSprites = { GRID, buildSpriteBuffer, renderSpriteToContext, PixelParticleSystem };
}
})();
