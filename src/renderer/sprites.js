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

// Classic 4x4 ordered Bayer matrix for authentic retro GameBoy pixel-dither materialize / beam-out
const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5
];

function buildSpriteBuffer(options) {
  const api = charsMod || (typeof window !== 'undefined' ? window.AgCharacters : null);
  return api.buildCharacterSprite(options || {});
}

/**
 * Draw a 48x48 pixel buffer onto a 2D canvas context with sharp nearest-neighbor pixel blocks.
 * Optional transform: { scaleX, scaleY, offsetY, dissolve } anchored cleanly at bottom-center.
 */
function renderSpriteToContext(ctx, buf, x, y, pixelSize, palette, alpha, transform) {
  const tr = transform || null;
  const dissolve = tr && tr.dissolve > 0 ? tr.dissolve : 0;
  if (dissolve >= 1 || (alpha !== undefined && alpha <= 0.005)) return;

  ctx.save();
  ctx.globalAlpha = alpha !== undefined ? alpha : 1;
  const map = palette.sprite;
  const ps = Math.max(1, pixelSize);
  const sx = tr && typeof tr.scaleX === 'number' ? Math.max(0.15, tr.scaleX) : 1;
  const sy = tr && typeof tr.scaleY === 'number' ? Math.max(0.15, tr.scaleY) : 1;
  const offY = tr && typeof tr.offsetY === 'number' ? tr.offsetY : 0;

  const fullSize = GRID * ps;
  const psX = ps * sx;
  const psY = ps * sy;
  const rx = Math.round(x + fullSize / 2 - (fullSize * sx) / 2);
  const ry = Math.round(y + fullSize + offY - fullSize * sy);
  const bw = Math.max(1, Math.ceil(psX));
  const bh = Math.max(1, Math.ceil(psY));

  for (let py = 0; py < GRID; py++) {
    const rowOff = py * GRID;
    const byRow = (py & 3) * 4;
    for (let px = 0; px < GRID; px++) {
      const idx = buf[rowOff + px];
      if (idx === 0) continue;
      if (dissolve > 0 && (BAYER4[byRow + (px & 3)] + 0.5) / 16 < dissolve) continue;
      ctx.fillStyle = map[idx] || map[1];
      ctx.fillRect(
        Math.round(rx + px * psX),
        Math.round(ry + py * psY),
        bw,
        bh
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

  emitExitSparkle(x, y, palette = null) {
    for (let i = 0; i < 4; i++) {
      const angle = (Math.PI * 2 * i) / 4 + Math.random() * 0.6;
      const speed = 28 + Math.random() * 44;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 22,
        size: i % 2 === 0 ? 4 : 3,
        colorKey: i % 3 === 0 ? 6 : (i % 3 === 1 ? 4 : 15),
        palette,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.16,
        gravity: 40
      });
    }
  }

  emitLandDust(x, y, palette = null) {
    for (let i = 0; i < 8; i++) {
      const dir = i < 4 ? -1 : 1;
      const speed = 35 + Math.random() * 55;
      this.particles.push({
        x: x + dir * (6 + Math.random() * 14),
        y: y - 2,
        vx: dir * speed,
        vy: -(18 + Math.random() * 34),
        size: i % 2 === 0 ? 4 : 3,
        colorKey: i % 2 === 0 ? 4 : 3,
        palette,
        life: 0,
        maxLife: 0.30 + Math.random() * 0.15,
        gravity: 160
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
