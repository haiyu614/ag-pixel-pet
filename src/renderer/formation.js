'use strict';

/**
 * Multi-pet hierarchical formation engine.
 * Top-level parallel conversations render at 1.0x with #1, #2, ... badges.
 * Subagents / Swarm workers render at 0.72x clustered beside their parent pet (1a, 1b...).
 * Caps visible top-level groups (default 5) and computes the +N overflow capsule slot.
 *
 * Manual dragging support:
 *   Any pet (top-level active task, subagent, or idle companion) can be dragged to ANY
 *   position on screen regardless of active formation. Dragged coordinates in `freePositions`
 *   always take precedence; subagents automatically follow a dragged parent unless dragged
 *   individually themselves.
 */

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function placeSubagentsForCustomParent(subs, parentId, mainX, mainY, mainSize, subSize, subGap, workArea, freePositions, targets, groupIndex) {
  const placeLeft = mainX > workArea.width * 0.6;
  for (let sIdx = 0; sIdx < subs.length; sIdx++) {
    const sub = subs[sIdx];
    const subSaved = freePositions[sub.id];
    let sx;
    let sy;
    if (subSaved) {
      sx = clamp(subSaved.x, 0, Math.max(0, workArea.width - subSize));
      sy = clamp(subSaved.y, 0, Math.max(0, workArea.height - subSize));
    } else {
      const offset = (sIdx + 1) * (subSize + subGap);
      sx = placeLeft ? mainX - offset : mainX + mainSize + subGap + sIdx * (subSize + subGap);
      sy = mainY + mainSize - subSize;
      sx = clamp(sx, 0, Math.max(0, workArea.width - subSize));
      sy = clamp(sy, 0, Math.max(0, workArea.height - subSize));
    }
    targets[sub.id] = {
      x: sx,
      y: sy,
      size: subSize,
      isSubagent: true,
      parentId,
      groupIndex
    };
  }
}

