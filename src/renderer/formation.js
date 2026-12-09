'use strict';

/**
 * Multi-pet hierarchical formation engine.
 * Top-level parallel conversations render at 1.0x with #1, #2, ... badges.
 * Subagents / Swarm workers render at 0.72x clustered beside their parent pet (1a, 1b...).
 * Caps visible top-level groups (default 5) and computes the +N overflow capsule slot.
 */

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function computeFormationTargets(params) {
  const {
    groups,            // [{ id, taskNumber, pet, subagents: [...] }]
    workArea,          // { width, height }
    scale = 2,
    formation = 'bottom_lineup',
    maxVisibleGroups = 5,
    freePositions = {} // { [groupId]: { x, y } }
  } = params;

  const mainSize = 32 * scale;
  const subSize = Math.round(mainSize * 0.72);
  const subGap = Math.max(4, Math.round(scale * 2.5));
  const groupGap = Math.max(18, Math.round(scale * 11));
  const bottomPad = 10;
  const rightPad = 18;
  const alertStep = Math.round(mainSize * 0.34);

  const visibleGroups = groups.slice(0, maxVisibleGroups);
  const overflowGroups = groups.slice(maxVisibleGroups);
  const overflowCount = overflowGroups.length;

  const targets = {}; // { [petId]: { x, y, size, isSubagent, parentId, groupIndex, alertOffset } }
  const groupBounds = []; // [{ groupId, taskNumber, x, y, w, h, hasSubagents }]
  let overflowBadge = null;

  if (visibleGroups.length === 0) {
    return { targets, groupBounds, overflowBadge, overflowGroups };
  }

  // Single idle companion pet uses its saved home spot if present
  if (visibleGroups.length === 1 && visibleGroups[0].pet.isHome) {
    const home = visibleGroups[0];
    const saved = freePositions[home.id];
    const defaultX = Math.max(16, workArea.width - mainSize - 42);
    const defaultY = Math.max(16, workArea.height - mainSize - bottomPad);
    const hx = saved ? clamp(saved.x, 8, workArea.width - mainSize - 8) : defaultX;
    const hy = saved ? clamp(saved.y, 8, workArea.height - mainSize - 8) : defaultY;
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

    // Place groups right-to-left so #1 anchors comfortably on the right and new tasks extend left
    for (let gIdx = 0; gIdx < visibleGroups.length; gIdx++) {
      const group = visibleGroups[gIdx];
      const subs = group.subagents || [];
      const subRowW = subs.length > 0 ? subs.length * (subSize + subGap) : 0;
      const totalGroupW = mainSize + subRowW;

      const groupLeft = clamp(cursorRight - totalGroupW, 12, workArea.width - totalGroupW - 12);
      const mainX = groupLeft;
      const isAlert = group.pet.state === 'alert';
      const mainY = baseY - (isAlert ? alertStep : 0);

      targets[group.pet.id] = {
        x: mainX,
        y: mainY,
        size: mainSize,
        isSubagent: false,
        parentId: null,
        groupIndex: gIdx
      };

      for (let sIdx = 0; sIdx < subs.length; sIdx++) {
        const sub = subs[sIdx];
        const subAlert = sub.state === 'alert';
        const sx = mainX + mainSize + subGap + sIdx * (subSize + subGap);
        const sy = (baseY + mainSize - subSize) - (subAlert ? Math.round(alertStep * 0.85) : 0);
        targets[sub.id] = {
          x: clamp(sx, 8, workArea.width - subSize - 8),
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
        hasSubagents: subs.length > 0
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
      const mainY = clamp(cursorBottom - mainSize, 20, workArea.height - mainSize - 10);
      const isAlert = group.pet.state === 'alert';
      const mainX = baseX - (isAlert ? alertStep : 0);

      targets[group.pet.id] = {
        x: mainX,
        y: mainY,
        size: mainSize,
        isSubagent: false,
        parentId: null,
        groupIndex: gIdx
      };

      // Subagents line up neatly to the LEFT of their parent pet
      for (let sIdx = 0; sIdx < subs.length; sIdx++) {
        const sub = subs[sIdx];
        const subAlert = sub.state === 'alert';
        const sx = baseX - (sIdx + 1) * (subSize + subGap) - (subAlert ? Math.round(alertStep * 0.6) : 0);
        const sy = mainY + mainSize - subSize;
        targets[sub.id] = {
          x: clamp(sx, 8, workArea.width - subSize - 8),
          y: sy,
          size: subSize,
          isSubagent: true,
          parentId: group.pet.id,
          groupIndex: gIdx
        };
      }

      const subRowW = subs.length * (subSize + subGap);
      groupBounds.push({
        groupId: group.id,
        taskNumber: group.taskNumber,
        x: baseX - subRowW,
        y: mainY,
        w: mainSize + subRowW,
        h: mainSize,
        hasSubagents: subs.length > 0
      });

      cursorBottom = mainY - groupGap;
    }
  } else {
    // FREE_SCATTER: use saved custom coordinates or staggered defaults; subagents follow parent
    for (let gIdx = 0; gIdx < visibleGroups.length; gIdx++) {
      const group = visibleGroups[gIdx];
      const subs = group.subagents || [];
      const saved = freePositions[group.id];
      const defX = workArea.width - mainSize - 40 - (gIdx % 3) * (mainSize + 95);
      const defY = workArea.height - mainSize - 30 - Math.floor(gIdx / 3) * (mainSize + 70);
      const mainX = clamp(saved ? saved.x : defX, 16, workArea.width - mainSize - 16);
      const mainY = clamp(saved ? saved.y : defY, 24, workArea.height - mainSize - 16);

      targets[group.pet.id] = {
        x: mainX,
        y: mainY,
        size: mainSize,
        isSubagent: false,
        parentId: null,
        groupIndex: gIdx
      };

      for (let sIdx = 0; sIdx < subs.length; sIdx++) {
        const sub = subs[sIdx];
        // Prefer placing subagents on whichever side has more room
        const placeLeft = mainX > workArea.width * 0.6;
        const offset = (sIdx + 1) * (subSize + subGap);
        const sx = placeLeft ? mainX - offset : mainX + mainSize + subGap + sIdx * (subSize + subGap);
        const sy = mainY + mainSize - subSize;
        targets[sub.id] = {
          x: clamp(sx, 8, workArea.width - subSize - 8),
          y: clamp(sy, 16, workArea.height - subSize - 8),
          size: subSize,
          isSubagent: true,
          parentId: group.pet.id,
          groupIndex: gIdx
        };
      }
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
