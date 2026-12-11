'use strict';

(function () {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const uiLayer = document.getElementById('ui-layer');

  const { getPalette, getTaskPalette } = window.AgPalettes;
  const { buildSpriteBuffer, renderSpriteToContext, PixelParticleSystem } = window.AgSprites;
  const { computeFormationTargets } = window.AgFormation;
  const AntiDisturbController = window.AntiDisturbController;
  const { IdleBehaviorController, getVisibleHitRect } = window.AgIdleBehavior;
  const { DecisionChaseController } = window.AgDecisionChase;
  const RetroSfx = window.RetroSfx;

  const particles = new PixelParticleSystem();
  const antiDisturb = new AntiDisturbController();
  const idleBehavior = new IdleBehaviorController({ idleTimeoutMs: 10000 });
  const decisionChase = new DecisionChaseController({ durationMs: 10000 });
  const sfx = new RetroSfx();

  let workArea = { width: window.innerWidth, height: window.innerHeight };
  let settings = {
    palette: 'dmg',
    scale: 2,
    formation: 'bottom_lineup',
    antiDisturb: 'hybrid',
    typingSensor: true,
    soundEnabled: false,
    maxVisibleGroups: 5
  };
  let freePositions = {};
  let snapshot = {
    isAllIdle: true,
    topTaskCount: 0,
    subagentCount: 0,
    lastUpdatedId: null,
    groups: []
  };
  let telemetry = {
    cursor: { x: -999, y: -999 },
    altHeld: false,
    fgAntigravity: false,
    typingActive: false,
    typingRate: 0,
    fullscreen: false
  };

  // Smooth visual entity positions: id -> { x, y, size, opacity, clickThrough, stateOverride, edgeSide, facing, isSubagent, parentId }
  const entities = new Map();
  let lastFormationResult = { targets: {}, groupBounds: [], overflowBadge: null, overflowGroups: [] };

  // UI Interaction state
  let hoveredPetId = null;
  let expandedPetId = null;
  let overflowDrawerOpen = false;
  let dragState = null; // { petId, groupId, offsetX, offsetY, startX, startY, moved }

  // Cached DOM bubble elements keyed by petId (to avoid tearing down DOM at 60fps!)
  const bubbleDomCache = new Map();
  let overflowDrawerEl = null;
  let lastHitSignature = '';

  function applyPaletteVars(styleTarget, pal) {
    styleTarget.setProperty('--ui-bg', pal.ui.bg);
    styleTarget.setProperty('--ui-bg-deep', pal.ui.bgDeep);
    styleTarget.setProperty('--ui-border', pal.ui.border);
    styleTarget.setProperty('--ui-text', pal.ui.text);
    styleTarget.setProperty('--ui-muted', pal.ui.muted);
    styleTarget.setProperty('--ui-bar-track', pal.ui.barTrack);
    styleTarget.setProperty('--ui-bar-fill', pal.ui.barFill);
    styleTarget.setProperty('--ui-badge-bg', pal.ui.badgeBg);
    styleTarget.setProperty('--ui-badge-text', pal.ui.badgeText);
    styleTarget.setProperty('--ui-sub-bg', pal.ui.subBadgeBg);
    styleTarget.setProperty('--ui-sub-text', pal.ui.subBadgeText);
    styleTarget.setProperty('--ui-alert-bg', pal.ui.alertBg);
    styleTarget.setProperty('--ui-alert-text', pal.ui.alertText);
  }

  function applyPaletteCss(pal) {
    applyPaletteVars(document.documentElement.style, pal);
  }

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(workArea.width * dpr);
    canvas.height = Math.round(workArea.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function getAllVisiblePets() {
    const list = [];
    const visGroups = (snapshot.groups || []).slice(0, settings.maxVisibleGroups || 5);
    for (let i = 0; i < visGroups.length; i++) {
      const g = visGroups[i];
      list.push({ pet: g.pet, groupId: g.id });
      for (let j = 0; j < (g.subagents || []).length; j++) {
        list.push({ pet: g.subagents[j], groupId: g.id });
      }
    }
    return list;
  }

  function formatDuration(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m${s}s`;
  }

  function getCompactPlanSummary(pet) {
    const steps = pet.steps || [];
    if (steps.length > 0) {
      const doneCount = steps.filter((s) => s.status === 'done').length;
      const activeIdx = steps.findIndex((s) => s.status === 'in_progress');
      const failed = steps.find((s) => s.status === 'failed');
      const current = failed || (activeIdx >= 0 ? steps[activeIdx] : steps[Math.min(doneCount, steps.length - 1)]);
      const stepNum = activeIdx >= 0 ? activeIdx + 1 : Math.min(doneCount + 1, steps.length);
      return {
        hasPlan: true,
        counter: `${stepNum}/${steps.length}`,
        text: current ? current.title : (pet.currentLabel || '执行规划中')
      };
    }
    return {
      hasPlan: false,
      counter: '',
      text: pet.currentLabel || pet.focus || (pet.state === 'listening' ? '正在认真聆听...' : '')
    };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildBubbleHtml(pet, expanded) {
    const summary = getCompactPlanSummary(pet);
    const steps = pet.steps || [];
    const isErr = pet.state === 'error' || (pet.state === 'alert' && pet.isError);
    const isDecision = pet.state === 'needs_input' || pet.needsInput;
    const tagClass = isErr ? 'bubble-tag alert' : (pet.isSubagent ? 'bubble-tag sub' : 'bubble-tag');
    const baseTag = pet.badge || (pet.isHome ? 'PET' : '#1');
    const tagLabel = isErr ? `${baseTag} ✕` : (isDecision ? `${baseTag} ?` : baseTag);

    const progressHtml = steps.length > 0
      ? `<div class="pixel-progress">${steps.map((s) => {
          const cls = s.status === 'done' ? 'done'
            : s.status === 'in_progress' ? 'active'
            : s.status === 'failed' ? 'failed' : '';
          return `<div class="pixel-progress-seg ${cls}"></div>`;
        }).join('')}</div>`
      : '';

    if (!expanded) {
      const prefix = summary.hasPlan ? `[${summary.counter}] ` : '';
      return `
        <div class="bubble-header">
          <span class="${tagClass}">${escapeHtml(tagLabel)}</span>
          <span class="bubble-text">${escapeHtml(prefix + summary.text)}</span>
        </div>
        ${progressHtml}
      `;
    }

    // Expanded Plan Checklist Card
    const elapsed = pet.createdAt ? formatDuration(Date.now() - pet.createdAt) : '';
    const subInfo = pet.subagentCount > 0 ? `子代理 ×${pet.subagentCount}` : (pet.isSubagent ? '子代理分身' : '主任务');
    const stepsHtml = steps.length > 0
      ? `<ul class="plan-steps">${steps.map((s) => {
          const mark = s.status === 'done' ? '✓'
            : s.status === 'in_progress' ? '▶'
            : s.status === 'failed' ? '✕'
            : s.status === 'skipped' ? '-' : '○';
          return `<li class="plan-step ${escapeHtml(s.status)}"><span class="step-mark">${mark}</span><span>${escapeHtml(s.title)}</span></li>`;
        }).join('')}</ul>`
      : `<div style="margin:6px 0;font-size:11px;">当前状态：${escapeHtml(summary.text || '执行中')}</div>`;

    const bgHtml = (pet.bgTasks && pet.bgTasks.length > 0)
      ? `<div class="plan-bg-row">后台运行：${pet.bgTasks.map((b) => escapeHtml(b.label)).join(' / ')}</div>`
      : '';

    return `
      <div class="plan-title-row">
        <span class="${tagClass}">${escapeHtml(tagLabel)}</span>
        <span class="plan-title">${escapeHtml(pet.title || 'Antigravity 任务')}</span>
      </div>
      <div class="plan-meta">
        <span>${escapeHtml(subInfo)}${summary.hasPlan ? ` · 进度 ${summary.counter}` : ''}</span>
        <span>${escapeHtml(elapsed)}</span>
      </div>
      ${progressHtml}
      ${stepsHtml}
      ${bgHtml}
      <div class="plan-actions">
        <button class="pixel-btn" data-action="focus">切回 Antigravity ↗</button>
        <button class="pixel-btn ghost" data-action="close">收起</button>
      </div>
    `;
  }

  function syncBubbleDom(visibleList) {
    const activeIds = new Set();
    const isMulti = visibleList.length > 1;

    // Decide which pets should show bubbles (anti-overlap in queue mode!)
    for (let i = 0; i < visibleList.length; i++) {
      const { pet } = visibleList[i];
      const ent = entities.get(pet.id);
      if (!ent) continue;

      const isExpanded = expandedPetId === pet.id || hoveredPetId === pet.id;
      const isErr = pet.state === 'error' || (pet.state === 'alert' && pet.isError);
      const isDecision = pet.state === 'needs_input' || pet.needsInput || ent.effectiveState === 'chase';
      const isAlert = isErr || isDecision;
      const isLatest = snapshot.lastUpdatedId === pet.id;
      const isHomeListening = pet.isHome && ent.effectiveState === 'listening';

      let shouldShow = false;
      if (pet.isHome) {
        shouldShow = isHomeListening;
      } else if (isExpanded || isAlert || pet.state === 'celebrate' || pet.state === 'canceled') {
        shouldShow = true;
      } else if (!isMulti) {
        shouldShow = true;
      } else if (isLatest) {
        shouldShow = true;
      }

      if (!shouldShow) continue;
      activeIds.add(pet.id);

      let el = bubbleDomCache.get(pet.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'pixel-bubble';
        el.dataset.petId = pet.id;
        el.addEventListener('mouseenter', () => {
          hoveredPetId = pet.id;
        });
        el.addEventListener('mouseleave', () => {
          if (hoveredPetId === pet.id) hoveredPetId = null;
        });
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          decisionChase.dismiss(pet.id);
          const btn = e.target.closest('button[data-action]');
          if (btn) {
            const act = btn.dataset.action;
            if (act === 'focus') {
              window.agPetApi.focusAntigravity();
            } else if (act === 'close') {
              expandedPetId = null;
              hoveredPetId = null;
            }
            return;
          }
          expandedPetId = (expandedPetId === pet.id) ? null : pet.id;
          window.agPetApi.focusAntigravity();
        });
        uiLayer.appendChild(el);
        bubbleDomCache.set(pet.id, el);
      }

      const wantExpanded = !pet.isHome && isExpanded;
      const nextClass = `pixel-bubble${wantExpanded ? ' plan-card' : ''}${isErr ? ' alert-mode' : (isDecision ? ' decision-mode' : '')}`;
      if (el.className !== nextClass) el.className = nextClass;

      // Tint each task's Plan bubble to match its Tamagotchi color family
      const petPal = getTaskPalette(settings.palette, pet.taskNumber);
      if (el._lastPalId !== petPal.id) {
        applyPaletteVars(el.style, petPal);
        el._lastPalId = petPal.id;
      }

      const html = buildBubbleHtml(pet, wantExpanded);
      if (el._lastHtml !== html) {
        el.innerHTML = html;
        el._lastHtml = html;
      }

      // Position above the pet by default; flip below if pet is parked near the top of the screen
      const rect = el.getBoundingClientRect();
      const bw = rect.width || (wantExpanded ? 240 : 168);
      const bh = rect.height || (wantExpanded ? 140 : 40);
      let left = ent.x + ent.size / 2 - bw / 2;
      let top = ent.y - bh - 16;
      const placeBelow = top < 8;
      if (placeBelow) {
        top = ent.y + ent.size + 14;
      }
      el.classList.toggle('below', placeBelow);
      left = Math.max(8, Math.min(workArea.width - bw - 8, left));
      top = Math.max(8, Math.min(workArea.height - bh - 12, top));
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
    }

    // Remove stale bubbles
    for (const [id, el] of bubbleDomCache.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        bubbleDomCache.delete(id);
      }
    }

    // Overflow +N Drawer
    const overflowGroups = lastFormationResult.overflowGroups || [];
    const badge = lastFormationResult.overflowBadge;
    if (overflowDrawerOpen && overflowGroups.length > 0 && badge) {
      if (!overflowDrawerEl) {
        overflowDrawerEl = document.createElement('div');
        overflowDrawerEl.className = 'overflow-drawer';
        uiLayer.appendChild(overflowDrawerEl);
      }
      const html = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;font-weight:700;">
          <span>折叠任务 (+${overflowGroups.length})</span>
          <button class="pixel-btn ghost" data-close-overflow="1" style="padding:1px 5px;">×</button>
        </div>
        ${overflowGroups.map((g) => {
          const s = getCompactPlanSummary(g.pet);
          const gPal = getTaskPalette(settings.palette, g.taskNumber);
          return `<div class="overflow-item" data-focus-overflow="1">
            <span><span class="bubble-tag" style="background:${gPal.ui.badgeBg};color:${gPal.ui.badgeText};">#${g.taskNumber}</span> ${escapeHtml(g.pet.title)}</span>
            <span style="font-size:10px;opacity:0.75;">${escapeHtml(s.counter || g.pet.state)}</span>
          </div>`;
        }).join('')}
      `;
      if (overflowDrawerEl._lastHtml !== html) {
        overflowDrawerEl.innerHTML = html;
        overflowDrawerEl._lastHtml = html;
        overflowDrawerEl.querySelectorAll('[data-close-overflow]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            overflowDrawerOpen = false;
          });
        });
        overflowDrawerEl.querySelectorAll('[data-focus-overflow]').forEach((row) => {
          row.addEventListener('click', (e) => {
            e.stopPropagation();
            window.agPetApi.focusAntigravity();
          });
        });
      }
      const rect = overflowDrawerEl.getBoundingClientRect();
      const dw = rect.width || 220;
      const dh = rect.height || 100;
      const dx = Math.max(8, Math.min(workArea.width - dw - 8, badge.x + badge.w - dw));
      const dy = Math.max(8, badge.y - dh - 10);
      overflowDrawerEl.style.left = `${Math.round(dx)}px`;
      overflowDrawerEl.style.top = `${Math.round(dy)}px`;
    } else if (overflowDrawerEl) {
      overflowDrawerEl.remove();
      overflowDrawerEl = null;
      if (overflowGroups.length === 0) overflowDrawerOpen = false;
    }
  }

  /**
   * Draw crisp pixel badge (#1, 1a, [PIN], +N) directly on canvas.
   */
  function drawPixelPill(text, cx, bottomY, bgColor, textColor, borderColor) {
    ctx.save();
    ctx.font = 'bold 10px Consolas, "Courier New", monospace';
    const tw = Math.ceil(ctx.measureText(text).width);
    const pw = tw + 8;
    const ph = 15;
    const px = Math.round(cx - pw / 2);
    const py = Math.round(bottomY - ph);

    ctx.fillStyle = borderColor;
    ctx.fillRect(px - 1, py - 1, pw + 2, ph + 2);
    ctx.fillStyle = bgColor;
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = textColor;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(text, px + pw / 2, py + ph / 2 + 0.5);
    ctx.restore();
  }

  /**
   * Collect exact interactive screen hitboxes and push to Main process for OS-level click-through.
   */
  function syncHitRects(visibleList) {
    const rects = [];
    for (let i = 0; i < visibleList.length; i++) {
      const { pet } = visibleList[i];
      const ent = entities.get(pet.id);
      if (!ent || ent.clickThrough) continue;
      rects.push(getVisibleHitRect(ent, ent.effectiveState, ent.edgeSide));
    }

    for (const el of bubbleDomCache.values()) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        rects.push({
          x: Math.round(r.left - 2),
          y: Math.round(r.top - 2),
          w: Math.round(r.width + 4),
          h: Math.round(r.height + 10)
        });
      }
    }

    const badge = lastFormationResult.overflowBadge;
    if (badge) {
      rects.push({ x: badge.x - 2, y: badge.y - 2, w: badge.w + 4, h: badge.h + 4 });
    }

    if (overflowDrawerEl) {
      const r = overflowDrawerEl.getBoundingClientRect();
      rects.push({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
    }

    const sig = rects.map((r) => `${r.x},${r.y},${r.w},${r.h}`).join('|');
    if (sig !== lastHitSignature) {
      lastHitSignature = sig;
      window.agPetApi.reportHitRects(rects);
    }
  }

  // Hit-testing helper for pointer events on canvas pets
  function hitTestPet(mx, my) {
    const visibleList = getAllVisiblePets();
    for (let i = visibleList.length - 1; i >= 0; i--) {
      const { pet, groupId } = visibleList[i];
      const ent = entities.get(pet.id);
      if (!ent || ent.clickThrough) continue;
      const r = getVisibleHitRect(ent, ent.effectiveState, ent.edgeSide);
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
        return { pet, groupId, ent };
      }
    }
    return null;
  }

  function hitTestOverflowBadge(mx, my) {
    const b = lastFormationResult.overflowBadge;
    if (!b) return false;
    return mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h;
  }

  // Pointer interactions on overlay window
  function finishDrag() {
    if (!dragState) return;
    const ds = dragState;
    dragState = null;
    window.agPetApi.setDragging(false);
    document.body.style.cursor = 'default';
    if (ds.moved) {
      const ent = entities.get(ds.petId);
      if (ent) {
        freePositions[ds.posKey] = { x: ent.x, y: ent.y };
        window.agPetApi.saveFreePosition(ds.posKey, { x: ent.x, y: ent.y });
        // Keep idle home spot synced when dragging the sole active top-level task
        if (!ds.isSubagent && ds.posKey !== '__home__' && snapshot.topTaskCount === 1) {
          freePositions['__home__'] = { x: ent.x, y: ent.y };
          window.agPetApi.saveFreePosition('__home__', { x: ent.x, y: ent.y });
        }
        idleBehavior.markActivity(Date.now());
      }
    } else {
      // Treated as a click on pet — wake up & focus Antigravity
      idleBehavior.markActivity(Date.now());
      const ent = entities.get(ds.petId);
      if (ent && ds.petId === '__home__') {
        window.agPetApi.focusAntigravity();
      } else {
        expandedPetId = (expandedPetId === ds.petId) ? null : ds.petId;
        window.agPetApi.focusAntigravity();
      }
    }
  }

  window.addEventListener('mousemove', (e) => {
    if (dragState) {
      if ((e.buttons & 1) === 0) {
        finishDrag();
        return;
      }
      const nx = e.clientX - dragState.offsetX;
      const ny = e.clientY - dragState.offsetY;
      if (Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) > 4) {
        dragState.moved = true;
      }
      const ent = entities.get(dragState.petId);
      if (ent) {
        // Allow dragging seamlessly anywhere across the entire desktop workArea (0..width, 0..height)
        ent.x = Math.max(0, Math.min(workArea.width - ent.size, nx));
        ent.y = Math.max(0, Math.min(workArea.height - ent.size, ny));
        freePositions[dragState.posKey] = { x: ent.x, y: ent.y };
      }
      return;
    }

    const hit = hitTestPet(e.clientX, e.clientY);
    if (hit) {
      hoveredPetId = hit.pet.id;
      document.body.style.cursor = 'grab';
    } else if (!e.target.closest('.pixel-bubble') && !e.target.closest('.overflow-drawer')) {
      hoveredPetId = null;
      document.body.style.cursor = hitTestOverflowBadge(e.clientX, e.clientY) ? 'pointer' : 'default';
    }
  });

  window.addEventListener('mousedown', (e) => {
    if (e.target.closest('.pixel-bubble') || e.target.closest('.overflow-drawer')) return;

    if (e.button === 2) {
      const hit = hitTestPet(e.clientX, e.clientY);
      window.agPetApi.openContextMenu(hit ? hit.pet.id : null);
      return;
    }

    if (e.button !== 0) return;

    if (hitTestOverflowBadge(e.clientX, e.clientY)) {
      overflowDrawerOpen = !overflowDrawerOpen;
      return;
    }

    const hit = hitTestPet(e.clientX, e.clientY);
    if (!hit) {
      expandedPetId = null;
      overflowDrawerOpen = false;
      return;
    }

    // Any pet (active task, subagent, or idle companion) can be dragged anywhere on screen!
    decisionChase.dismiss(hit.pet.id);
    dragState = {
      petId: hit.pet.id,
      groupId: hit.groupId,
      posKey: hit.pet.isSubagent ? hit.pet.id : hit.groupId,
      isSubagent: Boolean(hit.pet.isSubagent),
      offsetX: e.clientX - hit.ent.x,
      offsetY: e.clientY - hit.ent.y,
      startX: e.clientX,
      startY: e.clientY,
      moved: false
    };
    document.body.style.cursor = 'grabbing';
    window.agPetApi.setDragging(true);
  });

  window.addEventListener('mouseup', () => {
    finishDrag();
  });

  window.addEventListener('blur', () => {
    if (dragState) finishDrag();
  });

  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  // Main animation loop (60fps)
  let lastFrameMs = performance.now();
  let animClock = 0;

  function tick(nowMs) {
    const dt = Math.min(0.08, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;
    animClock += dt;

    const pal = getPalette(settings.palette);
    const visibleList = getAllVisiblePets();

    lastFormationResult = computeFormationTargets({
      groups: snapshot.groups || [],
      workArea,
      scale: settings.scale || 2,
      formation: settings.formation || 'bottom_lineup',
      maxVisibleGroups: settings.maxVisibleGroups || 5,
      freePositions
    });

    const targets = lastFormationResult.targets;
    const liveIds = new Set(Object.keys(targets));
    decisionChase.prune(liveIds);

    // Clean up vanished entities (emitting merge trail if needed)
    for (const [id, ent] of entities.entries()) {
      if (!liveIds.has(id)) {
        const parentEnt = ent.parentId ? entities.get(ent.parentId) : entities.get('__home__');
        if (parentEnt) {
          particles.emitMergeTrail(
            ent.x + ent.size / 2,
            ent.y + ent.size / 2,
            parentEnt.x + parentEnt.size / 2,
            parentEnt.y + parentEnt.size / 2,
            getTaskPalette(settings.palette, ent.taskNumber)
          );
        }
        entities.delete(id);
      }
    }

    const nowWallMs = Date.now();
    let chaseSlotIdx = 0;

    // Update entity positions, idle rest (10s nap/peekaboo & edge_peek), 10s decision chase & anti-disturbance physics
    for (let i = 0; i < visibleList.length; i++) {
      const { pet } = visibleList[i];
      const tgt = targets[pet.id];
      if (!tgt) continue;

      let ent = entities.get(pet.id);
      if (!ent) {
        // Spawn from parent (for subagents) or from home pet corner (for split tasks)
        const origin = (tgt.parentId && entities.get(tgt.parentId)) || entities.get('__home__') || tgt;
        ent = {
          x: origin.x,
          y: origin.y,
          size: tgt.size,
          taskNumber: pet.taskNumber || 0,
          opacity: 1,
          clickThrough: false,
          stateOverride: null,
          edgeSide: null,
          sleepyEdge: false,
          facing: 1,
          pinnedByAlt: false,
          isSubagent: tgt.isSubagent,
          parentId: tgt.parentId,
          effectiveState: pet.state
        };
        entities.set(pet.id, ent);
        if (!pet.isHome) {
          const spawnPal = getTaskPalette(settings.palette, pet.taskNumber);
          particles.emitSplit(origin.x + tgt.size / 2, origin.y + tgt.size / 2, tgt.isSubagent ? 8 : 14, spawnPal);
        }
      }

      ent.size = tgt.size;
      ent.taskNumber = pet.taskNumber || 0;
      ent.isSubagent = tgt.isSubagent;
      ent.parentId = tgt.parentId;

      const isBeingDragged = dragState && dragState.petId === pet.id;

      if (pet.isHome && snapshot.isAllIdle) {
        // Idle companion pet runs Smart Anti-Disturbance + 10s Nap/Peekaboo + Edge-Peek
        if (!isBeingDragged) {
          const ad = antiDisturb.update({
            dt,
            isAllIdle: snapshot.isAllIdle && !telemetry.typingActive,
            mode: settings.antiDisturb,
            altHeld: telemetry.altHeld,
            isDragging: false,
            bubbleExpanded: Boolean(expandedPetId),
            petX: ent.x,
            petY: ent.y,
            petSize: ent.size,
            cursor: telemetry.cursor,
            workArea
          });
          ent.x = ad.x;
          ent.y = ad.y;
          ent.opacity = ad.opacity;
          ent.clickThrough = ad.clickThrough;
          ent.facing = ad.facing;
          ent.pinnedByAlt = ad.pinnedByAlt;

          const ib = idleBehavior.update({
            nowMs: nowWallMs,
            isAllIdle: snapshot.isAllIdle,
            typingActive: telemetry.typingActive,
            isDragging: false,
            isDodging: antiDisturb.isDodging,
            petX: ent.x,
            petY: ent.y,
            petSize: ent.size,
            workArea
          });

          // Smoothly glide toward edge-peek / bottom-peek / nap resting coordinates when not dodging
          if (!antiDisturb.isDodging) {
            const glide = Math.min(1, dt * 8);
            if (ib.targetX !== null) ent.x += (ib.targetX - ent.x) * glide;
            if (ib.targetY !== null) ent.y += (ib.targetY - ent.y) * glide;
          }

          ent.edgeSide = antiDisturb.isDodging ? null : (ib.edgeSide || ad.edgeSide || null);
          ent.sleepyEdge = Boolean(ib.sleepyEdge);

          if (ad.stateOverride === 'dodge') {
            ent.effectiveState = 'dodge';
          } else if (telemetry.typingActive) {
            ent.effectiveState = 'listening';
          } else if (ib.stateOverride) {
            ent.effectiveState = ib.stateOverride;
          } else {
            ent.effectiveState = 'idle';
          }

          if (!antiDisturb.isDodging) {
            freePositions['__home__'] = { x: ent.x, y: ent.y };
          }
        } else {
          // While dragging, show live edge_peek preview if touching left/right border
          const dragEdge = idleBehavior.detectEdgeSide(ent.x, ent.size, workArea);
          ent.opacity = 1;
          ent.clickThrough = false;
          ent.edgeSide = dragEdge;
          ent.sleepyEdge = false;
          ent.effectiveState = dragEdge ? 'edge_peek' : 'idle';
        }
      } else {
        // Active task or subagent pet: check 10s decision cursor-chase first, else spring to formation/pinned slot
        antiDisturb.reset();
        idleBehavior.markActivity(nowWallMs);
        ent.opacity = 1;
        ent.clickThrough = false;
        ent.stateOverride = null;
        ent.edgeSide = null;
        ent.sleepyEdge = false;
        ent.pinnedByAlt = false;

        const isDecision = pet.state === 'needs_input' || pet.needsInput;
        if (!isBeingDragged && isDecision) {
          const chase = decisionChase.update({
            petId: pet.id,
            isNeedsInput: true,
            triggerToken: pet.needsInputAt || pet.updatedAt || 1,
            nowMs: nowWallMs,
            dt,
            petX: ent.x,
            petY: ent.y,
            petSize: ent.size,
            cursor: telemetry.cursor,
            workArea,
            slotIndex: chaseSlotIdx++
          });
          if (chase.active) {
            ent.x = chase.x;
            ent.y = chase.y;
            ent.facing = chase.facing;
            ent.effectiveState = chase.stateOverride || 'needs_input';
          } else {
            const lerp = Math.min(1, dt * 11);
            const dx = tgt.x - ent.x;
            ent.x += dx * lerp;
            ent.y += (tgt.y - ent.y) * lerp;
            ent.facing = dx < -6 ? -1 : 1;
            ent.effectiveState = 'needs_input';
          }
        } else {
          if (!isDecision) decisionChase.clear(pet.id);
          if (!isBeingDragged) {
            const lerp = Math.min(1, dt * 11);
            const dx = tgt.x - ent.x;
            ent.x += dx * lerp;
            ent.y += (tgt.y - ent.y) * lerp;
            ent.facing = dx < -6 ? -1 : 1;
          }
          ent.effectiveState = pet.state;
        }
      }
    }

    // Clear canvas & render!
    ctx.clearRect(0, 0, workArea.width, workArea.height);

    // 1. Draw subtle pixel group brackets & dotted tethers matching each task's color family
    const groupBounds = lastFormationResult.groupBounds || [];
    for (let i = 0; i < groupBounds.length; i++) {
      const gb = groupBounds[i];
      if (!gb.hasSubagents) continue;
      const gPal = getTaskPalette(settings.palette, gb.taskNumber);
      ctx.save();
      ctx.fillStyle = gPal.ui.tether;
      const barY = Math.round(gb.y + gb.h + 2);
      ctx.fillRect(Math.round(gb.x + 4), barY, Math.round(gb.w - 8), 2);
      ctx.fillRect(Math.round(gb.x + 4), barY - 3, 2, 4);
      ctx.fillRect(Math.round(gb.x + gb.w - 6), barY - 3, 2, 4);
      ctx.restore();
    }

    for (let i = 0; i < visibleList.length; i++) {
      const { pet } = visibleList[i];
      if (!pet.isSubagent || !pet.parentId) continue;
      const subEnt = entities.get(pet.id);
      const parEnt = entities.get(pet.parentId);
      if (!subEnt || !parEnt) continue;
      const tPal = getTaskPalette(settings.palette, pet.taskNumber);
      ctx.save();
      ctx.strokeStyle = tPal.ui.tether;
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(Math.round(parEnt.x + parEnt.size / 2), Math.round(parEnt.y + parEnt.size * 0.72));
      ctx.lineTo(Math.round(subEnt.x + subEnt.size / 2), Math.round(subEnt.y + subEnt.size * 0.72));
      ctx.stroke();
      ctx.restore();
    }

    // 2. Render each 32x32 pixel sprite + retro badges in its own task color family
    for (let i = 0; i < visibleList.length; i++) {
      const { pet } = visibleList[i];
      const ent = entities.get(pet.id);
      if (!ent) continue;

      const petPal = getTaskPalette(settings.palette, pet.taskNumber);
      const state = ent.effectiveState;
      const fps = state === 'dancing' ? 6
        : state === 'listening' ? Math.max(4, Math.min(10, 3 + telemetry.typingRate * 1.1))
        : state === 'running' || state === 'dodge' || state === 'chase' ? 9
        : state === 'error' ? 7
        : state === 'needs_input' || state === 'alert' || state === 'celebrate' ? 5.5
        : state === 'canceled' ? 2.5
        : state === 'peekaboo' || state === 'edge_peek' ? 1.8
        : 2.5;
      const frame = Math.floor(animClock * fps + i * 3);

      const buf = buildSpriteBuffer({
        state,
        frame,
        isSubagent: pet.isSubagent,
        isError: pet.isError,
        edgeSide: ent.edgeSide,
        sleepyEdge: ent.sleepyEdge,
        facing: ent.facing
      });

      const pixelSize = ent.size / 32;
      renderSpriteToContext(ctx, buf, ent.x, ent.y, pixelSize, petPal, ent.opacity);

      // Draw crisp task number badge (#1, 1a) or [PIN] when Alt is held
      if (ent.pinnedByAlt) {
        drawPixelPill('PIN', ent.x + ent.size / 2, ent.y - 2, pal.ui.badgeBg, pal.ui.badgeText, pal.ui.border);
      } else if (!pet.isHome && pet.badge) {
        const isErr = pet.state === 'error' || (pet.state === 'alert' && pet.isError);
        const bg = isErr ? petPal.ui.alertBg : (pet.isSubagent ? petPal.ui.subBadgeBg : petPal.ui.badgeBg);
        const fg = isErr ? petPal.ui.alertText : (pet.isSubagent ? petPal.ui.subBadgeText : petPal.ui.badgeText);
        const pillText = isErr ? `${pet.badge}!` : (pet.state === 'needs_input' ? `${pet.badge}?` : pet.badge);
        drawPixelPill(pillText, ent.x + ent.size / 2, ent.y - 2, bg, fg, petPal.ui.border);
      }
    }

    // 3. Draw +N overflow capsule badge at tail when >5 top-level tasks run
    const badge = lastFormationResult.overflowBadge;
    if (badge) {
      ctx.save();
      ctx.fillStyle = pal.ui.border;
      ctx.fillRect(badge.x - 2, badge.y - 2, badge.w + 4, badge.h + 4);
      ctx.fillStyle = pal.ui.bg;
      ctx.fillRect(badge.x, badge.y, badge.w, badge.h);
      ctx.fillStyle = pal.ui.text;
      ctx.font = 'bold 12px Consolas, "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+${badge.count}`, badge.x + badge.w / 2, badge.y + badge.h / 2 + 1);
      ctx.restore();
    }

    // 4. Particles
    particles.update(dt);
    particles.render(ctx, pal);

    // 5. Dual-state HTML Plan bubbles & OS hit-test synchronization
    syncBubbleDom(visibleList);
    syncHitRects(visibleList);

    requestAnimationFrame(tick);
  }

  // Subscribe to Electron IPC streams
  window.agPetApi.onWorkArea((wa) => {
    workArea = { width: wa.width, height: wa.height };
    resizeCanvas();
  });

  window.agPetApi.onSettings((data) => {
    if (data.settings) {
      settings = { ...settings, ...data.settings };
      sfx.setEnabled(settings.soundEnabled);
      applyPaletteCss(getPalette(settings.palette));
    }
    if (data.freePositions) {
      freePositions = data.freePositions;
    }
  });

  window.agPetApi.onSnapshot((snap) => {
    snapshot = snap;
    if (!snap.isAllIdle) idleBehavior.markActivity(Date.now());
  });

  window.agPetApi.onTelemetry((t) => {
    telemetry = t;
  });

  window.agPetApi.onCue((cue) => {
    if (!cue) return;
    if (cue.type === 'sim_idle') {
      const home = entities.get('__home__');
      const px = home ? home.x : (workArea.width - 100);
      const sz = home ? home.size : (32 * (settings.scale || 2));
      if (cue.mode === 'wake') {
        idleBehavior.markActivity(Date.now());
        if (home) {
          // Step calmly back from screen edge onto desktop when woken explicitly
          home.x = Math.max(40, Math.min(workArea.width - sz - 42, home.x));
          home.y = Math.max(40, workArea.height - sz - 10);
          freePositions['__home__'] = { x: home.x, y: home.y };
        }
      } else {
        // For nap / peekaboo preview, pull slightly away from side border if currently pinned there
        if ((cue.mode === 'nap' || cue.mode === 'peekaboo') && home) {
          home.x = Math.max(40, Math.min(workArea.width - sz - 42, home.x));
        }
        idleBehavior.forcePreview(cue.mode, px, sz, workArea, Date.now());
      }
      return;
    }
    idleBehavior.markActivity(Date.now());
    if (cue.type === 'split') sfx.split();
    else if (cue.type === 'step') sfx.step();
    else if (cue.type === 'error') sfx.error();
    else if (cue.type === 'needs_input') sfx.needsInput();
    else if (cue.type === 'alert') sfx.alert();
    else if (cue.type === 'merge') sfx.merge();
    else if (cue.type === 'complete') {
      sfx.complete();
      const ent = entities.get(cue.id);
      if (ent) {
        const cPal = getTaskPalette(settings.palette, ent.taskNumber);
        particles.emitCelebrate(ent.x + ent.size / 2, ent.y + ent.size / 3, 18, cPal);
      }
    }
  });

  // Bootstrap initial state
  window.agPetApi.getInitialState().then((init) => {
    if (init.workArea) {
      workArea = { width: init.workArea.width, height: init.workArea.height };
    }
    if (init.settings) {
      settings = { ...settings, ...init.settings };
      sfx.setEnabled(settings.soundEnabled);
    }
    if (init.freePositions) freePositions = init.freePositions;
    if (init.snapshot) snapshot = init.snapshot;
    applyPaletteCss(getPalette(settings.palette));
    resizeCanvas();
    requestAnimationFrame(tick);
  });
})();
