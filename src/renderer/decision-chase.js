'use strict';

/**
 * 10-second Decision Cursor-Chase Controller.
 *
 * When a task enters `needs_input` (needs user decision / approval / question answer):
 *   1. For up to 10 seconds (`CHASE_DURATION_MS`), the pet enthusiastically sprints toward
 *      the user's mouse cursor, stopping at a polite offset (~58px) beside the pointer so it
 *      never blocks clicks underneath.
 *   2. Once arrived (`dist <= ARRIVE_RADIUS`), it switches to the polite waving `?` decision pose.
 *   3. If the user moves the cursor away (`dist > RECHASE_RADIUS`) while still within the 10s
 *      window, the pet resumes chasing again!
 *   4. After 10 seconds expire (or if the user clicks/drags the pet), the pet politely settles
 *      and smoothly glides back to its normal queue/pinned slot while keeping its `?` indicator.
 */

const CHASE_DURATION_MS = 10000;
const ARRIVE_RADIUS = 78;
const RECHASE_RADIUS = 120;
const STOP_OFFSET = 58;
const CHASE_SPEED = 370;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

class DecisionChaseController {
  constructor(options = {}) {
    this.durationMs = options.durationMs || CHASE_DURATION_MS;
    this.arriveRadius = options.arriveRadius || ARRIVE_RADIUS;
    this.rechaseRadius = options.rechaseRadius || RECHASE_RADIUS;
    this.stopOffset = options.stopOffset || STOP_OFFSET;
    this.speed = options.speed || CHASE_SPEED;
    this.sessions = new Map(); // petId -> { startedAt, triggerToken, phase: 'chasing'|'arrived'|'settled', dismissed }
  }

  dismiss(petId) {
    const s = this.sessions.get(petId);
    if (s) {
      s.dismissed = true;
      s.phase = 'settled';
    }
  }

  clear(petId) {
    this.sessions.delete(petId);
  }

  prune(liveIds) {
    for (const id of this.sessions.keys()) {
      if (!liveIds.has(id)) this.sessions.delete(id);
    }
  }

  /**
   * Step chase state for a single pet.
   * Returns {
   *   active: boolean,      // true while within 10s chase/arrived window (controls position)
   *   phase: 'inactive' | 'chasing' | 'arrived' | 'settled',
   *   x, y,
   *   facing: 1 | -1,
   *   stateOverride: 'chase' | 'needs_input' | null,
   *   remainingMs: number
   * }
   */
  update(params) {
    const {
      petId,
      isNeedsInput,
      triggerToken = 0,
      nowMs = Date.now(),
      dt = 0.016,
      petX,
      petY,
      petSize,
      cursor,
      workArea,
      slotIndex = 0,
      suppressed = false
    } = params;

    if (!isNeedsInput) {
      this.sessions.delete(petId);
      return {
        active: false,
        phase: 'inactive',
        x: petX,
        y: petY,
        facing: 1,
        stateOverride: null,
        remainingMs: 0
      };
    }

    if (suppressed) {
      return {
        active: false,
        phase: 'suppressed',
        x: petX,
        y: petY,
        facing: 1,
        stateOverride: 'needs_input',
        remainingMs: 0
      };
    }

    let s = this.sessions.get(petId);
    if (!s || (triggerToken && s.triggerToken !== triggerToken)) {
      s = {
        startedAt: nowMs,
        triggerToken: triggerToken || nowMs,
        phase: 'chasing',
        dismissed: false
      };
      this.sessions.set(petId, s);
    }

    const elapsed = nowMs - s.startedAt;
    const remainingMs = Math.max(0, this.durationMs - elapsed);

    if (s.dismissed || elapsed >= this.durationMs || !cursor || !workArea) {
      s.phase = 'settled';
      return {
        active: false,
        phase: 'settled',
        x: petX,
        y: petY,
        facing: 1,
        stateOverride: null,
        remainingMs: 0
      };
    }

    const cx = petX + petSize / 2;
    const cy = petY + petSize / 2;
    const dx = cursor.x - cx;
    const dy = cursor.y - cy;
    const dist = Math.hypot(dx, dy);
    const facing = dx < -4 ? -1 : 1;

    // Polite offset beside cursor so the pet never sits directly on top of the pointer tip
    const politeGap = this.stopOffset + slotIndex * 42;
    const arriveDist = Math.max(this.arriveRadius, politeGap + 18);
    const rechaseDist = Math.max(this.rechaseRadius, arriveDist + 42);

    if (s.phase === 'chasing' && dist <= arriveDist) {
      s.phase = 'arrived';
    } else if (s.phase === 'arrived' && dist > rechaseDist) {
      s.phase = 'chasing';
    }

    if (s.phase === 'arrived') {
      return {
        active: true,
        phase: 'arrived',
        x: petX,
        y: petY,
        facing,
        stateOverride: 'needs_input',
        remainingMs
      };
    }

    // Chasing toward polite point beside cursor
    const ux = dist > 0.001 ? dx / dist : 1;
    const uy = dist > 0.001 ? dy / dist : 0;
    const goalCx = clamp(cursor.x - ux * politeGap, petSize / 2 + 6, workArea.width - petSize / 2 - 6);
    const goalCy = clamp(cursor.y - uy * politeGap, petSize / 2 + 6, workArea.height - petSize / 2 - 6);
    const goalX = clamp(goalCx - petSize / 2, 0, Math.max(0, workArea.width - petSize));
    const goalY = clamp(goalCy - petSize / 2, 0, Math.max(0, workArea.height - petSize));

    const mdx = goalX - petX;
    const mdy = goalY - petY;
    const mDist = Math.hypot(mdx, mdy);
    const step = this.speed * dt;

    let nextX = petX;
    let nextY = petY;
    if (mDist <= step + 1) {
      nextX = goalX;
      nextY = goalY;
      s.phase = 'arrived';
    } else {
      nextX = petX + (mdx / mDist) * step;
      nextY = petY + (mdy / mDist) * step;
    }

    return {
      active: true,
      phase: s.phase,
      x: nextX,
      y: nextY,
      facing,
      stateOverride: s.phase === 'arrived' ? 'needs_input' : 'chase',
      remainingMs
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DecisionChaseController,
    CHASE_DURATION_MS,
    ARRIVE_RADIUS,
    RECHASE_RADIUS,
    STOP_OFFSET
  };
}
if (typeof window !== 'undefined') {
  window.AgDecisionChase = {
    DecisionChaseController,
    CHASE_DURATION_MS,
    ARRIVE_RADIUS,
    RECHASE_RADIUS,
    STOP_OFFSET
  };
}