function computeFormationTargets(params) {
  const {
    groups,            // [{ id, taskNumber, pet, subagents: [...] }]
    workArea,          // { width, height }
    scale = 2,
    formation = 'bottom_lineup',
    maxVisibleGroups = 5,
    freePositions = {} // { [groupId or petId]: { x, y } }
  } = params;

  const mainSize = Math.round(48 * scale);
  const subSize = Math.round(mainSize * 0.72);
  const subGap = Math.max(4, Math.round(scale * 3));
  const groupGap = Math.max(18, Math.round(scale * 12));
  const bottomPad = 10;
  const rightPad = 18;
  const alertStep = Math.round(mainSize * 0.34);

  const visibleGroups = groups.slice(0, maxVisibleGroups);
  const overflowGroups = groups.slice(maxVisibleGroups);
  const overflowCount = overflowGroups.length;

  const targets = {}; // { [petId]: { x, y, size, isSubagent, parentId, groupIndex } }
  const groupBounds = []; // [{ groupId, taskNumber, x, y, w, h, hasSubagents }]
  let overflowBadge = null;

  if (visibleGroups.length === 0) {
    return { targets, groupBounds, overflowBadge, overflowGroups };
  }

  // Single idle companion pet uses its saved home spot anywhere in the workArea
  if (visibleGroups.length === 1 && visibleGroups[0].pet.isHome) {
    const home = visibleGroups[0];
    const saved = freePositions[home.id];
    const defaultX = Math.max(0, workArea.width - mainSize - 42);
    const defaultY = Math.max(0, workArea.height - mainSize - bottomPad);
    const hx = saved ? clamp(saved.x, 0, Math.max(0, workArea.width - mainSize)) : defaultX;
    const hy = saved ? clamp(saved.y, 0, Math.max(0, workArea.height - mainSize)) : defaultY;
    targets[home.pet.id] = {
      x: hx,
      y: hy,
      size: mainSize,
      isSubagent: false,
      parentId: null,
      groupIndex: 0
    };
    return { targets, groupBounds, overflowBadge, overflowGroups };
  }

  if (formation === 'bottom_lineup') {
    const baseY = Math.max(24, workArea.height - mainSize - bottomPad);
    let cursorRight = workArea.width - rightPad;

    // Reserve space at the right tail for +N badge if overflowing
    const badgeW = 54;
    const badgeH = 26;
    if (overflowCount > 0) {
      overflowBadge = {
        x: cursorRight - badgeW,
        y: baseY + mainSize - badgeH - 4,
        w: badgeW,
        h: badgeH,
        count: overflowCount
      };
      cursorRight -= (badgeW + 14);
    }

    // Place groups right-to-left; any manually dragged group stays freely at its dropped position
    for (let gIdx = 0; gIdx < visibleGroups.length; gIdx++) {
      const group = visibleGroups[gIdx];
      const subs = group.subagents || [];
      const custom = freePositions[group.id] || (visibleGroups.length === 1 ? freePositions['__home__'] : null);

      if (custom) {
        const mainX = clamp(custom.x, 0, Math.max(0, workArea.width - mainSize));
        const mainY = clamp(custom.y, 0, Math.max(0, workArea.height - mainSize));
        targets[group.pet.id] = {
          x: mainX,
          y: mainY,
          size: mainSize,
          isSubagent: false,
          parentId: null,
          groupIndex: gIdx
        };
        placeSubagentsForCustomParent(subs, group.pet.id, mainX, mainY, mainSize, subSize, subGap, workArea, freePositions, targets, gIdx);
        continue;
      }

      const queuedSubs = subs.filter((s) => !freePositions[s.id]);
      const subRowW = queuedSubs.length > 0 ? queuedSubs.length * (subSize + subGap) : 0;
      const totalGroupW = mainSize + subRowW;

      const groupLeft = clamp(cursorRight - totalGroupW, 12, Math.max(12, workArea.width - totalGroupW - 12));
      const mainX = groupLeft;
      const isAlert = group.pet.state === 'error' || group.pet.state === 'needs_input' || group.pet.state === 'alert';
      const mainY = baseY - (isAlert ? alertStep : 0);

      targets[group.pet.id] = {
        x: mainX,
        y: mainY,
        size: mainSize,
        isSubagent: false,
        parentId: null,
        groupIndex: gIdx
      };

      let qIdx = 0;
      for (let sIdx = 0; sIdx < subs.length; sIdx++) {
        const sub = subs[sIdx];
        const subSaved = freePositions[sub.id];
        if (subSaved) {
          targets[sub.id] = {
            x: clamp(subSaved.x, 0, Math.max(0, workArea.width - subSize)),
            y: clamp(subSaved.y, 0, Math.max(0, workArea.height - subSize)),
            size: subSize,
            isSubagent: true,
            parentId: group.pet.id,
            groupIndex: gIdx
          };
          continue;
        }
        const subAlert = sub.state === 'error' || sub.state === 'needs_input' || sub.state === 'alert';
        const sx = mainX + mainSize + subGap + qIdx * (subSize + subGap);
        const sy = (baseY + mainSize - subSize) - (subAlert ? Math.round(alertStep * 0.85) : 0);
        qIdx++;
        targets[sub.id] = {
          x: clamp(sx, 0, Math.max(0, workArea.width - subSize)),
          y: sy,
          size: subSize,
          isSubagent: true,
          parentId: group.pet.id,
          groupIndex: gIdx
        };
      }

      groupBounds.push({
        groupId: group.id,
        taskNumber: group.taskNumber,
        x: mainX,
        y: baseY,
        w: totalGroupW,
        h: mainSize,
        hasSubagents: queuedSubs.length > 0
      });

      cursorRight = groupLeft - groupGap;
    }
  } else if (formation === 'right_stack') {
    const baseX = Math.max(24, workArea.width - mainSize - 14);
    let cursorBottom = workArea.height - bottomPad;

    const badgeW = 54;
    const badgeH = 26;
    if (overflowCount > 0) {
      overflowBadge = {
        x: baseX + Math.round((mainSize - badgeW) / 2),
        y: cursorBottom - badgeH,
        w: badgeW,
        h: badgeH,
        count: overflowCount
      };
      cursorBottom -= (badgeH + 14);
    }

    for (let gIdx = 0; gIdx < visibleGroups.length; gIdx++) {
      const group = visibleGroups[gIdx];
      const subs = group.subagents || [];
      const custom = freePositions[group.id] || (visibleGroups.length === 1 ? freePositions['__home__'] : null);

      if (custom) {
        const mainX = clamp(custom.x, 0, Math.max(0, workArea.width - mainSize));
        const mainY = clamp(custom.y, 0, Math.max(0, workArea.height - mainSize));
        targets[group.pet.id] = {
          x: mainX,
          y: mainY,
          size: mainSize,
          isSubagent: false,
          parentId: null,
          groupIndex: gIdx
        };
        placeSubagentsForCustomParent(subs, group.pet.id, mainX, mainY, mainSize, subSize, subGap, workArea, freePositions, targets, gIdx);
        continue;
      }

      const mainY = clamp(cursorBottom - mainSize, 20, Math.max(20, workArea.height - mainSize - 10));
      const isAlert = group.pet.state === 'error' || group.pet.state === 'needs_input' || group.pet.state === 'alert';
      const mainX = baseX - (isAlert ? alertStep : 0);

      targets[group.pet.id] = {
        x: mainX,
        y: mainY,
        size: mainSize,
        isSubagent: false,
        parentId: null,
        groupIndex: gIdx
      };

      const queuedSubs = subs.filter((s) => !freePositions[s.id]);
      let qIdx = 0;
      for (let sIdx = 0; sIdx < subs.length; sIdx++) {
        const sub = subs[sIdx];
        const subSaved = freePositions[sub.id];
        if (subSaved) {
          targets[sub.id] = {
            x: clamp(subSaved.x, 0, Math.max(0, workArea.width - subSize)),
            y: clamp(subSaved.y, 0, Math.max(0, workArea.height - subSize)),
            size: subSize,
            isSubagent: true,
            parentId: group.pet.id,
            groupIndex: gIdx
          };
          continue;
        }
        const subAlert = sub.state === 'error' || sub.state === 'needs_input' || sub.state === 'alert';
        const sx = baseX - (qIdx + 1) * (subSize + subGap) - (subAlert ? Math.round(alertStep * 0.6) : 0);
        const sy = mainY + mainSize - subSize;
        qIdx++;
        targets[sub.id] = {
          x: clamp(sx, 0, Math.max(0, workArea.width - subSize)),
          y: sy,
          size: subSize,
          isSubagent: true,
          parentId: group.pet.id,
          groupIndex: gIdx
        };
      }

      const subRowW = queuedSubs.length * (subSize + subGap);
      groupBounds.push({
        groupId: group.id,
        taskNumber: group.taskNumber,
        x: baseX - subRowW,
        y: mainY,
        w: mainSize + subRowW,
        h: mainSize,
        hasSubagents: queuedSubs.length > 0
      });

      cursorBottom = mainY - groupGap;
    }
  } else {
    // FREE_SCATTER: use saved custom coordinates or staggered defaults; subagents follow parent
    for (let gIdx = 0; gIdx < visibleGroups.length; gIdx++) {
      const group = visibleGroups[gIdx];
      const subs = group.subagents || [];
      const saved = freePositions[group.id] || (visibleGroups.length === 1 ? freePositions['__home__'] : null);
      const defX = workArea.width - mainSize - 40 - (gIdx % 3) * (mainSize + 95);
      const defY = workArea.height - mainSize - 30 - Math.floor(gIdx / 3) * (mainSize + 70);
      const mainX = clamp(saved ? saved.x : defX, 0, Math.max(0, workArea.width - mainSize));
      const mainY = clamp(saved ? saved.y : defY, 0, Math.max(0, workArea.height - mainSize));

      targets[group.pet.id] = {
        x: mainX,
        y: mainY,
        size: mainSize,
        isSubagent: false,
        parentId: null,
        groupIndex: gIdx
      };

      placeSubagentsForCustomParent(subs, group.pet.id, mainX, mainY, mainSize, subSize, subGap, workArea, freePositions, targets, gIdx);
    }

    if (overflowCount > 0) {
      overflowBadge = {
        x: workArea.width - 72,
        y: workArea.height - 42,
        w: 54,
        h: 26,
        count: overflowCount
      };
    }
  }

  return { targets, groupBounds, overflowBadge, overflowGroups };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { computeFormationTargets };
}
if (typeof window !== 'undefined') {
  window.AgFormation = { computeFormationTargets };
}
