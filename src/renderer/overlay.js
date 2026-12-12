'use strict';

(function () {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const uiLayer = document.getElementById('ui-layer');
  const dragShield = document.getElementById('drag-shield');
  const bossPipEl = document.getElementById('boss-pip');
  const bossDotEl = document.getElementById('boss-dot');
  const bossLabelEl = document.getElementById('boss-label');

  const { isWithinQuietHours } = window.AgProtocol;
  const { getPalette, getTaskPalette } = window.AgPalettes;
  const { GRID, resolveCharacterForTask, resolvePetPalette } = window.AgCharacters;
  const { buildSpriteBuffer, renderSpriteToContext, PixelParticleSystem } = window.AgSprites;
  const { computeFormationTargets } = window.AgFormation;
  const AntiDisturbController = window.AntiDisturbController;
  const { IdleBehaviorController, getVisibleHitRect } = window.AgIdleBehavior;
  const { DecisionChaseController } = window.AgDecisionChase;
  const { createEnterAnim, sampleEnterFrame, createExitGhost, sampleExitFrame } = window.AgStageFx;
  const RetroSfx = window.RetroSfx;

  const particles = new PixelParticleSystem();
  const antiDisturb = new AntiDisturbController();
  const idleBehavior = new IdleBehaviorController({ idleTimeoutMs: 10000 });
  const decisionChase = new DecisionChaseController({ durationMs: 10000 });
  const sfx = new RetroSfx();

  const POKE_LINES = {
    uglycat: ['嘟嘟—飙车出发!', '别戳本喵啦~', '方向盘焊死了!'],
    derpfrog: ['哈哈哈别挠痒!', '呱呱—随时待命!', '摸鱼被发现了!'],
    ferris: ['咔嚓咔嚓! 零成本!', '安全无惧并发!', '小螃蟹来加油!'],
    gopher: ['go func() 启动!', '简洁就是力量!', '收到信号啦!'],
    dino: ['嗷呜—全速奔跑!', '离线也能狂奔!', '跳过所有 Bug!'],
    capy: ['情绪稳定中...', '头顶橘子别掉啦', '慢慢来不着急~'],
    bitbun: ['滴嘟—能量满满!', '双击我可以派活哦', '随时陪你写代码!']
  };

  let workArea = { width: window.innerWidth, height: window.innerHeight };
  let settings = {
    character: 'uglycat',
    allStarMix: true,
    colorMode: 'signature',
    palette: 'dmg',
    scale: 2,
    formation: 'bottom_lineup',
    antiDisturb: 'dodge',
    suppressWhenFocused: true,
    bossMode: false,
    quietHoursEnabled: false,
    quietHoursStart: 22,
    quietHoursEnd: 8,
    typingSensor: true,
    soundEnabled: false,
    maxVisibleGroups: 5
  };
  let freePositions = {};
  let sessionAnchors = {}; // Ephemeral per-run anchors (zero teleport without polluting persistent settings!)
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
    lmbDown: undefined,
    fgAntigravity: false,
    typingActive: false,
    typingRate: 0,
    fullscreen: false
  };

  // Smooth visual entity positions: id -> { x, y, size, opacity, clickThrough, ... }
  const entities = new Map();
  // Departing pet ghosts playing exit animations (celebrate leap-out, canceled fade, subagent merge, char swap)
  const exitingGhosts = [];
  let lastFormationResult = { targets: {}, groupBounds: [], overflowBadge: null, overflowGroups: [] };

  // UI Interaction state
  let hoveredPetId = null;
  let expandedPetId = null;
  let overflowDrawerOpen = false;
  let dragState = null;
  let suppressClickUntilMs = 0;
  let lastClickInfo = { petId: null, timeMs: 0 };

  // Living micro-interaction state (A2 poke + dispatch toast + calm idle tea)
  const pokeMap = new Map(); // petId -> { untilMs, text }
  let pokeCounter = 0;

  // Cached DOM bubble elements keyed by petId
  const bubbleDomCache = new Map();
  let overflowDrawerEl = null;
  let lastHitSignature = '';

  function isQuietSuppressed() {
    if (settings.bossMode) return true;
    if (settings.suppressWhenFocused !== false && telemetry.fgAntigravity) return true;
    if (settings.quietHoursEnabled && isWithinQuietHours(new Date(), settings.quietHoursStart, settings.quietHoursEnd)) {
      return true;
    }
    return false;
  }

  function triggerPoke(petId, customText) {
    const now = Date.now();
    const ent = entities.get(petId);
    const charId = ent ? ent.character : resolveCharacterForTask(settings, 0);
    const lines = POKE_LINES[charId] || POKE_LINES.bitbun;
    const text = customText || lines[pokeCounter++ % lines.length];
    pokeMap.set(petId, { untilMs: now + 1750, text });
    idleBehavior.markActivity(now);

    if (ent) {
      const basePal = getPalette(settings.palette);
      const taskPal = getTaskPalette(settings.palette, ent.taskNumber);
      const pal = resolvePetPalette(basePal, taskPal, charId, settings.colorMode);
      particles.emitPoke(ent.x + ent.size / 2, ent.y + ent.size * 0.25, 10, pal);
    }
    if (!isQuietSuppressed()) sfx.poke();
  }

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

  function getCompactPlanSummary(pet, ent) {
    const poke = pokeMap.get(pet.id);
    if (poke && poke.untilMs > Date.now()) {
      return { hasPlan: false, counter: '', text: poke.text };
    }
    if (pet.isHome && ent && ent.effectiveState === 'listening') {
      return {
        hasPlan: false,
        counter: '',
        text: telemetry.typingRate >= 5.0 ? '手速爆表!! 正在狂记...' : '正在认真聆听...'
      };
    }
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
      text: pet.currentLabel || pet.focus || ''
    };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildBubbleHtml(pet, ent, expanded) {
    const summary = getCompactPlanSummary(pet, ent);
    const steps = pet.steps || [];
    const isErr = pet.state === 'error' || (pet.state === 'alert' && pet.isError);
    const isDecision = pet.state === 'needs_input' || pet.needsInput;
    const tagClass = isErr ? 'bubble-tag alert' : (pet.isSubagent ? 'bubble-tag sub' : 'bubble-tag');
    const baseTag = pet.badge || (pet.isHome ? 'PET' : '#1');
    const tagLabel = isErr ? `${baseTag} ✕` : (isDecision ? `${baseTag} ?` : baseTag);

    const progressHtml = steps.length > 0 && !pet.isHome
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
        <button class="pixel-btn ghost" data-action="dispatch">新任务 +</button>
        <button class="pixel-btn ghost" data-action="close">收起</button>
      </div>
    `;
  }

  function clearAllBubbles() {
    for (const el of bubbleDomCache.values()) el.remove();
    bubbleDomCache.clear();
    if (overflowDrawerEl) {
      overflowDrawerEl.remove();
      overflowDrawerEl = null;
    }
  }

  function syncBubbleDom(visibleList) {
    const activeIds = new Set();
    const isMulti = visibleList.length > 1;
    const now = Date.now();

    for (let i = 0; i < visibleList.length; i++) {
      const { pet } = visibleList[i];
      const ent = entities.get(pet.id);
      if (!ent || ent.renderHidden) continue;

      const poke = pokeMap.get(pet.id);
      const isPoked = Boolean(poke && poke.untilMs > now);
      const isDragging = Boolean(dragState);
      const isExpanded = !isDragging && (expandedPetId === pet.id || hoveredPetId === pet.id);
      const isErr = pet.state === 'error' || (pet.state === 'alert' && pet.isError);
      const isDecision = pet.state === 'needs_input' || pet.needsInput || ent.effectiveState === 'chase';
      const isAlert = isErr || isDecision;
      const isLatest = snapshot.lastUpdatedId === pet.id;
      const isHomeListening = pet.isHome && ent.effectiveState === 'listening';

      let shouldShow = false;
      if (pet.isHome) {
        shouldShow = isHomeListening || isPoked;
      } else if (isExpanded || isAlert || isPoked || pet.state === 'celebrate' || pet.state === 'canceled') {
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
          if (!dragState) hoveredPetId = pet.id;
        });
        el.addEventListener('mouseleave', () => {
          if (hoveredPetId === pet.id) hoveredPetId = null;
        });
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          if (Date.now() < suppressClickUntilMs) return;
          decisionChase.dismiss(pet.id);
          const btn = e.target.closest('button[data-action]');
          if (btn) {
            const act = btn.dataset.action;
            if (act === 'focus') {
              window.agPetApi.focusAntigravity();
            } else if (act === 'dispatch') {
              const eCur = entities.get(pet.id);
              window.agPetApi.openQuickDispatch(eCur ? { x: eCur.x + eCur.size / 2, y: eCur.y, size: eCur.size } : null);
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

      const petPal = getTaskPalette(settings.palette, pet.taskNumber);
      if (el._lastPalId !== petPal.id) {
        applyPaletteVars(el.style, petPal);
        el._lastPalId = petPal.id;
      }

      const html = buildBubbleHtml(pet, ent, wantExpanded);
      if (el._lastHtml !== html) {
        el.innerHTML = html;
        el._lastHtml = html;
      }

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
          const s = getCompactPlanSummary(g.pet, null);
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

  function updateBossPip() {
    if (!settings.bossMode) {
      bossPipEl.classList.remove('visible');
      return false;
    }

    bossPipEl.classList.add('visible');
    const groups = (snapshot.groups || []).filter((g) => !g.pet.isHome);
    const hasErr = groups.some((g) => g.pet.state === 'error' || g.pet.isError);
    const hasDecision = groups.some((g) => g.pet.state === 'needs_input' || g.pet.needsInput);
    const topCount = snapshot.topTaskCount || 0;

    if (hasErr) {
      bossDotEl.className = 'boss-dot alert';
      bossLabelEl.textContent = `任务异常 (${topCount})`;
    } else if (hasDecision) {
      bossDotEl.className = 'boss-dot alert';
      bossLabelEl.textContent = `待决策? (${topCount})`;
    } else if (topCount > 0) {
      bossDotEl.className = 'boss-dot active';
      bossLabelEl.textContent = `执行中 ×${topCount}`;
    } else {
      bossDotEl.className = 'boss-dot';
      bossLabelEl.textContent = 'PET 极简';
    }

    const r = bossPipEl.getBoundingClientRect();
    const rects = r.width > 0
      ? [{ x: Math.round(r.left - 2), y: Math.round(r.top - 2), w: Math.round(r.width + 4), h: Math.round(r.height + 4) }]
      : [];
    const sig = rects.map((rc) => `${rc.x},${rc.y},${rc.w},${rc.h}`).join('|');
    if (sig !== lastHitSignature) {
      lastHitSignature = sig;
      window.agPetApi.reportHitRects(rects);
    }
    return true;
  }

  bossPipEl.addEventListener('click', (e) => {
    e.stopPropagation();
    window.agPetApi.updateSettings({ bossMode: false });
  });
  bossPipEl.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    window.agPetApi.openContextMenu(null);
  });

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

  function syncHitRects(visibleList) {
    const rects = [];
    for (let i = 0; i < visibleList.length; i++) {
      const { pet } = visibleList[i];
      const ent = entities.get(pet.id);
      if (!ent || ent.clickThrough || ent.renderHidden) continue;
      const r = getVisibleHitRect(ent, ent.effectiveState, ent.edgeSide);
      rects.push({
        x: Math.max(0, r.x - 6),
        y: Math.max(0, r.y - 6),
        w: r.w + 12,
        h: r.h + 12
      });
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

  function hitTestPet(mx, my) {
    const visibleList = getAllVisiblePets();
    for (let i = visibleList.length - 1; i >= 0; i--) {
      const { pet, groupId } = visibleList[i];
      const ent = entities.get(pet.id);
      if (!ent || ent.clickThrough) continue;
      const r = getVisibleHitRect(ent, ent.effectiveState, ent.edgeSide);
      if (mx >= r.x - 6 && mx <= r.x + r.w + 6 && my >= r.y - 6 && my <= r.y + r.h + 6) {
        return { pet, groupId, ent };
      }
    }
    return null;
  }

  function findPetHitById(petId) {
    if (!petId) return null;
    const visibleList = getAllVisiblePets();
    for (let i = 0; i < visibleList.length; i++) {
      const { pet, groupId } = visibleList[i];
      if (pet.id === petId) {
        const ent = entities.get(pet.id);
        if (ent && !ent.clickThrough) return { pet, groupId, ent };
      }
    }
    return null;
  }

  function hitTestOverflowBadge(mx, my) {
    const b = lastFormationResult.overflowBadge;
    if (!b) return false;
    return mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h;
  }

  function startPetDrag(hit, clientX, clientY, pointerId, fromBubble) {
    decisionChase.dismiss(hit.pet.id);
    hoveredPetId = null;
    if (hit.ent) {
      hit.ent.enterAnim = null;
      hit.ent.renderHidden = false;
    }
    const nowPerf = performance.now();
    dragState = {
      petId: hit.pet.id,
      groupId: hit.groupId,
      posKey: hit.pet.isSubagent ? hit.pet.id : hit.groupId,
      isSubagent: Boolean(hit.pet.isSubagent),
      offsetX: clientX - hit.ent.x,
      offsetY: clientY - hit.ent.y,
      startX: clientX,
      startY: clientY,
      lastClientX: clientX,
      lastClientY: clientY,
      startedMs: nowPerf,
      lastMoveMs: nowPerf,
      sawLmbDown: telemetry.lmbDown === true,
      pointerId: typeof pointerId === 'number' ? pointerId : null,
      fromBubble: Boolean(fromBubble),
      moved: false
    };
    document.body.classList.add('dragging');
    document.body.style.cursor = 'grabbing';
    if (dragShield && typeof dragShield.setPointerCapture === 'function' && dragState.pointerId !== null) {
      try {
        dragShield.setPointerCapture(dragState.pointerId);
      } catch {
        // ignore if pointer is already inactive
      }
    }
    window.agPetApi.setDragging(true);
  }

  function updateDragPosition(clientX, clientY) {
    if (!dragState) return;
    const nx = clientX - dragState.offsetX;
    const ny = clientY - dragState.offsetY;
    if (Math.hypot(clientX - dragState.startX, clientY - dragState.startY) > 4) {
      dragState.moved = true;
    }
    dragState.lastClientX = clientX;
    dragState.lastClientY = clientY;
    dragState.lastMoveMs = performance.now();

    const ent = entities.get(dragState.petId);
    if (ent) {
      ent.x = Math.max(0, Math.min(workArea.width - ent.size, nx));
      ent.y = Math.max(0, Math.min(workArea.height - ent.size, ny));
      freePositions[dragState.posKey] = { x: ent.x, y: ent.y };
      sessionAnchors[dragState.posKey] = { x: ent.x, y: ent.y };
    }
  }

  function finishDrag(skipClickAction = false) {
    if (!dragState) return;
    const ds = dragState;
    dragState = null;

    if (dragShield && typeof dragShield.releasePointerCapture === 'function' && ds.pointerId !== null) {
      try {
        dragShield.releasePointerCapture(ds.pointerId);
      } catch {
        // ignore
      }
    }
    document.body.classList.remove('dragging');
    window.agPetApi.setDragging(false);
    document.body.style.cursor = 'default';

    if (ds.moved) {
      suppressClickUntilMs = Date.now() + 200;
      const ent = entities.get(ds.petId);
      if (ent) {
        freePositions[ds.posKey] = { x: ent.x, y: ent.y };
        sessionAnchors[ds.posKey] = { x: ent.x, y: ent.y };
        window.agPetApi.saveFreePosition(ds.posKey, { x: ent.x, y: ent.y });
        if (!ds.isSubagent && ds.posKey !== '__home__' && snapshot.topTaskCount === 1) {
          freePositions['__home__'] = { x: ent.x, y: ent.y };
          window.agPetApi.saveFreePosition('__home__', { x: ent.x, y: ent.y });
        }
        idleBehavior.markActivity(Date.now());
      }
      return;
    }

    if (skipClickAction || ds.fromBubble) return;

    // Detect double-click on any pet -> C2 Quick Task Dispatch!
    const now = Date.now();
    const ent = entities.get(ds.petId);
    const isDoubleClick = lastClickInfo.petId === ds.petId && (now - lastClickInfo.timeMs) <= 340;
    if (isDoubleClick) {
      lastClickInfo = { petId: null, timeMs: 0 };
      window.agPetApi.openQuickDispatch(ent ? { x: ent.x + ent.size / 2, y: ent.y, size: ent.size } : null);
      return;
    }
    lastClickInfo = { petId: ds.petId, timeMs: now };

    // Single click: idle pet -> cute Poke reaction (A2); active task pet -> toggle Plan card & focus Antigravity
    idleBehavior.markActivity(now);
    if (ds.petId === '__home__') {
      triggerPoke('__home__');
    } else {
      expandedPetId = (expandedPetId === ds.petId) ? null : ds.petId;
      window.agPetApi.focusAntigravity();
    }
  }

  function handlePointerMove(e) {
    if (settings.bossMode) return;
    if (dragState) {
      if (typeof e.buttons === 'number' && (e.buttons & 1) === 0) {
        finishDrag();
        return;
      }
      updateDragPosition(e.clientX, e.clientY);
      return;
    }

    const hit = hitTestPet(e.clientX, e.clientY);
    if (hit) {
      hoveredPetId = hit.pet.id;
      document.body.style.cursor = 'grab';
    } else {
      const target = e.target && typeof e.target.closest === 'function' ? e.target : null;
      if (!target || (!target.closest('.pixel-bubble') && !target.closest('.overflow-drawer'))) {
        hoveredPetId = null;
        document.body.style.cursor = hitTestOverflowBadge(e.clientX, e.clientY) ? 'pointer' : 'default';
      }
    }
  }

  function handlePointerDown(e) {
    if (settings.bossMode) return;
    const target = e.target && typeof e.target.closest === 'function' ? e.target : null;
    if (target && (target.closest('.overflow-drawer') || target.closest('.boss-pip'))) return;

    const bubbleEl = target ? target.closest('.pixel-bubble') : null;
    if (bubbleEl) {
      if (e.button === 2) {
        window.agPetApi.openContextMenu(bubbleEl.dataset ? bubbleEl.dataset.petId : null);
        return;
      }
      if (e.button !== 0) return;
      if (target.closest('button')) return;
      const bubbleHit = findPetHitById(bubbleEl.dataset ? bubbleEl.dataset.petId : null);
      if (bubbleHit) {
        startPetDrag(bubbleHit, e.clientX, e.clientY, e.pointerId, true);
      }
      return;
    }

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

    startPetDrag(hit, e.clientX, e.clientY, e.pointerId, false);
  }

  const usePointerEvents = typeof window.PointerEvent !== 'undefined';
  window.addEventListener(usePointerEvents ? 'pointermove' : 'mousemove', handlePointerMove);
  window.addEventListener(usePointerEvents ? 'pointerdown' : 'mousedown', handlePointerDown);
  window.addEventListener(usePointerEvents ? 'pointerup' : 'mouseup', () => finishDrag());
  if (usePointerEvents) {
    window.addEventListener('pointercancel', () => finishDrag(true));
    if (dragShield) {
      dragShield.addEventListener('lostpointercapture', () => {
        if (dragState && telemetry.lmbDown === false) finishDrag();
      });
    }
  }

  window.addEventListener('blur', () => {
    if (dragState) finishDrag(true);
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

    // D1 Minimal Boss Mode: render ONLY compact status pill & keep rest of screen 100% clear
    if (updateBossPip()) {
      ctx.clearRect(0, 0, workArea.width, workArea.height);
      exitingGhosts.length = 0;
      clearAllBubbles();
      requestAnimationFrame(tick);
      return;
    }

    const pal = getPalette(settings.palette);
    const visibleList = getAllVisiblePets();
    const quietNow = isQuietSuppressed();
    const nowWallMs = Date.now();

    // Clean expired pokes
    for (const [pid, info] of pokeMap.entries()) {
      if (info.untilMs <= nowWallMs) pokeMap.delete(pid);
    }

    // OS-level drag continuity & release safety net (guarantees smooth dragging even over edge/taskbar)
    if (dragState) {
      if (telemetry.lmbDown === true) dragState.sawLmbDown = true;
      if (dragState.sawLmbDown && telemetry.lmbDown === false && (nowMs - dragState.startedMs) > 120) {
        finishDrag();
      } else if (
        telemetry.cursor &&
        telemetry.cursor.x >= 0 &&
        telemetry.cursor.y >= 0 &&
        (nowMs - dragState.lastMoveMs) > 40 &&
        (Math.abs(telemetry.cursor.x - dragState.lastClientX) > 1 || Math.abs(telemetry.cursor.y - dragState.lastClientY) > 1)
      ) {
        updateDragPosition(telemetry.cursor.x, telemetry.cursor.y);
      }
    }

    // Preserve exact live screen position across Idle <-> Active Task transitions (zero teleport!)
    const nextVisibleIds = new Set(visibleList.map((v) => v.pet.id));
    let transitionOrigin = null;
    let retiringHomeChar = null;
    let retiringTopExit = null;
    const incomingFirstTop = visibleList.find((v) => !v.pet.isHome && !v.pet.isSubagent);
    const incomingFirstChar = incomingFirstTop ? resolveCharacterForTask(settings, incomingFirstTop.pet.taskNumber) : null;

    if (entities.has('__home__') && !nextVisibleIds.has('__home__')) {
      const homeEnt = entities.get('__home__');
      retiringHomeChar = homeEnt.character;
      const clampX = Math.max(0, Math.min(workArea.width - homeEnt.size, homeEnt.x));
      const clampY = Math.max(0, Math.min(workArea.height - homeEnt.size, homeEnt.y));
      transitionOrigin = { x: clampX, y: clampY };
      freePositions['__home__'] = { x: clampX, y: clampY };
      window.agPetApi.saveFreePosition('__home__', { x: clampX, y: clampY });
      // Anchor only in ephemeral sessionAnchors so future parallel tasks never inherit duplicate saved coords!
      if (incomingFirstTop) {
        sessionAnchors[incomingFirstTop.groupId] = { x: clampX, y: clampY };
      }
    } else if (!entities.has('__home__') && nextVisibleIds.has('__home__')) {
      let retiringTop = null;
      for (const e of entities.values()) {
        if (!e.isSubagent) {
          retiringTop = e;
          break;
        }
      }
      if (retiringTop) {
        const clampX = Math.max(0, Math.min(workArea.width - retiringTop.size, retiringTop.x));
        const clampY = Math.max(0, Math.min(workArea.height - retiringTop.size, retiringTop.y));
        transitionOrigin = { x: clampX, y: clampY };
        freePositions['__home__'] = { x: clampX, y: clampY };
        window.agPetApi.saveFreePosition('__home__', { x: clampX, y: clampY });
      }
    }

    const effectiveFreePositions = { ...freePositions, ...sessionAnchors };
    lastFormationResult = computeFormationTargets({
      groups: snapshot.groups || [],
      workArea,
      scale: settings.scale || 2,
      formation: settings.formation || 'bottom_lineup',
      maxVisibleGroups: settings.maxVisibleGroups || 5,
      freePositions: effectiveFreePositions,
      draggedPetId: dragState ? dragState.petId : null
    });

    const targets = lastFormationResult.targets;
    const liveIds = new Set(Object.keys(targets));
    decisionChase.prune(liveIds);

    for (const anchorId of Object.keys(sessionAnchors)) {
      if (!liveIds.has(anchorId)) delete sessionAnchors[anchorId];
    }

    const hadExistingEntities = entities.size > 0;

    for (const [id, ent] of entities.entries()) {
      if (!liveIds.has(id)) {
        if (dragState && dragState.petId === id) {
          finishDrag(true);
        }
        const mPal = resolvePetPalette(pal, getTaskPalette(settings.palette, ent.taskNumber), ent.character, settings.colorMode);
        if (id === '__home__') {
          // Only play swap_out when a visible Idle pet is replaced by a different character species
          if (!ent.renderHidden && incomingFirstChar && incomingFirstChar !== ent.character) {
            exitingGhosts.push(createExitGhost({ ...ent, id }, 'swap_out', nowMs));
            particles.emitExitSparkle(ent.x + ent.size / 2, ent.y + ent.size / 2, mPal);
          }
        } else if (ent.isSubagent) {
          exitingGhosts.push(createExitGhost({ ...ent, id }, 'subagent_merge', nowMs));
          const parentEnt = ent.parentId ? entities.get(ent.parentId) : null;
          if (parentEnt) {
            particles.emitMergeTrail(
              ent.x + ent.size / 2,
              ent.y + ent.size / 2,
              parentEnt.x + parentEnt.size / 2,
              parentEnt.y + parentEnt.size / 2,
              mPal
            );
          }
        } else {
          const exitKind = ent.effectiveState === 'canceled' ? 'canceled_exit' : 'celebrate_exit';
          exitingGhosts.push(createExitGhost({ ...ent, id }, exitKind, nowMs));
          if (exitKind === 'canceled_exit') {
            particles.emitSplit(ent.x + ent.size / 2, ent.y + ent.size / 2, 8, mPal);
          } else {
            particles.emitCelebrate(ent.x + ent.size / 2, ent.y + ent.size * 0.35, 16, mPal);
          }
          retiringTopExit = { id, character: ent.character, kind: exitKind };
        }
        entities.delete(id);
      }
    }

    let firstExistingTop = null;
    for (const e of entities.values()) {
      if (!e.isSubagent) {
        firstExistingTop = e;
        break;
      }
    }

    let chaseSlotIdx = 0;

    for (let i = 0; i < visibleList.length; i++) {
      const { pet } = visibleList[i];
      const tgt = targets[pet.id];
      if (!tgt) continue;

      const charId = resolveCharacterForTask(settings, pet.taskNumber);
      let ent = entities.get(pet.id);
      if (!ent) {
        const origin = (tgt.parentId && entities.get(tgt.parentId))
          || transitionOrigin
          || (hadExistingEntities ? firstExistingTop : null)
          || entities.get('__home__')
          || tgt;

        let enterAnim = null;
        if (pet.isHome) {
          if (retiringTopExit) {
            // Sequenced curtain call: wait for the last task pet to leap & dissolve out, then drop in!
            const handoffDelay = retiringTopExit.kind === 'canceled_exit' ? 280 : 380;
            enterAnim = createEnterAnim('drop_in', nowMs, { delayMs: handoffDelay, durationMs: 520 });
          } else if (!hadExistingEntities) {
            enterAnim = createEnterAnim('drop_in', nowMs, { delayMs: 0, durationMs: 440 });
          }
        } else if (retiringHomeChar && pet.id === (incomingFirstTop && incomingFirstTop.pet.id)) {
          enterAnim = charId === retiringHomeChar
            ? createEnterAnim('settle', nowMs, { delayMs: 0, durationMs: 300 })
            : createEnterAnim('drop_in', nowMs, { delayMs: 220, durationMs: 460 });
        } else {
          enterAnim = createEnterAnim('pop_in', nowMs, { delayMs: 0, durationMs: 440 });
        }

        ent = {
          x: origin.x,
          y: origin.y,
          size: tgt.size,
          taskNumber: pet.taskNumber || 0,
          character: charId,
          opacity: 1,
          clickThrough: false,
          stateOverride: null,
          edgeSide: null,
          sleepyEdge: false,
          facing: 1,
          pinnedByAlt: false,
          isSubagent: tgt.isSubagent,
          parentId: tgt.parentId,
          effectiveState: pet.state,
          enterAnim,
          renderHidden: Boolean(enterAnim && enterAnim.delayMs > 0)
        };
        entities.set(pet.id, ent);
        if (!pet.isHome && !firstExistingTop && !tgt.isSubagent) {
          firstExistingTop = ent;
        }
        if (!pet.isHome) {
          const spawnPal = resolvePetPalette(pal, getTaskPalette(settings.palette, pet.taskNumber), charId, settings.colorMode);
          particles.emitSplit(origin.x + tgt.size / 2, origin.y + tgt.size / 2, tgt.isSubagent ? 8 : 14, spawnPal);
        }
      }

      ent.size = tgt.size;
      ent.taskNumber = pet.taskNumber || 0;
      ent.character = charId;
      ent.isSubagent = tgt.isSubagent;
      ent.parentId = tgt.parentId;

      const isBeingDragged = dragState && dragState.petId === pet.id;
      const isPoked = pokeMap.has(pet.id);

      if (pet.isHome && snapshot.isAllIdle) {
        if (!isBeingDragged) {
          const ad = antiDisturb.update({
            dt,
            isAllIdle: snapshot.isAllIdle && !telemetry.typingActive && !isPoked,
            mode: settings.antiDisturb,
            isDragging: false,
            bubbleExpanded: Boolean(expandedPetId) || isPoked,
            petX: ent.x,
            petY: ent.y,
            petSize: ent.size,
            cursor: telemetry.cursor,
            workArea
          });
          ent.x = ad.x;
          ent.y = ad.y;
          ent.opacity = 1;
          ent.clickThrough = false;
          ent.facing = ad.facing;
          ent.pinnedByAlt = false;

          const ib = idleBehavior.update({
            nowMs: nowWallMs,
            isAllIdle: snapshot.isAllIdle,
            typingActive: telemetry.typingActive || isPoked,
            isDragging: false,
            isDodging: antiDisturb.isDodging,
            petX: ent.x,
            petY: ent.y,
            petSize: ent.size,
            workArea
          });

          if (!antiDisturb.isDodging) {
            const glide = Math.min(1, dt * 8);
            if (ib.targetX !== null) ent.x += (ib.targetX - ent.x) * glide;
            if (ib.targetY !== null) ent.y += (ib.targetY - ent.y) * glide;
          }

          ent.edgeSide = antiDisturb.isDodging ? null : (ib.edgeSide || ad.edgeSide || null);
          ent.sleepyEdge = Boolean(ib.sleepyEdge);

          // A2 Calm Idle Tea Break: between 5s and 9.2s of quiet idle (before 10s nap/peekaboo)
          const quietElapsed = nowWallMs - idleBehavior.lastActivityMs;
          const showTea = !ent.edgeSide && !antiDisturb.isDodging && quietElapsed >= 5000 && quietElapsed < 9200;

          if (isPoked) {
            ent.effectiveState = 'poke';
          } else if (ad.stateOverride === 'dodge') {
            ent.effectiveState = 'dodge';
          } else if (telemetry.typingActive) {
            ent.effectiveState = 'listening';
          } else if (ib.stateOverride) {
            ent.effectiveState = ib.stateOverride;
          } else if (showTea) {
            ent.effectiveState = 'tea';
          } else {
            ent.effectiveState = 'idle';
          }

          if (!antiDisturb.isDodging) {
            freePositions['__home__'] = { x: ent.x, y: ent.y };
          }
        } else {
          const dragEdge = idleBehavior.detectEdgeSide(ent.x, ent.size, workArea);
          ent.opacity = 1;
          ent.clickThrough = false;
          ent.edgeSide = dragEdge;
          ent.sleepyEdge = false;
          ent.effectiveState = dragEdge ? 'edge_peek' : 'idle';
        }
      } else {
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
            slotIndex: chaseSlotIdx++,
            suppressed: quietNow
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
          ent.effectiveState = isPoked ? 'poke' : pet.state;
        }
      }
    }

    ctx.clearRect(0, 0, workArea.width, workArea.height);

    // 1. Group brackets & dotted subagent tethers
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

    // 2. Render each 48x48 HD character sprite + gentle eye-tracking + badges
    for (let i = 0; i < visibleList.length; i++) {
      const { pet } = visibleList[i];
      const ent = entities.get(pet.id);
      if (!ent) continue;

      const taskPal = getTaskPalette(settings.palette, pet.taskNumber);
      const spritePal = resolvePetPalette(pal, taskPal, ent.character, settings.colorMode);
      const ef = sampleEnterFrame(ent.enterAnim, nowMs);
      ent.renderHidden = !ef.visible;
      if (ef.done) ent.enterAnim = null;
      if (!ef.visible) continue;

      if (ef.justAppeared && pet.isHome && !ef.done) {
        particles.emitExitSparkle(ent.x + ent.size / 2, ent.y + ent.size * 0.25, spritePal);
      }
      if (ef.justLanded) {
        particles.emitLandDust(ent.x + ent.size / 2, ent.y + ent.size, spritePal);
      }

      const state = ent.effectiveState;
      const fastTyping = state === 'listening' && telemetry.typingRate >= 5.0;

      // A1 Gentle cursor eye-tracking (-1 / 0 / +1 logical pixel)
      let eyeDx = 0;
      if (telemetry.cursor && telemetry.cursor.x >= 0) {
        const dxCursor = telemetry.cursor.x - (ent.x + ent.size / 2);
        if (dxCursor < -36) eyeDx = -1;
        else if (dxCursor > 36) eyeDx = 1;
      }

      const fps = state === 'dancing' || state === 'poke' ? 6
        : state === 'listening' ? Math.max(4, Math.min(11, 3 + telemetry.typingRate * 1.15))
        : state === 'running' || state === 'dodge' || state === 'chase' ? 9
        : state === 'error' ? 7
        : state === 'needs_input' || state === 'alert' || state === 'celebrate' ? 5.5
        : state === 'canceled' ? 2.5
        : state === 'peekaboo' || state === 'edge_peek' ? 1.8
        : 2.4;
      const frame = Math.floor(animClock * fps + i * 3);

      const buf = buildSpriteBuffer({
        character: ent.character,
        state,
        frame,
        isSubagent: pet.isSubagent,
        isError: pet.isError,
        edgeSide: ent.edgeSide,
        sleepyEdge: ent.sleepyEdge,
        facing: ent.facing,
        eyeDx,
        fastTyping
      });

      // Invisible 1/255-alpha hit pad keeps Windows DWM click & drag rock-solid even on transparent gaps between ears/paws
      const hitPad = getVisibleHitRect(ent, state, ent.edgeSide);
      ctx.fillStyle = 'rgba(128, 128, 128, 0.005)';
      ctx.fillRect(hitPad.x, hitPad.y, hitPad.w, hitPad.h);

      const pixelSize = ent.size / GRID;
      const enterTransform = (ef.offsetY !== 0 || ef.scaleX !== 1 || ef.scaleY !== 1 || ef.dissolve > 0)
        ? { scaleX: ef.scaleX, scaleY: ef.scaleY, offsetY: ef.offsetY, dissolve: ef.dissolve }
        : null;
      renderSpriteToContext(ctx, buf, ent.x, ent.y, pixelSize, spritePal, ent.opacity * ef.alpha, enterTransform);

      if (!pet.isHome && pet.badge && ef.alpha > 0.35) {
        const isErr = pet.state === 'error' || (pet.state === 'alert' && pet.isError);
        const bg = isErr ? taskPal.ui.alertBg : (pet.isSubagent ? taskPal.ui.subBadgeBg : taskPal.ui.badgeBg);
        const fg = isErr ? taskPal.ui.alertText : (pet.isSubagent ? taskPal.ui.subBadgeText : taskPal.ui.badgeText);
        const pillText = isErr ? `${pet.badge}!` : (pet.state === 'needs_input' ? `${pet.badge}?` : pet.badge);
        drawPixelPill(pillText, ent.x + ent.size / 2, ent.y - 2 + ef.offsetY, bg, fg, taskPal.ui.border);
      }
    }

    // 2b. Render departing pet exit animations (celebrate leap + Bayer pixel dissolve, canceled fade, subagent merge, char swap)
    for (let i = exitingGhosts.length - 1; i >= 0; i--) {
      const g = exitingGhosts[i];
      const parEnt = g.parentId ? entities.get(g.parentId) : null;
      const xf = sampleExitFrame(g, nowMs, parEnt ? { x: parEnt.x, y: parEnt.y } : null);
      if (xf.done) {
        exitingGhosts.splice(i, 1);
        continue;
      }
      const gTaskPal = getTaskPalette(settings.palette, g.taskNumber);
      const gSpritePal = resolvePetPalette(pal, gTaskPal, g.character, settings.colorMode);
      const gFrame = Math.floor(animClock * 7 + i * 3);
      const gBuf = buildSpriteBuffer({
        character: g.character,
        state: g.state,
        frame: gFrame,
        isSubagent: g.isSubagent,
        facing: g.facing
      });
      const gPixelSize = g.size / GRID;
      renderSpriteToContext(ctx, gBuf, xf.x, xf.y, gPixelSize, gSpritePal, xf.alpha, {
        scaleX: xf.scaleX,
        scaleY: xf.scaleY,
        offsetY: xf.offsetY,
        dissolve: xf.dissolve
      });
      if (xf.shouldSparkle) {
        particles.emitExitSparkle(xf.x + g.size / 2, xf.y + g.size * 0.5 + xf.offsetY, gSpritePal);
      }
    }

    // 3. Overflow +N capsule badge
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

    // 5. Dual-state Plan bubbles & OS hit-test sync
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
      const prevChar = settings.character;
      settings = { ...settings, ...data.settings };
      sfx.setEnabled(settings.soundEnabled);
      applyPaletteCss(getPalette(settings.palette));
      // Smooth exit -> entrance curtain call when switching default character while idle
      if (data.settings.character && data.settings.character !== prevChar && entities.has('__home__')) {
        const homeEnt = entities.get('__home__');
        exitingGhosts.push(createExitGhost({ ...homeEnt, id: '__home__-swap', character: prevChar }, 'swap_out', lastFrameMs));
        homeEnt.enterAnim = createEnterAnim('drop_in', lastFrameMs, { delayMs: 200, durationMs: 460 });
        homeEnt.renderHidden = true;
      }
    }
    if (data.freePositions) {
      const activeDragPos = dragState ? freePositions[dragState.posKey] : null;
      const prevTaskKeys = Object.keys(freePositions).filter((k) => k !== '__home__');
      const nextTaskKeys = Object.keys(data.freePositions).filter((k) => k !== '__home__');
      if (prevTaskKeys.length > 0 && nextTaskKeys.length === 0) {
        sessionAnchors = {};
      }
      freePositions = { ...data.freePositions };
      if (dragState && activeDragPos) {
        freePositions[dragState.posKey] = activeDragPos;
        sessionAnchors[dragState.posKey] = activeDragPos;
      }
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
      const px = home ? home.x : (workArea.width - 120);
      const sz = home ? home.size : Math.round(GRID * (settings.scale || 2));
      if (cue.mode === 'wake') {
        idleBehavior.markActivity(Date.now());
        if (home) {
          home.x = Math.max(40, Math.min(workArea.width - sz - 42, home.x));
          home.y = Math.max(40, workArea.height - sz - 10);
          freePositions['__home__'] = { x: home.x, y: home.y };
        }
      } else {
        if ((cue.mode === 'nap' || cue.mode === 'peekaboo') && home) {
          home.x = Math.max(40, Math.min(workArea.width - sz - 42, home.x));
        }
        idleBehavior.forcePreview(cue.mode, px, sz, workArea, Date.now());
      }
      return;
    }

    if (cue.type === 'poke') {
      const targetId = entities.has(cue.id) ? cue.id : (Array.from(entities.keys())[0] || '__home__');
      triggerPoke(targetId);
      return;
    }

    if (cue.type === 'dispatched') {
      const targetId = Array.from(entities.keys())[0] || '__home__';
      triggerPoke(targetId, `已派发: ${cue.prompt || '新任务!'}`);
      return;
    }

    idleBehavior.markActivity(Date.now());
    const quietNow = isQuietSuppressed();
    if (!quietNow) {
      if (cue.type === 'split') sfx.split();
      else if (cue.type === 'step') sfx.step();
      else if (cue.type === 'error') sfx.error();
      else if (cue.type === 'needs_input') sfx.needsInput();
      else if (cue.type === 'alert') sfx.alert();
      else if (cue.type === 'merge') sfx.merge();
      else if (cue.type === 'complete') sfx.complete();
    }
    if (cue.type === 'complete') {
      const ent = entities.get(cue.id);
      if (ent) {
        const basePal = getPalette(settings.palette);
        const cPal = resolvePetPalette(basePal, getTaskPalette(settings.palette, ent.taskNumber), ent.character, settings.colorMode);
        particles.emitCelebrate(ent.x + ent.size / 2, ent.y + ent.size / 3, 18, cPal);
      }
    }
  });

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
