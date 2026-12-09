'use strict';

/**
 * Smart Idle Anti-Disturbance Controller.
 *
 * Modes:
 *   - 'hybrid' (default):
 *       Fast cursor pass -> instant ghost fade (opacity 0.2) + OS click-through.
 *       Linger near pet (> 0.40s) -> polite trot away to safe zone (~210px),
 *       sliding tangentially or peeking from the monitor border if cornered.
 *   - 'dodge':
 *       Immediately dodges away whenever cursor enters alert radius.
 *   - 'ghost':
 *       Stays in place, fades to ghost opacity + full click-through on hover.
 *   - 'off':
 *       Disabled.
 *
 * Safety escape hatch:
 *   Holding Alt (altHeld === true) immediately pins the pet at full opacity
 *   and disables click-through so the user can effortlessly click/drag/right-click.
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

class AntiDisturbController {
  constructor() {
    this.lingerSec = 0;
    this.ghostRestoreTimer = 0;
    this.dodgeCooldown = 0;
    this.isDodging = false;
    this.dodgeTarget = null;
    this.edgePeekSide = null; // 'left' | 'right' | null
    this.edgePeekTimer = 0;
    this.prevCursor = null;
    this.smoothedSpeed = 0;
    this.opacity = 1;
    this.clickThrough = false;
    this.pinnedByAlt = false;
  }

  reset() {
    this.lingerSec = 0;
    this.ghostRestoreTimer = 0;
    this.dodgeCooldown = 0;
    this.isDodging = false;
    this.dodgeTarget = null;
    this.edgePeekSide = null;
    this.edgePeekTimer = 0;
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

    // Candidate 1: direct repulsion
    const cDirect = {
      x: clamp(petX + ux * escapeDist, margin, maxX),
      y: clamp(petY + uy * escapeDist, margin, maxY),
      edgeSide: null
    };
    // Candidate 2: tangential clockwise
    const cTan1 = {
      x: clamp(petX + (-uy) * escapeDist, margin, maxX),
      y: clamp(petY + ux * escapeDist, margin, maxY),
      edgeSide: null
    };
    // Candidate 3: tangential counter-clockwise
    const cTan2 = {
      x: clamp(petX + uy * escapeDist, margin, maxX),
      y: clamp(petY + (-ux) * escapeDist, margin, maxY),
      edgeSide: null
    };
    // Candidate 4: polite edge peek on nearest vertical border (right or left)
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
      // Slightly prefer non-edge spots when equally far, but pick edge_peek when cornered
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
   * Returns { x, y, opacity, clickThrough, stateOverride, edgeSide, facing, pinnedByAlt }
   */
  update(params) {
    const {
      dt,
      isAllIdle,
      mode = 'hybrid',
      altHeld = false,
      isDragging = false,
      bubbleExpanded = false,
      petX,
      petY,
      petSize,
      cursor,
      workArea
    } = params;

    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);

    // Track cursor velocity
    if (cursor && this.prevCursor && dt > 0.001) {
      const rawSpeed = Math.hypot(cursor.x - this.prevCursor.x, cursor.y - this.prevCursor.y) / dt;
      this.smoothedSpeed = this.smoothedSpeed * 0.65 + rawSpeed * 0.35;
    }
    if (cursor) {
      this.prevCursor = { x: cursor.x, y: cursor.y };
    }

    // Pin or deactivate when busy, dragging, bubble expanded, Alt held, or mode off
    if (!isAllIdle || mode === 'off' || altHeld || isDragging || bubbleExpanded || !cursor) {
      const wasPinned = altHeld && isAllIdle && mode !== 'off';
      this.lingerSec = 0;
      this.ghostRestoreTimer = 0;
      this.isDodging = false;
      this.dodgeTarget = null;
      this.edgePeekSide = null;
      this.clickThrough = false;
      this.pinnedByAlt = wasPinned;
      this.opacity = Math.min(1, this.opacity + dt * 6);
      return {
        x: petX,
        y: petY,
        opacity: this.opacity,
        clickThrough: false,
        stateOverride: null,
        edgeSide: null,
        facing: 1,
        pinnedByAlt: this.pinnedByAlt
      };
    }

    this.pinnedByAlt = false;
    const cx = petX + petSize / 2;
    const cy = petY + petSize / 2;
    const dist = Math.hypot(cursor.x - cx, cursor.y - cy);
    const ghostRadius = Math.max(82, petSize * 1.18);
    const alertRadius = Math.max(108, petSize * 1.48);

    let nextX = petX;
    let nextY = petY;
    let facing = 1;
    let stateOverride = null;

    // 1. Pure GHOST mode
    if (mode === 'ghost') {
      if (dist < ghostRadius) {
        this.clickThrough = true;
        this.ghostRestoreTimer = 0.85;
      } else if (this.ghostRestoreTimer > 0) {
        this.ghostRestoreTimer = Math.max(0, this.ghostRestoreTimer - dt);
        if (this.ghostRestoreTimer === 0) this.clickThrough = false;
      }
      const targetAlpha = this.clickThrough ? 0.2 : 1.0;
      this.opacity += (targetAlpha - this.opacity) * Math.min(1, dt * 12);
      return {
        x: nextX,
        y: nextY,
        opacity: this.opacity,
        clickThrough: this.clickThrough,
        stateOverride: null,
        edgeSide: null,
        facing: 1,
        pinnedByAlt: false
      };
    }

    // 2. Active dodge movement in progress (DODGE or HYBRID)
    if (this.isDodging && this.dodgeTarget) {
      const dx = this.dodgeTarget.x - petX;
      const dy = this.dodgeTarget.y - petY;
      const remain = Math.hypot(dx, dy);
      const speed = 340; // brisk Tamagotchi trot
      if (dx < -2) facing = -1;
      if (remain <= speed * dt + 2) {
        nextX = this.dodgeTarget.x;
        nextY = this.dodgeTarget.y;
        this.isDodging = false;
        this.edgePeekSide = this.dodgeTarget.edgeSide || null;
        this.edgePeekTimer = this.edgePeekSide ? 4.5 : 0;
        this.dodgeTarget = null;
        this.dodgeCooldown = 0.35;
      } else {
        nextX = petX + (dx / remain) * speed * dt;
        nextY = petY + (dy / remain) * speed * dt;
        stateOverride = 'dodge';
      }
      this.clickThrough = false;
      this.opacity += (1.0 - this.opacity) * Math.min(1, dt * 12);
      return {
        x: nextX,
        y: nextY,
        opacity: this.opacity,
        clickThrough: false,
        stateOverride,
        edgeSide: this.edgePeekSide,
        facing,
        pinnedByAlt: false
      };
    }

    // 3. Keep edge_peek calm until user drags away or cursor lingers to dodge
    if (this.edgePeekSide) {
      if (dist < ghostRadius) {
        // Cursor close to peek spot -> ghost fade so it never blocks scrollbar!
        this.clickThrough = true;
        this.ghostRestoreTimer = 0.8;
      }
      stateOverride = 'edge_peek';
    }

    // 4. Evaluate cursor proximity trigger
    if (mode === 'dodge') {
      if (dist < alertRadius && this.dodgeCooldown <= 0) {
        this.edgePeekSide = null;
        this.dodgeTarget = this.chooseEscapeSpot(petX, petY, petSize, cursor.x, cursor.y, workArea);
        this.isDodging = true;
        stateOverride = 'dodge';
      }
      this.clickThrough = false;
      this.opacity += (1.0 - this.opacity) * Math.min(1, dt * 10);
    } else {
      // HYBRID mode
      if (dist < alertRadius) {
        this.lingerSec += dt;

        if (this.lingerSec >= 0.4 && this.dodgeCooldown <= 0) {
          // Lingered near pet -> politely walk away
          this.lingerSec = 0;
          this.clickThrough = false;
          this.ghostRestoreTimer = 0;
          this.edgePeekSide = null;
          this.dodgeTarget = this.chooseEscapeSpot(petX, petY, petSize, cursor.x, cursor.y, workArea);
          this.isDodging = true;
          stateOverride = 'dodge';
        } else if (dist < ghostRadius) {
          // Fast pass or initial contact -> instant ghost pass-through
          this.clickThrough = true;
          this.ghostRestoreTimer = 0.85;
        }
      } else {
        this.lingerSec = Math.max(0, this.lingerSec - dt * 2.5);
        if (this.ghostRestoreTimer > 0) {
          this.ghostRestoreTimer = Math.max(0, this.ghostRestoreTimer - dt);
          if (this.ghostRestoreTimer === 0) {
            this.clickThrough = false;
          }
        }
      }

      const targetAlpha = this.clickThrough ? 0.2 : 1.0;
      this.opacity += (targetAlpha - this.opacity) * Math.min(1, dt * 12);
    }

    return {
      x: nextX,
      y: nextY,
      opacity: this.opacity,
      clickThrough: this.clickThrough,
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
