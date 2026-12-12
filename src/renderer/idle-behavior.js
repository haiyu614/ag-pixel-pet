'use strict';

/**
 * Idle low-footprint behavior controller:
 *   1. After 10s without events (tasks / typing / user interaction), randomly enters
 *      either 'nap' (curled sleep) or 'peekaboo' (hiding along taskbar / screen edge)
 *      to minimize screen occupancy.
 *   2. Whenever the idle pet rests near the left or right screen edge (<= 28px),
 *      automatically snaps flush to the border in an expressive 'edge_peek' posture.
 *   3. Provides tightened visible hit-boxes for compact states so empty canvas space
 *      remains 100% OS click-through.
 */

const IDLE_REST_MS = 10000;
const EDGE_PEEK_MARGIN = 28;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

class IdleBehaviorController {
  constructor(options = {}) {
    this.idleTimeoutMs = options.idleTimeoutMs || IDLE_REST_MS;
    this.edgeMargin = options.edgeMargin || EDGE_PEEK_MARGIN;
    this.rng = typeof options.rng === 'function' ? options.rng : Math.random;

    this.lastActivityMs = Date.now();
    this.restMode = 'active';     // 'active' | 'nap' | 'peekaboo'
    this.peekVariant = 'bottom';  // 'bottom' | 'edge_left' | 'edge_right'
    this.forcedEdgeSide = null;   // 'left' | 'right' | null
  }

  markActivity(nowMs = Date.now()) {
    this.lastActivityMs = nowMs;
    this.restMode = 'active';
    this.forcedEdgeSide = null;
  }

  /**
   * Detect whether pet is close enough to the left or right monitor edge to enter edge_peek.
   * Scales margin proportionally with petSize to compensate for transparent padding inside 48x48 sprites.
   */
  detectEdgeSide(petX, petSize, workArea) {
    if (!workArea || workArea.width <= 0) return null;
    const margin = Math.max(this.edgeMargin, Math.round((petSize || 96) * 0.45));
    if (petX <= margin) return 'left';
    if (petX + petSize >= workArea.width - margin) return 'right';
    return null;
  }

  /**
   * Force a specific resting / edge posture immediately (for simulator preview or tests).
   */
  forcePreview(mode, petX, petSize, workArea, nowMs = Date.now()) {
    this.lastActivityMs = nowMs - this.idleTimeoutMs - 1000;
    if (mode === 'nap') {
      this.restMode = 'nap';
      this.forcedEdgeSide = null;
    } else if (mode === 'peekaboo') {
      this.restMode = 'peekaboo';
      this.peekVariant = 'bottom';
      this.forcedEdgeSide = null;
    } else if (mode === 'edge_peek') {
      const side = (petX + petSize / 2) < (workArea.width / 2) ? 'left' : 'right';
      this.restMode = 'peekaboo';
      this.peekVariant = side === 'left' ? 'edge_left' : 'edge_right';
      this.forcedEdgeSide = side;
    } else {
      this.markActivity(nowMs);
    }
  }

