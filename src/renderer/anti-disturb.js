'use strict';

/**
 * Idle Anti-Disturbance Controller (Direct-Click Friendly, Zero Hover Ghost-Fade).
 *
 * Modes:
 *   - 'dodge' (default):
 *       Never turns transparent and never blocks direct clicks/drags (no Alt key needed!).
 *       If the cursor lingers nearby without interacting for >= 0.85s, the idle pet
 *       politely trots away to an open spot (~210px) so it avoids blocking the user's view.
 *   - 'off':
 *       Disabled — pet stays calmly in place.
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

class AntiDisturbController {
  constructor(options = {}) {
    this.lingerThresholdSec = options.lingerThresholdSec || 0.85;
    this.lingerSec = 0;
    this.dodgeCooldown = 0;
    this.isDodging = false;
    this.dodgeTarget = null;
    this.edgePeekSide = null; // 'left' | 'right' | null
    this.prevCursor = null;
    this.opacity = 1;
    this.clickThrough = false;
    this.pinnedByAlt = false;
  }

  reset() {
    this.lingerSec = 0;
    this.dodgeCooldown = 0;
    this.isDodging = false;
    this.dodgeTarget = null;
    this.edgePeekSide = null;
    this.opacity = 1;
    this.clickThrough = false;
    this.pinnedByAlt = false;
  }

  /**
   * Pick a polite escape destination that never gets trapped in a monitor corner.
   */
  chooseEscapeSpot(petX, petY, petSize, cursorX, cursorY, workArea) {
    const cx = petX + petSize / 2;
    const cy = petY + petSize / 2;
    const dx = cx - cursorX;
    const dy = cy - cursorY;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    const escapeDist = 210;
    const margin = 16;
    const maxX = Math.max(margin, workArea.width - petSize - margin);
    const maxY = Math.max(margin, workArea.height - petSize - 10);

    const cDirect = {
      x: clamp(petX + ux * escapeDist, margin, maxX),
      y: clamp(petY + uy * escapeDist, margin, maxY),
      edgeSide: null
    };
    const cTan1 = {
      x: clamp(petX + (-uy) * escapeDist, margin, maxX),
      y: clamp(petY + ux * escapeDist, margin, maxY),
      edgeSide: null
    };
    const cTan2 = {
      x: clamp(petX + uy * escapeDist, margin, maxX),
      y: clamp(petY + (-ux) * escapeDist, margin, maxY),
      edgeSide: null
    };
    const peekRight = cx >= workArea.width / 2;
    const cEdge = {
      x: peekRight ? (workArea.width - petSize + 2) : -2,
      y: clamp(petY + (cy < cursorY ? -130 : 130), 40, maxY - 20),
      edgeSide: peekRight ? 'right' : 'left'
    };

    const candidates = [cDirect, cTan1, cTan2, cEdge];
    let best = cDirect;
    let bestScore = -Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const ccx = c.x + petSize / 2;
      const ccy = c.y + petSize / 2;
      const awayFromCursor = Math.hypot(ccx - cursorX, ccy - cursorY);
      const movedDist = Math.hypot(c.x - petX, c.y - petY);
      const edgePenalty = c.edgeSide ? 28 : 0;
      const score = awayFromCursor + Math.min(movedDist, 180) * 0.25 - edgePenalty;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    return best;
  }

  /**
   * Step controller forward by dt seconds.
   * Always keeps opacity = 1, clickThrough = false, pinnedByAlt = false so the pet is
   * immediately clickable, draggable, and crisp on hover without holding Alt.
   */
  update(params) {
    const {
      dt,
      isAllIdle,
      mode = 'dodge',
      isDragging = false,
      bubbleExpanded = false,
      petX,
      petY,
      petSize,
      cursor,
      workArea
    } = params;

    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (cursor) {
      this.prevCursor = { x: cursor.x, y: cursor.y };
    }

    // Legacy 'hybrid'/'ghost' values map cleanly to 'dodge'; only 'off' disables dodging
    const effectiveMode = mode === 'off' ? 'off' : 'dodge';

    if (!isAllIdle || effectiveMode === 'off' || isDragging || bubbleExpanded || !cursor) {
      this.lingerSec = 0;
      this.isDodging = false;
      this.dodgeTarget = null;
      this.edgePeekSide = null;
      this.opacity = 1;
      this.clickThrough = false;
      this.pinnedByAlt = false;
      return {
        x: petX,
        y: petY,
        opacity: 1,
        clickThrough: false,
        stateOverride: null,
        edgeSide: null,
        facing: 1,
        pinnedByAlt: false
      };
    }

    const cx = petX + petSize / 2;
    const cy = petY + petSize / 2;
    const dist = Math.hypot(cursor.x - cx, cursor.y - cy);
    const alertRadius = Math.max(108, petSize * 1.35);

    let nextX = petX;
    let nextY = petY;
    let facing = 1;
    let stateOverride = null;

    // 1. Active dodge movement in progress
    if (this.isDodging && this.dodgeTarget) {
      const dx = this.dodgeTarget.x - petX;
      const dy = this.dodgeTarget.y - petY;
      const remain = Math.hypot(dx, dy);
      const speed = 340;
      if (dx < -2) facing = -1;
      if (remain <= speed * dt + 2) {
        nextX = this.dodgeTarget.x;
        nextY = this.dodgeTarget.y;
        this.isDodging = false;
        this.edgePeekSide = this.dodgeTarget.edgeSide || null;
        this.dodgeTarget = null;
        this.dodgeCooldown = 0.5;
      } else {
        nextX = petX + (dx / remain) * speed * dt;
        nextY = petY + (dy / remain) * speed * dt;
        stateOverride = 'dodge';
      }
      return {
        x: nextX,
        y: nextY,
        opacity: 1,
        clickThrough: false,
        stateOverride,
        edgeSide: this.edgePeekSide,
        facing,
        pinnedByAlt: false
      };
    }

    // 2. Polite linger dodge: wait briefly so direct clicks/drags succeed effortlessly,
    //    then politely trot away if the cursor keeps lingering nearby.
    if (dist < alertRadius) {
      this.lingerSec += dt;
      if (this.lingerSec >= this.lingerThresholdSec && this.dodgeCooldown <= 0) {
        this.lingerSec = 0;
        this.edgePeekSide = null;
        this.dodgeTarget = this.chooseEscapeSpot(petX, petY, petSize, cursor.x, cursor.y, workArea);
        this.isDodging = true;
        stateOverride = 'dodge';
      }
    } else {
      this.lingerSec = Math.max(0, this.lingerSec - dt * 2.5);
    }

    if (!stateOverride && this.edgePeekSide) {
      stateOverride = 'edge_peek';
    }

    return {
      x: nextX,
      y: nextY,
      opacity: 1,
      clickThrough: false,
      stateOverride,
      edgeSide: this.edgePeekSide,
      facing,
      pinnedByAlt: false
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { AntiDisturbController };
}
if (typeof window !== 'undefined') {
  window.AntiDisturbController = AntiDisturbController;
}
