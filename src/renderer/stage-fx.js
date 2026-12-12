'use strict';

(function () {
  /**
   * Retro pixel stage-transition choreographer for Ag Pixel Pet.
   *
   * Handles expressive, readable Entrance & Exit animations:
   * - Task completion (`celebrate_exit`): joyful crouch -> upward leap -> arcade stretch + 4x4 Bayer pixel dissolve
   * - Task cancellation (`canceled_exit`): calm goodbye wave + gentle sink & dither fade
   * - Subagent finish (`subagent_merge`): arc-hop back into parent pet with pixel dissolve
   * - Character swap (`swap_out`): brisk hop-out when switching pet species
   * - Default home return / new pet entrance (`drop_in` / `pop_in` / `settle`):
   *   sequenced delay so retiring pet clears the stage first, then new pet materializes,
   *   drops in, and lands with a juicy squash-and-stretch bounce + pixel dust!
   */

  function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    const u = 1 - clamp01(t);
    return 1 - u * u * u;
  }

  function easeInQuad(t) {
    const u = clamp01(t);
    return u * u;
  }

  function createEnterAnim(kind, nowMs, options = {}) {
    const k = kind || 'drop_in';
    const defaultDur = k === 'drop_in' ? 520 : (k === 'pop_in' ? 440 : 300);
    return {
      kind: k,
      startedMs: nowMs,
      delayMs: Math.max(0, Number(options.delayMs) || 0),
      durationMs: Math.max(120, Number(options.durationMs) || defaultDur),
      _appeared: false,
      _landed: false
    };
  }

  /**
   * Sample visual transform for an entering pet.
   * Returns { visible, done, offsetY, scaleX, scaleY, alpha, dissolve, justAppeared, justLanded }.
   */
  function sampleEnterFrame(anim, nowMs) {
    if (!anim) {
      return {
        visible: true,
        done: true,
        offsetY: 0,
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
        dissolve: 0,
        justAppeared: false,
        justLanded: false
      };
    }

    const elapsed = Math.max(0, nowMs - anim.startedMs);
    if (elapsed < anim.delayMs) {
      return {
        visible: false,
        done: false,
        offsetY: -44,
        scaleX: 0.85,
        scaleY: 1.15,
        alpha: 0,
        dissolve: 1,
        justAppeared: false,
        justLanded: false
      };
    }

    const justAppeared = !anim._appeared;
    if (justAppeared) anim._appeared = true;

    const p = clamp01((elapsed - anim.delayMs) / anim.durationMs);
    if (p >= 1) {
      const justLanded = !anim._landed;
      anim._landed = true;
      return {
        visible: true,
        done: true,
        offsetY: 0,
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
        dissolve: 0,
        justAppeared,
        justLanded
      };
    }

    if (anim.kind === 'settle') {
      // Quick cheerful wake-up mini-hop in place (same character Idle -> Task)
      let offsetY = 0;
      let scaleX = 1;
      let scaleY = 1;
      if (p < 0.45) {
        const t = p / 0.45;
        offsetY = -Math.sin(t * Math.PI) * 11;
        scaleX = lerp(1.0, 0.94, Math.sin(t * Math.PI));
        scaleY = lerp(1.0, 1.08, Math.sin(t * Math.PI));
      } else {
        const t = (p - 0.45) / 0.55;
        const squash = Math.sin(t * Math.PI) * (1 - t * 0.4);
        scaleX = 1 + 0.12 * squash;
        scaleY = 1 - 0.11 * squash;
      }
      return {
        visible: true,
        done: false,
        offsetY,
        scaleX,
        scaleY,
        alpha: 1,
        dissolve: 0,
        justAppeared,
        justLanded: false
      };
    }

    if (anim.kind === 'pop_in') {
      // Energetic arcade pop-in for newly split parallel tasks & subagents
      let offsetY = 0;
      let scaleX = 1;
      let scaleY = 1;
      let dissolve = 0;
      let alpha = 1;
      let justLanded = false;

      if (p < 0.48) {
        const t = p / 0.48;
        offsetY = -Math.sin(t * Math.PI) * 24;
        const s = lerp(0.38, 1.15, easeOutCubic(t));
        scaleX = s;
        scaleY = s;
        dissolve = lerp(0.55, 0, clamp01(t / 0.65));
        alpha = lerp(0.55, 1, clamp01(t / 0.4));
      } else {
        if (!anim._landed) {
          anim._landed = true;
          justLanded = true;
        }
        const t = (p - 0.48) / 0.52;
        if (t < 0.45) {
          const u = t / 0.45;
          scaleX = lerp(1.15, 0.93, u);
          scaleY = lerp(0.86, 1.07, u);
        } else {
          const u = (t - 0.45) / 0.55;
          scaleX = lerp(0.93, 1.0, easeOutCubic(u));
          scaleY = lerp(1.07, 1.0, easeOutCubic(u));
        }
      }
      return {
        visible: true,
        done: false,
        offsetY,
        scaleX,
        scaleY,
        alpha,
        dissolve,
        justAppeared,
        justLanded
      };
    }

    // Default: 'drop_in' — pixel materialize + gravity drop + juicy squash-stretch bounce landing!
    let offsetY = 0;
    let scaleX = 1;
    let scaleY = 1;
    let dissolve = 0;
    let alpha = 1;
    let justLanded = false;

    if (p < 0.50) {
      const t = p / 0.50;
      offsetY = lerp(-46, 0, easeInQuad(t));
      scaleX = lerp(0.84, 0.92, t);
      scaleY = lerp(1.16, 1.09, t);
      dissolve = lerp(0.55, 0, clamp01(t / 0.65));
      alpha = lerp(0.55, 1, clamp01(t / 0.45));
    } else {
      if (!anim._landed) {
        anim._landed = true;
        justLanded = true;
      }
      const t = (p - 0.50) / 0.50;
      if (t < 0.36) {
        // Juicy impact squash
        const u = t / 0.36;
        scaleX = lerp(0.92, 1.22, easeOutCubic(u));
        scaleY = lerp(1.09, 0.78, easeOutCubic(u));
      } else if (t < 0.72) {
        // Spring rebound stretch
        const u = (t - 0.36) / 0.36;
        scaleX = lerp(1.22, 0.95, easeOutCubic(u));
        scaleY = lerp(0.78, 1.06, easeOutCubic(u));
      } else {
        // Crisp settle to 1.0
        const u = (t - 0.72) / 0.28;
        scaleX = lerp(0.95, 1.0, easeOutCubic(u));
        scaleY = lerp(1.06, 1.0, easeOutCubic(u));
      }
    }

    return {
      visible: true,
      done: false,
      offsetY,
      scaleX,
      scaleY,
      alpha,
      dissolve,
      justAppeared,
      justLanded
    };
  }

  function createExitGhost(ent, kind, nowMs, options = {}) {
    const k = kind || 'celebrate_exit';
    const defaultDur = k === 'celebrate_exit' ? 700
      : k === 'canceled_exit' ? 540
      : k === 'subagent_merge' ? 480
      : 380; // swap_out
    return {
      id: ent.id || options.id || `exit-${nowMs}`,
      x: ent.x,
      y: ent.y,
      size: ent.size,
      taskNumber: ent.taskNumber || 0,
      character: ent.character || 'uglycat',
      isSubagent: Boolean(ent.isSubagent),
      parentId: ent.parentId || null,
      facing: ent.facing || 1,
      state: k === 'canceled_exit' ? 'canceled' : (k === 'swap_out' ? (ent.effectiveState || 'idle') : 'celebrate'),
      kind: k,
      startedMs: nowMs,
      durationMs: Math.max(180, Number(options.durationMs) || defaultDur),
      lastSparkleMs: nowMs
    };
  }

  /**
   * Sample visual transform for a departing pet ghost.
   * Returns { done, x, y, offsetY, scaleX, scaleY, alpha, dissolve, shouldSparkle }.
   */
  function sampleExitFrame(ghost, nowMs, parentPos = null) {
    const elapsed = Math.max(0, nowMs - ghost.startedMs);
    const p = clamp01(elapsed / ghost.durationMs);
    if (p >= 1) {
      return {
        done: true,
        x: ghost.x,
        y: ghost.y,
        offsetY: 0,
        scaleX: 0.2,
        scaleY: 0.2,
        alpha: 0,
        dissolve: 1,
        shouldSparkle: false
      };
    }

    let shouldSparkle = false;
    if (ghost.kind !== 'canceled_exit' && (nowMs - ghost.lastSparkleMs) >= 95 && p >= 0.18 && p <= 0.88) {
      ghost.lastSparkleMs = nowMs;
      shouldSparkle = true;
    }

    if (ghost.kind === 'subagent_merge') {
      const tx = parentPos ? parentPos.x : ghost.x;
      const ty = parentPos ? parentPos.y : ghost.y - 24;
      const t = easeOutCubic(p);
      const x = lerp(ghost.x, tx, t);
      const y = lerp(ghost.y, ty, t);
      const offsetY = -Math.sin(p * Math.PI) * 28;
      const s = lerp(1.0, 0.28, p);
      return {
        done: false,
        x,
        y,
        offsetY,
        scaleX: s,
        scaleY: s,
        alpha: lerp(1.0, 0.15, clamp01((p - 0.35) / 0.65)),
        dissolve: clamp01((p - 0.25) / 0.75),
        shouldSparkle
      };
    }

    if (ghost.kind === 'canceled_exit') {
      // Calm goodbye wave + gentle sink & dither fade
      return {
        done: false,
        x: ghost.x,
        y: ghost.y,
        offsetY: lerp(0, 18, easeInQuad(p)),
        scaleX: lerp(1.0, 0.74, p),
        scaleY: lerp(1.0, 0.74, p),
        alpha: lerp(1.0, 0.08, clamp01((p - 0.2) / 0.8)),
        dissolve: clamp01((p - 0.15) / 0.85),
        shouldSparkle: false
      };
    }

    if (ghost.kind === 'swap_out') {
      return {
        done: false,
        x: ghost.x,
        y: ghost.y,
        offsetY: -28 * easeOutCubic(p),
        scaleX: lerp(1.0, 0.65, p),
        scaleY: lerp(1.0, 1.18, p < 0.5 ? p * 2 : 1) * lerp(1.0, 0.5, clamp01((p - 0.5) / 0.5)),
        alpha: lerp(1.0, 0, clamp01((p - 0.35) / 0.65)),
        dissolve: clamp01(p * 1.08),
        shouldSparkle
      };
    }

    // Default: 'celebrate_exit' — cheerful anticipation crouch -> joyful leap + retro beam-out dither!
    let offsetY = 0;
    let scaleX = 1;
    let scaleY = 1;
    let dissolve = 0;
    let alpha = 1;

    if (p < 0.22) {
      const t = p / 0.22;
      scaleX = lerp(1.0, 1.16, easeOutCubic(t));
      scaleY = lerp(1.0, 0.84, easeOutCubic(t));
      offsetY = 0;
    } else {
      const t = (p - 0.22) / 0.78;
      offsetY = -58 * easeOutCubic(t);
      if (t < 0.42) {
        const u = t / 0.42;
        scaleX = lerp(1.16, 0.78, easeOutCubic(u));
        scaleY = lerp(0.84, 1.24, easeOutCubic(u));
      } else {
        const u = (t - 0.42) / 0.58;
        scaleX = lerp(0.78, 0.28, easeInQuad(u));
        scaleY = lerp(1.24, 0.36, easeInQuad(u));
      }
      dissolve = clamp01((t - 0.20) / 0.80);
      alpha = lerp(1.0, 0.0, clamp01((t - 0.45) / 0.55));
    }

    return {
      done: false,
      x: ghost.x,
      y: ghost.y,
      offsetY,
      scaleX,
      scaleY,
      alpha,
      dissolve,
      shouldSparkle
    };
  }

  const exported = {
    createEnterAnim,
    sampleEnterFrame,
    createExitGhost,
    sampleExitFrame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (typeof window !== 'undefined') {
    window.AgStageFx = exported;
  }
})();