  /**
   * Evaluate idle rest & edge-peek state for the companion pet.
   * Returns {
   *   restMode,
   *   stateOverride,   // 'nap' | 'peekaboo' | 'edge_peek' | null
   *   edgeSide,        // 'left' | 'right' | null
   *   sleepyEdge,      // true when napping on the screen edge
   *   targetX,         // optional smooth destination X (null = keep current)
   *   targetY          // optional smooth destination Y (null = keep current)
   * }
   */
  update(params) {
    const {
      nowMs = Date.now(),
      isAllIdle = true,
      typingActive = false,
      isDragging = false,
      isDodging = false,
      petX,
      petY,
      petSize,
      workArea
    } = params;

    // Any real activity wakes the pet immediately
    if (!isAllIdle || typingActive || isDragging) {
      this.markActivity(nowMs);
      return {
        restMode: 'active',
        stateOverride: null,
        edgeSide: null,
        sleepyEdge: false,
        targetX: null,
        targetY: null
      };
    }

    // While actively dodging away from cursor, pause idle tuck transitions
    if (isDodging) {
      this.forcedEdgeSide = null;
      return {
        restMode: this.restMode,
        stateOverride: null,
        edgeSide: null,
        sleepyEdge: false,
        targetX: null,
        targetY: null
      };
    }

    const idleElapsed = nowMs - this.lastActivityMs;
    const nearEdge = this.forcedEdgeSide || this.detectEdgeSide(petX, petSize, workArea);

    // 1. After 10s of quiet, randomly choose 'nap' (45%), bottom 'peekaboo' (25%), or side 'edge_peek' (30%)
    if (idleElapsed >= this.idleTimeoutMs && this.restMode === 'active') {
      const r = this.rng();
      if (r < 0.45) {
        this.restMode = 'nap';
      } else {
        this.restMode = 'peekaboo';
        if (nearEdge) {
          this.peekVariant = nearEdge === 'left' ? 'edge_left' : 'edge_right';
        } else {
          // ~45% bottom taskbar peek-a-boo, ~55% scoot to nearest side border and peek
          const r2 = this.rng();
          if (r2 < 0.45) {
            this.peekVariant = 'bottom';
          } else {
            const closerLeft = (petX + petSize / 2) < (workArea.width / 2);
            this.peekVariant = closerLeft ? 'edge_left' : 'edge_right';
          }
        }
      }
    }

    // 2. If pet is near left/right edge (whether dragged there, dodged there, or peekaboo-edge),
    //    always adopt the low-footprint edge_peek posture flush to the monitor border!
    const edgeSide = nearEdge ||
      (this.restMode === 'peekaboo' && this.peekVariant === 'edge_left' ? 'left' :
       this.restMode === 'peekaboo' && this.peekVariant === 'edge_right' ? 'right' : null);

    if (edgeSide) {
      const snapX = edgeSide === 'left' ? 0 : Math.max(0, workArea.width - petSize);
      const clampedY = clamp(petY, 24, Math.max(24, workArea.height - petSize - 10));
      return {
        restMode: this.restMode,
        stateOverride: 'edge_peek',
        edgeSide,
        sleepyEdge: this.restMode === 'nap',
        targetX: snapX,
        targetY: clampedY
      };
    }

    // 3. Bottom-edge peekaboo: tuck down flush to bottom taskbar so only ears & eyes poke up
    if (this.restMode === 'peekaboo') {
      const bottomY = Math.max(0, workArea.height - petSize);
      return {
        restMode: 'peekaboo',
        stateOverride: 'peekaboo',
        edgeSide: null,
        sleepyEdge: false,
        targetX: null,
        targetY: bottomY
      };
    }

    // 4. Compact nap: gently settle close to taskbar baseline
    if (this.restMode === 'nap') {
      const napY = Math.max(0, workArea.height - petSize - 2);
      return {
        restMode: 'nap',
        stateOverride: 'nap',
        edgeSide: null,
        sleepyEdge: false,
        targetX: null,
        targetY: Math.max(petY, napY)
      };
    }

    return {
      restMode: 'active',
      stateOverride: null,
      edgeSide: null,
      sleepyEdge: false,
      targetX: null,
      targetY: null
    };
  }
}

/**
 * Compute tightened interactive hit-box matching only the visible portion of the pet
 * so hidden halves during edge_peek / peekaboo / nap stay 100% OS click-through.
 */
function getVisibleHitRect(ent, state, edgeSide) {
  if (state === 'edge_peek' && edgeSide === 'right') {
    const visW = Math.round(ent.size * 0.52);
    return {
      x: Math.round(ent.x + ent.size - visW - 4),
      y: Math.round(ent.y + ent.size * 0.12),
      w: visW + 6,
      h: Math.round(ent.size * 0.78)
    };
  }
  if (state === 'edge_peek' && edgeSide === 'left') {
    const visW = Math.round(ent.size * 0.52);
    return {
      x: Math.round(ent.x - 2),
      y: Math.round(ent.y + ent.size * 0.12),
      w: visW + 6,
      h: Math.round(ent.size * 0.78)
    };
  }
  if (state === 'peekaboo') {
    const visH = Math.round(ent.size * 0.48);
    return {
      x: Math.round(ent.x + ent.size * 0.12),
      y: Math.round(ent.y + ent.size - visH - 2),
      w: Math.round(ent.size * 0.76),
      h: visH + 4
    };
  }
  if (state === 'nap') {
    const visH = Math.round(ent.size * 0.62);
    return {
      x: Math.round(ent.x + 2),
      y: Math.round(ent.y + ent.size - visH - 4),
      w: Math.round(ent.size - 4),
      h: visH + 6
    };
  }
  return {
    x: Math.round(ent.x - 4),
    y: Math.round(ent.y - 18),
    w: Math.round(ent.size + 8),
    h: Math.round(ent.size + 22)
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { IdleBehaviorController, getVisibleHitRect, IDLE_REST_MS, EDGE_PEEK_MARGIN };
}
if (typeof window !== 'undefined') {
  window.AgIdleBehavior = { IdleBehaviorController, getVisibleHitRect, IDLE_REST_MS, EDGE_PEEK_MARGIN };
}
