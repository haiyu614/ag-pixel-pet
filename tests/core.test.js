'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const http = require('node:http');

const { TaskCoordinator, parseMarkdownChecklist } = require('../src/main/coordinator');
const { LocalHttpServer } = require('../src/main/http-server');
const { createConversation } = require('../src/main/ls-client');
const { computeFormationTargets } = require('../src/renderer/formation');
const { AntiDisturbController } = require('../src/renderer/anti-disturb');
const { IdleBehaviorController, getVisibleHitRect } = require('../src/renderer/idle-behavior');
const { DecisionChaseController } = require('../src/renderer/decision-chase');
const { getPalette, getTaskPalette, TASK_TINTS } = require('../src/shared/palettes');
const { isWithinQuietHours } = require('../src/shared/protocol');
const { CHARACTER_IDS, resolveCharacterForTask, resolvePetPalette } = require('../src/renderer/characters');
const { buildSpriteBuffer, renderSpriteToContext, GRID } = require('../src/renderer/sprites');
const { createEnterAnim, sampleEnterFrame, createExitGhost, sampleExitFrame } = require('../src/renderer/stage-fx');

test('TaskCoordinator separates top-level tasks (#1, #2) from subagents (1a, 1b) and syncs Plan steps', () => {
  const coord = new TaskCoordinator();
  try {
    coord.handleEvent({
      hookEventName: 'PreInvocation',
      conversationId: 'conv-1',
      lastUserInput: '开发桌宠核心'
    });
    coord.handleEvent({
      hookEventName: 'PreToolUse',
      conversationId: 'conv-1',
      toolCall: {
        name: 'update_steps',
        args: {
          steps: [
            { title: '搭建架构', status: 'done' },
            { title: '实现动画', status: 'in_progress' },
            { title: '回归测试', status: 'pending' }
          ]
        }
      }
    });
    coord.handleEvent({
      hookEventName: 'PreToolUse',
      conversationId: 'conv-1',
      subagentId: 'sub-1',
      toolCall: { name: 'invoke_subagent', args: { Role: '代码调研' } }
    });
    coord.handleEvent({
      hookEventName: 'PreInvocation',
      conversationId: 'conv-2',
      lastUserInput: '修复登录鉴权'
    });

    const snap = coord.getSnapshot();
    assert.equal(snap.isAllIdle, false);
    assert.equal(snap.topTaskCount, 2, 'must count only top-level conversations as main tasks');
    assert.equal(snap.subagentCount, 1);
    assert.equal(snap.groups[0].pet.badge, '#1');
    assert.equal(snap.groups[0].pet.taskNumber, 1);
    assert.equal(snap.groups[0].pet.steps.length, 3);
    assert.equal(snap.groups[0].subagents.length, 1);
    assert.equal(snap.groups[0].subagents[0].badge, '1a');
    assert.equal(snap.groups[0].subagents[0].taskNumber, 1, 'subagent must inherit parent taskNumber for color grouping');
    assert.equal(snap.groups[1].pet.badge, '#2');
    assert.equal(snap.groups[1].pet.taskNumber, 2);
  } finally {
    coord.destroy();
  }
});

test('getTaskPalette assigns distinct retro colors per task and adapts light vs dark bubble UI', () => {
  const homeDmg = getTaskPalette('dmg', 0);
  assert.equal(homeDmg.id, getPalette('dmg').id);

  const bodies = new Set();
  for (let n = 1; n <= TASK_TINTS.length; n++) {
    const pLight = getTaskPalette('dmg', n);
    const pDark = getTaskPalette('dark', n);
    bodies.add(pLight.sprite[3]);
    assert.equal(pLight.sprite[3], pDark.sprite[3], 'sprite body hue stays consistent for same task');
    assert.notEqual(pLight.ui.bg, pDark.ui.bg, 'dark theme uses dark bubble background');
  }
  assert.equal(bodies.size, TASK_TINTS.length, 'each of the 6 parallel task slots must have a unique body color');
});

test('parseMarkdownChecklist parses completed, active, pending, and failed items', () => {
  const md = `
# Plan
- [x] Init repo
- [/] Build sprites
- [ ] Run tests
- [!] Broken check
`;
  const steps = parseMarkdownChecklist(md);
  assert.equal(steps.length, 4);
  assert.deepEqual(steps.map((s) => s.status), ['done', 'in_progress', 'pending', 'failed']);
});

test('computeFormationTargets clusters subagents with parent, steps out alerts, and folds >5 groups into +N', () => {
  const groups = [];
  for (let i = 1; i <= 7; i++) {
    groups.push({
      id: `conv-${i}`,
      taskNumber: i,
      pet: {
        id: `conv-${i}`,
        isHome: false,
        state: i === 2 ? 'alert' : 'dancing'
      },
      subagents: i === 1 ? [{ id: 'sub-1a', state: 'running' }] : []
    });
  }

  const res = computeFormationTargets({
    groups,
    workArea: { width: 1920, height: 1040 },
    scale: 2,
    formation: 'bottom_lineup',
    maxVisibleGroups: 5
  });

  assert.equal(res.overflowGroups.length, 2);
  assert.equal(res.overflowBadge.count, 2);
  assert.ok(res.targets['conv-1']);
  assert.ok(res.targets['sub-1a']);
  assert.equal(res.targets['sub-1a'].isSubagent, true);
  assert.ok(res.targets['sub-1a'].size < res.targets['conv-1'].size, 'subagent must be smaller than top-level pet');
  // Alert task #2 steps upward out of the bottom lineup
  assert.ok(res.targets['conv-2'].y < res.targets['conv-1'].y, 'alert pet must step out of queue');
  // 6th and 7th tasks are folded
  assert.equal(res.targets['conv-6'], undefined);
});

test('computeFormationTargets honors dragged positions anywhere on screen even during active bottom_lineup/right_stack tasks', () => {
  const groups = [
    {
      id: 'conv-1',
      taskNumber: 1,
      pet: { id: 'conv-1', isHome: false, state: 'dancing' },
      subagents: [{ id: 'sub-1a', state: 'running' }]
    },
    {
      id: 'conv-2',
      taskNumber: 2,
      pet: { id: 'conv-2', isHome: false, state: 'thinking' },
      subagents: []
    }
  ];

  const res = computeFormationTargets({
    groups,
    workArea: { width: 1920, height: 1040 },
    scale: 2,
    formation: 'bottom_lineup',
    maxVisibleGroups: 5,
    freePositions: {
      'conv-1': { x: 120, y: 40 }
    }
  });

  // Dragged active task #1 stays at top-left (120, 40) instead of snapping back to taskbar
  assert.equal(res.targets['conv-1'].x, 120);
  assert.equal(res.targets['conv-1'].y, 40);
  // Its subagent follows near (120, 40)
  assert.ok(res.targets['sub-1a'].x > 120 && res.targets['sub-1a'].x < 260);
  assert.ok(res.targets['sub-1a'].y >= 40 && res.targets['sub-1a'].y <= 90);
  // Non-dragged task #2 stays neatly queued at the bottom taskbar
  assert.ok(res.targets['conv-2'].y > 900);
});

test('AntiDisturbController keeps pet solid & directly clickable without Alt (zero hover ghost-fade) and dodges only after lingering', () => {
  const ad = new AntiDisturbController({ lingerThresholdSec: 0.85 });
  const wa = { width: 1920, height: 1040 };

  // 1. Direct hover stays 100% solid & clickable (no ghost fade, no click-through, no Alt needed!)
  const r1 = ad.update({
    dt: 0.1,
    isAllIdle: true,
    mode: 'dodge',
    petX: 1700,
    petY: 940,
    petSize: 96,
    cursor: { x: 1748, y: 988 },
    workArea: wa
  });
  assert.equal(r1.opacity, 1);
  assert.equal(r1.clickThrough, false);
  assert.equal(r1.pinnedByAlt, false);
  assert.equal(r1.stateOverride, null);

  // 2. Lingering nearby >= 0.85s without clicking triggers polite dodge (still full opacity & clickable)
  let rDodge = r1;
  for (let i = 0; i < 10; i++) {
    rDodge = ad.update({
      dt: 0.1,
      isAllIdle: true,
      mode: 'dodge',
      petX: rDodge.x,
      petY: rDodge.y,
      petSize: 96,
      cursor: { x: 1748, y: 988 },
      workArea: wa
    });
  }
  assert.equal(rDodge.stateOverride, 'dodge');
  assert.equal(rDodge.opacity, 1);
  assert.equal(rDodge.clickThrough, false);

  // 3. Mode 'off' never dodges and stays solid & directly clickable
  ad.reset();
  const rOff = ad.update({
    dt: 1.5,
    isAllIdle: true,
    mode: 'off',
    petX: 1700,
    petY: 940,
    petSize: 96,
    cursor: { x: 1748, y: 988 },
    workArea: wa
  });
  assert.equal(rOff.opacity, 1);
  assert.equal(rOff.clickThrough, false);
  assert.equal(rOff.stateOverride, null);
});

test('buildSpriteBuffer produces valid and distinct 48x48 buffers for all 7 characters and states including UglyCat hybrid car ride', () => {
  assert.equal(GRID, 48);
  assert.equal(CHARACTER_IDS.length, 7);

  const states = [
    'idle', 'nap', 'peekaboo', 'listening', 'thinking', 'reading',
    'dancing', 'running', 'chase', 'needs_input', 'error', 'canceled',
    'celebrate', 'dodge', 'edge_peek', 'poke', 'tea'
  ];

  const diffPixels = (a, b) => {
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    return diff;
  };

  for (const ch of CHARACTER_IDS) {
    const buffers = {};
    for (const st of states) {
      const buf = buildSpriteBuffer({
        character: ch,
        state: st,
        frame: 2,
        isSubagent: st === 'running',
        edgeSide: st === 'edge_peek' ? 'right' : null,
        eyeDx: st === 'idle' ? 1 : 0,
        fastTyping: st === 'listening'
      });
      buffers[st] = buf;
      assert.equal(buf.length, GRID * GRID);
      let filled = 0;
      let outline = 0;
      for (let i = 0; i < buf.length; i++) {
        if (buf[i] > 0) filled++;
        if (buf[i] === 1) outline++;
      }
      assert.ok(filled > 60, `${ch}:${st} should render visible pixels (got ${filled})`);
      assert.ok(outline > 20, `${ch}:${st} should have crisp pixel outline (got ${outline})`);
    }
    assert.ok(diffPixels(buffers.error, buffers.needs_input) > 40, `${ch}: error vs needs_input`);
    assert.ok(diffPixels(buffers.error, buffers.celebrate) > 40, `${ch}: error vs celebrate`);
    assert.ok(diffPixels(buffers.idle, buffers.peekaboo) > 100, `${ch}: idle vs peekaboo`);
    assert.ok(diffPixels(buffers.idle, buffers.edge_peek) > 100, `${ch}: idle vs edge_peek`);
  }

  // Verify UglyCat hybrid: V4 blank_sit (idle), V4 loaf_lie (nap), V4 tilt_sit (needs_input), V4 serious_stand (running), and V6 car_ride (poke/celebrate/chase)!
  const uIdle = buildSpriteBuffer({ character: 'uglycat', state: 'idle', frame: 0 });
  const uNap = buildSpriteBuffer({ character: 'uglycat', state: 'nap', frame: 0 });
  const uTilt = buildSpriteBuffer({ character: 'uglycat', state: 'needs_input', frame: 0 });
  const uStand = buildSpriteBuffer({ character: 'uglycat', state: 'running', frame: 0 });
  const uCar = buildSpriteBuffer({ character: 'uglycat', state: 'poke', frame: 0 });
  assert.ok(diffPixels(uIdle, uNap) > 180, 'UglyCat blank_sit and loaf_lie must be distinct poses');
  assert.ok(diffPixels(uIdle, uTilt) > 180, 'UglyCat blank_sit and tilt_sit must be distinct poses');
  assert.ok(diffPixels(uIdle, uStand) > 180, 'UglyCat blank_sit and serious_stand must be distinct poses');
  assert.ok(diffPixels(uIdle, uCar) > 220, 'UglyCat interactive poke/car_ride must be distinct from idle');
  // Car ride must include bright blue steering wheel index 15!
  assert.ok(uCar.includes(15), 'UglyCat car_ride must render bright blue steering wheel (index 15)');
});

test('resolveCharacterForTask & resolvePetPalette support All-Star Mix and Signature vs Retro color modes', () => {
  const mixSettings = { character: 'uglycat', allStarMix: true };
  assert.equal(resolveCharacterForTask(mixSettings, 0), 'uglycat');
  assert.equal(resolveCharacterForTask(mixSettings, 1), 'uglycat');
  const assigned = new Set();
  for (let n = 1; n <= 7; n++) assigned.add(resolveCharacterForTask(mixSettings, n));
  assert.equal(assigned.size, 7, 'All-Star Mix must assign all 7 distinct characters across parallel tasks #1..#7');

  const singleSettings = { character: 'derpfrog', allStarMix: false };
  assert.equal(resolveCharacterForTask(singleSettings, 1), 'derpfrog');
  assert.equal(resolveCharacterForTask(singleSettings, 4), 'derpfrog');

  const base = getPalette('dmg');
  const taskPal = getTaskPalette('dmg', 2);
  const sigPal = resolvePetPalette(base, taskPal, 'uglycat', 'signature');
  const retroPal = resolvePetPalette(base, taskPal, 'uglycat', 'retro');
  assert.equal(sigPal.sprite[15], '#2c7be5', 'Signature color preserves character original colors');
  assert.equal(sigPal.ui.badgeBg, taskPal.ui.badgeBg, 'Signature mode preserves distinct task UI badge color');
  assert.equal(retroPal.sprite[3], taskPal.sprite[3], 'Retro mode applies monochrome/cartridge tint to sprite');
  assert.ok(retroPal.sprite[15], 'Retro mode expands all 15 palette indices');
});

test('D1 Smart Anti-Disturb: isWithinQuietHours and DecisionChaseController suppression', () => {
  // Overnight quiet window 22:00 -> 08:00
  assert.equal(isWithinQuietHours(new Date('2026-01-01T23:30:00'), 22, 8), true);
  assert.equal(isWithinQuietHours(new Date('2026-01-01T07:15:00'), 22, 8), true);
  assert.equal(isWithinQuietHours(new Date('2026-01-01T14:00:00'), 22, 8), false);
  // Daytime quiet window 13:00 -> 15:00
  assert.equal(isWithinQuietHours(new Date('2026-01-01T13:45:00'), 13, 15), true);
  assert.equal(isWithinQuietHours(new Date('2026-01-01T16:00:00'), 13, 15), false);

  // Suppressed decision chase stays stationary while keeping needs_input state
  const chase = new DecisionChaseController({ durationMs: 10000 });
  const rSup = chase.update({
    petId: 't-sup', isNeedsInput: true, triggerToken: 1, nowMs: 1000, dt: 0.1,
    petX: 1600, petY: 900, petSize: 96, cursor: { x: 200, y: 200 },
    workArea: { width: 1920, height: 1040 }, suppressed: true
  });
  assert.equal(rSup.active, false);
  assert.equal(rSup.phase, 'suppressed');
  assert.equal(rSup.x, 1600);
  assert.equal(rSup.stateOverride, 'needs_input');
});

test('C2 Quick Dispatch ls-client sends Connect HTTP+JSON CreateConversation with CSRF header', async () => {
  // 1. Disconnected returns clean helpful error
  const noConn = await createConversation({ address: '', csrfToken: '' }, { prompt: 'hello' });
  assert.equal(noConn.ok, false);
  assert.equal(noConn.reason, 'not_connected');

  // 2. Connected hits mock ConversationService with exact Connect headers & body
  let received = null;
  const mockServer = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      received = {
        method: req.method,
        url: req.url,
        proto: req.headers['connect-protocol-version'],
        csrf: req.headers['x-antigravity-csrf-token'],
        body: JSON.parse(raw)
      };
      const out = JSON.stringify({ conversation: { id: 'conv-new-123', state: { summary: 'Test task' } } });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(out);
    });
  });

  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const { port } = mockServer.address();
  try {
    const res = await createConversation(
      { address: `127.0.0.1:${port}`, csrfToken: 'secret-csrf-xyz', projectId: 'proj-42' },
      { prompt: '帮我跑一下单元测试', model: 'flash' }
    );
    assert.equal(res.ok, true);
    assert.equal(res.conversationId, 'conv-new-123');
    assert.equal(received.method, 'POST');
    assert.equal(received.url, '/product.v1.ConversationService/CreateConversation');
    assert.equal(received.proto, '1');
    assert.equal(received.csrf, 'secret-csrf-xyz');
    assert.equal(received.body.projectId, 'proj-42');
    assert.equal(received.body.prompt[0].text, '帮我跑一下单元测试');
  } finally {
    mockServer.close();
  }
});

test('TaskCoordinator cleanly distinguishes error, needs_input, canceled, and celebrate outcomes', () => {
  const coord = new TaskCoordinator();
  try {
    // 1. ask_question -> needs_input with timestamp
    coord.handleEvent({
      hookEventName: 'PreToolUse',
      conversationId: 'c-decision',
      toolCall: { name: 'ask_question', args: { questions: [{ question: '选A还是B?' }] } }
    });
    let snap = coord.getSnapshot();
    const pDec = snap.groups.find((g) => g.id === 'c-decision').pet;
    assert.equal(pDec.state, 'needs_input');
    assert.equal(pDec.needsInput, true);
    assert.ok(pDec.needsInputAt > 0);

    // 2. Artifact RequestFeedback -> Stop transitions into needs_input instead of celebrate
    coord.handleEvent({
      hookEventName: 'PreToolUse',
      conversationId: 'c-plan',
      toolCall: { name: 'write_file', args: { Path: 'plan.md', ArtifactMetadata: { RequestFeedback: true } } }
    });
    coord.handleEvent({
      hookEventName: 'Stop',
      conversationId: 'c-plan',
      terminationReason: 'NO_TOOL_CALL'
    });
    snap = coord.getSnapshot();
    assert.equal(snap.groups.find((g) => g.id === 'c-plan').pet.state, 'needs_input');

    // 3. MAX_INVOCATIONS Stop -> error (not celebrate!)
    coord.handleEvent({ hookEventName: 'PreInvocation', conversationId: 'c-err' });
    coord.handleEvent({ hookEventName: 'Stop', conversationId: 'c-err', terminationReason: 'MAX_INVOCATIONS' });
    snap = coord.getSnapshot();
    assert.equal(snap.groups.find((g) => g.id === 'c-err').pet.state, 'error');

    // 4. USER_CANCELED Stop -> canceled (not celebrate!)
    coord.handleEvent({ hookEventName: 'PreInvocation', conversationId: 'c-cancel' });
    coord.handleEvent({ hookEventName: 'Stop', conversationId: 'c-cancel', terminationReason: 'USER_CANCELED' });
    snap = coord.getSnapshot();
    assert.equal(snap.groups.find((g) => g.id === 'c-cancel').pet.state, 'canceled');

    // 5. Normal Stop -> celebrate
    coord.handleEvent({ hookEventName: 'PreInvocation', conversationId: 'c-done' });
    coord.handleEvent({ hookEventName: 'Stop', conversationId: 'c-done', terminationReason: 'NO_TOOL_CALL' });
    snap = coord.getSnapshot();
    assert.equal(snap.groups.find((g) => g.id === 'c-done').pet.state, 'celebrate');
  } finally {
    coord.destroy();
  }
});

test('DecisionChaseController chases cursor, waves on arrival, re-chases when moved away, and settles after 10s', () => {
  const chase = new DecisionChaseController({ durationMs: 10000 });
  const wa = { width: 1920, height: 1040 };
  let x = 1600;
  let y = 900;

  // 1. Starts chasing toward distant cursor at (500, 400)
  const r1 = chase.update({
    petId: 't1', isNeedsInput: true, triggerToken: 100, nowMs: 1000, dt: 0.1,
    petX: x, petY: y, petSize: 64, cursor: { x: 500, y: 400 }, workArea: wa
  });
  assert.equal(r1.active, true);
  assert.equal(r1.phase, 'chasing');
  assert.equal(r1.stateOverride, 'chase');
  assert.ok(r1.x < x && r1.y < y, 'pet must move closer to cursor');
  assert.equal(r1.facing, -1, 'pet should face left toward cursor');

  // 2. Simulate running until arrival beside cursor
  let cur = r1;
  let t = 1100;
  for (let i = 0; i < 60 && cur.phase === 'chasing'; i++) {
    t += 100;
    cur = chase.update({
      petId: 't1', isNeedsInput: true, triggerToken: 100, nowMs: t, dt: 0.1,
      petX: cur.x, petY: cur.y, petSize: 64, cursor: { x: 500, y: 400 }, workArea: wa
    });
  }
  assert.equal(cur.phase, 'arrived');
  assert.equal(cur.stateOverride, 'needs_input');
  const distToCursor = Math.hypot((cur.x + 32) - 500, (cur.y + 32) - 400);
  assert.ok(distToCursor >= 45 && distToCursor <= 85, `pet should stop at polite distance beside cursor (got ${distToCursor})`);

  // 3. User moves cursor far away within 10s window -> pet resumes chasing!
  const rRechase = chase.update({
    petId: 't1', isNeedsInput: true, triggerToken: 100, nowMs: t + 200, dt: 0.1,
    petX: cur.x, petY: cur.y, petSize: 64, cursor: { x: 1400, y: 300 }, workArea: wa
  });
  assert.equal(rRechase.active, true);
  assert.equal(rRechase.phase, 'chasing');
  assert.equal(rRechase.stateOverride, 'chase');

  // 4. After 10,000ms elapsed -> politely settles back to queue!
  const rDone = chase.update({
    petId: 't1', isNeedsInput: true, triggerToken: 100, nowMs: 11050, dt: 0.1,
    petX: rRechase.x, petY: rRechase.y, petSize: 64, cursor: { x: 1400, y: 300 }, workArea: wa
  });
  assert.equal(rDone.active, false);
  assert.equal(rDone.phase, 'settled');
});

test('IdleBehaviorController enters nap or peekaboo randomly after 10s idle and snaps to edge_peek near monitor borders', () => {
  const wa = { width: 1920, height: 1040 };

  // 1. Random < 0.45 -> nap after 10s
  const ctrlNap = new IdleBehaviorController({ idleTimeoutMs: 10000, rng: () => 0.2 });
  ctrlNap.markActivity(1000);
  const before = ctrlNap.update({ nowMs: 9500, isAllIdle: true, petX: 900, petY: 960, petSize: 64, workArea: wa });
  assert.equal(before.stateOverride, null, 'must stay awake before 10s');
  const at10s = ctrlNap.update({ nowMs: 11000, isAllIdle: true, petX: 900, petY: 960, petSize: 64, workArea: wa });
  assert.equal(at10s.stateOverride, 'nap');

  // 2. Random >= 0.45 and r2 < 0.45 -> peekaboo (bottom hide) after 10s
  let rollIdx = 0;
  const ctrlPeek = new IdleBehaviorController({ idleTimeoutMs: 10000, rng: () => (rollIdx++ === 0 ? 0.6 : 0.2) });
  ctrlPeek.markActivity(1000);
  const peekRes = ctrlPeek.update({ nowMs: 11200, isAllIdle: true, petX: 900, petY: 960, petSize: 64, workArea: wa });
  assert.equal(peekRes.stateOverride, 'peekaboo');
  assert.equal(peekRes.targetY, wa.height - 64);

  // 2b. Random >= 0.45 and r2 >= 0.45 -> side edge_peek even when antiDisturb is 'off'!
  let rollIdx2 = 0;
  const ctrlSide = new IdleBehaviorController({ idleTimeoutMs: 10000, rng: () => (rollIdx2++ === 0 ? 0.6 : 0.7) });
  ctrlSide.markActivity(1000);
  const sideRes = ctrlSide.update({ nowMs: 11200, isAllIdle: true, petX: 1200, petY: 600, petSize: 120, workArea: { width: 1536, height: 824 } });
  assert.equal(sideRes.stateOverride, 'edge_peek');
  assert.equal(sideRes.edgeSide, 'right');

  // 2c. Dragging a 2.5x (120px) pet visually close to the edge (34px away) snaps cleanly into edge_peek!
  const nearRightLarge = ctrlNap.update({ nowMs: 2000, isAllIdle: true, petX: 1382, petY: 500, petSize: 120, workArea: { width: 1536, height: 824 } });
  assert.equal(nearRightLarge.stateOverride, 'edge_peek');
  assert.equal(nearRightLarge.edgeSide, 'right');

  // Wakes up immediately when typing or task starts
  const woke = ctrlPeek.update({ nowMs: 11300, isAllIdle: true, typingActive: true, petX: 900, petY: 960, petSize: 64, workArea: wa });
  assert.equal(woke.stateOverride, null);
  assert.equal(woke.restMode, 'active');

  // 3. Proximity to left or right screen border enters edge_peek immediately
  const nearRight = ctrlNap.update({ nowMs: 2000, isAllIdle: true, petX: 1845, petY: 700, petSize: 64, workArea: wa });
  assert.equal(nearRight.stateOverride, 'edge_peek');
  assert.equal(nearRight.edgeSide, 'right');
  assert.equal(nearRight.targetX, wa.width - 64);

  const nearLeft = ctrlNap.update({ nowMs: 2000, isAllIdle: true, petX: 12, petY: 700, petSize: 64, workArea: wa });
  assert.equal(nearLeft.stateOverride, 'edge_peek');
  assert.equal(nearLeft.edgeSide, 'left');
  assert.equal(nearLeft.targetX, 0);

  // 4. Compact postures shrink interactive hit-box to reduce screen occupancy
  const fullRect = getVisibleHitRect({ x: 900, y: 960, size: 64 }, 'idle', null);
  const peekRect = getVisibleHitRect({ x: 900, y: 976, size: 64 }, 'peekaboo', null);
  const edgeRect = getVisibleHitRect({ x: 1856, y: 700, size: 64 }, 'edge_peek', 'right');
  assert.ok(peekRect.h < fullRect.h * 0.55, 'peekaboo hit-box height should be compact');
  assert.ok(edgeRect.w < fullRect.w * 0.65, 'edge_peek hit-box width should be compact');
});

test('End-to-end HTTP server + hook-bridge.mjs fast non-blocking PreToolUse roundtrip', async () => {
  const fs = require('node:fs');
  const { getBridgeFilePath } = require('../src/main/http-server');
  const bridgeFile = getBridgeFilePath();
  const prevBridge = fs.existsSync(bridgeFile) ? fs.readFileSync(bridgeFile, 'utf8') : null;

  const testPort = 47991;
  const coord = new TaskCoordinator();
  const server = new LocalHttpServer({ port: testPort, coordinator: coord });
  await server.start();

  try {
    // Verify health endpoint
    const health = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${testPort}/health`, (res) => {
        let b = '';
        res.on('data', (c) => { b += c; });
        res.on('end', () => resolve(JSON.parse(b)));
      }).on('error', reject);
    });
    assert.equal(health.ok, true);
    assert.equal(health.app, 'ag-pixel-pet');

    // Run real hook-bridge.mjs script with PreToolUse update_steps payload
    const bridgePath = path.resolve(__dirname, '../plugin/scripts/hook-bridge.mjs');
    const started = Date.now();
    const out = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [bridgePath], { stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '';
      child.stdout.on('data', (c) => { stdout += c.toString(); });
      child.on('error', reject);
      child.on('close', () => resolve(stdout.trim()));
      child.stdin.write(JSON.stringify({
        hookEventName: 'PreToolUse',
        conversationId: 'e2e-conv',
        lastUserInput: '端到端验证',
        toolCall: {
          name: 'update_steps',
          args: { steps: [{ title: '检查连接', status: 'in_progress' }] }
        }
      }));
      child.stdin.end();
    });
    const elapsedMs = Date.now() - started;

    assert.equal(out, '{"decision":"allow"}');
    assert.ok(elapsedMs < 1500, `hook-bridge must finish quickly (took ${elapsedMs}ms)`);

    const snap = coord.getSnapshot();
    assert.equal(snap.topTaskCount, 1);
    assert.equal(snap.groups[0].pet.steps[0].title, '检查连接');
  } finally {
    server.stop();
    coord.destroy();
    if (prevBridge !== null) fs.writeFileSync(bridgeFile, prevBridge, 'utf8');
    else if (fs.existsSync(bridgeFile)) fs.unlinkSync(bridgeFile);
  }
});

test('Overlay browser scripts and overlay.js boot & draw pixels cleanly in shared global window scope', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const rendererDir = path.resolve(__dirname, '../src/renderer');
  const html = fs.readFileSync(path.join(rendererDir, 'overlay.html'), 'utf8');
  const scriptSrcs = [];
  const re = /<script\s+src="([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    scriptSrcs.push(m[1]);
  }
  assert.ok(scriptSrcs.length >= 9, 'overlay.html should load all renderer scripts including overlay.js');

  let drawCalls = 0;
  let reportedRects = null;
  let rafCb = null;
  const fakeCtx = {
    setTransform() {}, clearRect() {}, save() {}, restore() {},
    fillRect() { drawCalls++; },
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, setLineDash() {},
    measureText() { return { width: 20 }; }, fillText() {}
  };
  const mkEl = () => ({
    style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {} },
    dataset: {},
    addEventListener() {},
    setPointerCapture() {},
    releasePointerCapture() {},
    appendChild() {},
    remove() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 30 }; },
    querySelectorAll() { return []; },
    getContext() { return fakeCtx; }
  });
  const els = {
    canvas: mkEl(),
    'ui-layer': mkEl(),
    'drag-shield': mkEl(),
    'boss-pip': mkEl(),
    'boss-dot': mkEl(),
    'boss-label': mkEl()
  };

  const ctx = vm.createContext({
    console, Math, Date, Uint8Array, Map, Set, Number, String, Boolean, Array, Object,
    AudioContext: undefined,
    innerWidth: 1920,
    innerHeight: 1040,
    devicePixelRatio: 1,
    performance: { now: () => 1000 },
    requestAnimationFrame: (cb) => { rafCb = cb; },
    addEventListener() {},
    document: {
      getElementById: (id) => els[id] || mkEl(),
      createElement: () => mkEl(),
      documentElement: mkEl(),
      body: mkEl()
    },
    agPetApi: {
      reportHitRects(r) { reportedRects = r; },
      setDragging() {}, focusAntigravity() {}, openContextMenu() {},
      openQuickDispatch() {}, saveFreePosition() {}, updateSettings() {},
      onWorkArea() {}, onSettings() {}, onSnapshot() {}, onTelemetry() {}, onCue() {},
      getInitialState: () => Promise.resolve({
        workArea: { width: 1920, height: 1040 },
        settings: {
          character: 'uglycat', colorMode: 'signature', palette: 'dmg', scale: 2,
          formation: 'bottom_lineup', antiDisturb: 'hybrid', bossMode: false, visible: true
        },
        freePositions: { __home__: { x: 1200, y: 540 } },
        snapshot: {
          isAllIdle: true, topTaskCount: 0, subagentCount: 0,
          groups: [{ id: '__home__', taskNumber: 0, pet: { id: '__home__', isHome: true, taskNumber: 0, state: 'idle' }, subagents: [] }]
        }
      })
    }
  });
  ctx.window = ctx;

  for (const rel of scriptSrcs) {
    const fullPath = path.resolve(rendererDir, rel);
    const code = fs.readFileSync(fullPath, 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }

  // Let getInitialState().then(...) resolve & schedule first tick
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(typeof rafCb === 'function', 'overlay.js must schedule requestAnimationFrame tick');
  rafCb(1016);

  assert.equal(ctx.window.AgSprites.GRID, 48);
  assert.ok(drawCalls > 200, `overlay.js tick must draw 48x48 sprite pixels (got ${drawCalls} fillRect calls)`);
  assert.ok(Array.isArray(reportedRects) && reportedRects.length === 1, 'overlay.js must report pet interactive hitbox');
});

test('Overlay preserves exact pet position with zero teleport when transitioning Idle -> Task -> Idle (even with stale task freePositions)', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const rendererDir = path.resolve(__dirname, '../src/renderer');
  const html = fs.readFileSync(path.join(rendererDir, 'overlay.html'), 'utf8');
  const scriptSrcs = [];
  const re = /<script\s+src="([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) scriptSrcs.push(m[1]);

  let snapshotCb = null;
  let rafCb = null;
  const savedPositions = {};
  let reportedRects = [];
  const fakeCtx = {
    setTransform() {}, clearRect() {}, save() {}, restore() {}, fillRect() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, setLineDash() {},
    measureText() { return { width: 20 }; }, fillText() {}
  };
  const mkEl = () => ({
    style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} },
    dataset: {}, addEventListener() {}, setPointerCapture() {}, releasePointerCapture() {},
    appendChild() {}, remove() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 30 }; },
    querySelectorAll() { return []; }, getContext() { return fakeCtx; }
  });
  const els = { canvas: mkEl(), 'ui-layer': mkEl(), 'drag-shield': mkEl(), 'boss-pip': mkEl(), 'boss-dot': mkEl(), 'boss-label': mkEl() };

  const ctx = vm.createContext({
    console, Math, Date, Uint8Array, Map, Set, Number, String, Boolean, Array, Object,
    AudioContext: undefined, innerWidth: 1536, innerHeight: 824, devicePixelRatio: 1,
    performance: { now: () => 1000 },
    requestAnimationFrame: (cb) => { rafCb = cb; },
    addEventListener() {},
    document: { getElementById: (id) => els[id] || mkEl(), createElement: () => mkEl(), documentElement: mkEl(), body: mkEl() },
    agPetApi: {
      reportHitRects(r) { reportedRects = r; },
      setDragging() {}, focusAntigravity() {}, openContextMenu() {}, openQuickDispatch() {}, updateSettings() {},
      saveFreePosition(id, pos) { savedPositions[id] = pos; },
      onWorkArea() {}, onSettings() {}, onTelemetry() {}, onCue() {},
      onSnapshot(cb) { snapshotCb = cb; },
      getInitialState: () => Promise.resolve({
        workArea: { width: 1536, height: 824 },
        settings: {
          character: 'derpfrog', colorMode: 'signature', palette: 'dmg', scale: 2,
          formation: 'bottom_lineup', antiDisturb: 'off', bossMode: false, visible: true
        },
        // Home is at (320, 410), while conv-1 has a STALE old coordinate (1380, 120)!
        freePositions: { __home__: { x: 320, y: 410 }, 'conv-1': { x: 1380, y: 120 } },
        snapshot: {
          isAllIdle: true, topTaskCount: 0, subagentCount: 0,
          groups: [{ id: '__home__', taskNumber: 0, pet: { id: '__home__', isHome: true, taskNumber: 0, state: 'idle' }, subagents: [] }]
        }
      })
    }
  });
  ctx.window = ctx;

  for (const rel of scriptSrcs) {
    vm.runInContext(fs.readFileSync(path.resolve(rendererDir, rel), 'utf8'), ctx, { filename: rel });
  }
  await new Promise((r) => setTimeout(r, 20));
  rafCb(1016); // Frame 1: idle pet positioned at (320, 410)

  // Task conv-1 starts -> must stay right at (320, 410) instead of teleporting to stale (1380, 120)!
  snapshotCb({
    isAllIdle: false, topTaskCount: 1, subagentCount: 0, lastUpdatedId: 'conv-1',
    groups: [{
      id: 'conv-1', taskNumber: 1,
      pet: { id: 'conv-1', isHome: false, isSubagent: false, taskNumber: 1, badge: '#1', state: 'running', steps: [] },
      subagents: []
    }]
  });
  rafCb(1032);
  assert.equal(savedPositions['conv-1'], undefined, 'auto-inheriting idle spot must NOT pollute persistent task freePositions');
  assert.ok(Math.abs(reportedRects[0].x - (320 - 4 - 6)) <= 1, `pet hitbox X must stay at 320 (got ${reportedRects[0].x})`);
  assert.ok(Math.abs(reportedRects[0].y - (410 - 18 - 6)) <= 1, `pet hitbox Y must stay at 410 (got ${reportedRects[0].y})`);

  // Task conv-1 finishes -> idle __home__ returns right at (320, 410) with zero teleport!
  snapshotCb({
    isAllIdle: true, topTaskCount: 0, subagentCount: 0,
    groups: [{ id: '__home__', taskNumber: 0, pet: { id: '__home__', isHome: true, taskNumber: 0, state: 'idle' }, subagents: [] }]
  });
  rafCb(1048);
  assert.equal(savedPositions['__home__'].x, 320, 'returning to idle must keep exact live task X');
  assert.equal(savedPositions['__home__'].y, 410, 'returning to idle must keep exact live task Y');
});

test('computeFormationTargets guarantees zero bounding-box overlap when multiple tasks share duplicate saved freePositions', () => {
  const workArea = { width: 1536, height: 824 };
  const groups = [1, 2, 3].map((n) => ({
    id: `conv-${n}`,
    taskNumber: n,
    pet: { id: `conv-${n}`, isHome: false, isSubagent: false, taskNumber: n, badge: `#${n}`, state: 'running' },
    subagents: n === 1 ? [{ id: 'sub-1a', parentId: 'conv-1', isSubagent: true, taskNumber: 1, badge: '1a', state: 'dancing' }] : []
  }));
  const duplicateSaved = {
    'conv-1': { x: 1416, y: 553 },
    'conv-2': { x: 1416, y: 553 },
    'conv-3': { x: 1416, y: 553 },
    'sub-1a': { x: 1416, y: 553 }
  };

  for (const formation of ['free_scatter', 'bottom_lineup', 'right_stack']) {
    const res = computeFormationTargets({
      groups,
      workArea,
      scale: 2.5, // 120px large sprites
      formation,
      maxVisibleGroups: 5,
      freePositions: duplicateSaved
    });
    const list = Object.entries(res.targets);
    assert.equal(list.length, 4, `${formation}: all 4 pets must have targets`);
    for (let i = 0; i < list.length; i++) {
      const [idA, a] = list[i];
      assert.ok(a.x >= 0 && a.x + a.size <= workArea.width, `${formation}: ${idA} X within workArea`);
      assert.ok(a.y >= 0 && a.y + a.size <= workArea.height, `${formation}: ${idA} Y within workArea`);
      for (let j = i + 1; j < list.length; j++) {
        const [idB, b] = list[j];
        const overlapX = a.x < b.x + b.size && b.x < a.x + a.size;
        const overlapY = a.y < b.y + b.size && b.y < a.y + a.size;
        assert.ok(!(overlapX && overlapY), `${formation}: ${idA} (${a.x},${a.y}) and ${idB} (${b.x},${b.y}) must NOT overlap`);
      }
    }
  }
});

test('Active running task pet can be freely dragged to any screen location and persists position cleanly', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const rendererDir = path.resolve(__dirname, '../src/renderer');
  const html = fs.readFileSync(path.join(rendererDir, 'overlay.html'), 'utf8');
  const scriptSrcs = [];
  const re = /<script\s+src="([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) scriptSrcs.push(m[1]);

  let rafCb = null;
  let telemetryCb = null;
  const winListeners = {};
  const draggingCalls = [];
  const savedPositions = {};
  let reportedRects = [];
  const bodyClasses = new Set();

  const fakeCtx = {
    setTransform() {}, clearRect() {}, save() {}, restore() {}, fillRect() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, setLineDash() {},
    measureText() { return { width: 20 }; }, fillText() {}
  };
  const mkEl = (isBody = false) => ({
    style: { setProperty() {} },
    classList: {
      add(c) { if (isBody) bodyClasses.add(c); },
      remove(c) { if (isBody) bodyClasses.delete(c); },
      toggle() {}
    },
    dataset: {},
    addEventListener() {},
    setPointerCapture() {},
    releasePointerCapture() {},
    appendChild() {},
    remove() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 30 }; },
    querySelectorAll() { return []; },
    getContext() { return fakeCtx; }
  });
  const bodyEl = mkEl(true);
  const els = { canvas: mkEl(), 'ui-layer': mkEl(), 'drag-shield': mkEl(), 'boss-pip': mkEl(), 'boss-dot': mkEl(), 'boss-label': mkEl() };

  let nowPerf = 1000;
  const ctx = vm.createContext({
    console, Math, Date, Uint8Array, Map, Set, Number, String, Boolean, Array, Object,
    PointerEvent: function PointerEvent() {},
    AudioContext: undefined, innerWidth: 1536, innerHeight: 824, devicePixelRatio: 1,
    performance: { now: () => nowPerf },
    requestAnimationFrame: (cb) => { rafCb = cb; },
    addEventListener(type, fn) {
      if (!winListeners[type]) winListeners[type] = [];
      winListeners[type].push(fn);
    },
    document: { getElementById: (id) => els[id] || mkEl(), createElement: () => mkEl(), documentElement: mkEl(), body: bodyEl },
    agPetApi: {
      reportHitRects(r) { reportedRects = r; },
      setDragging(v) { draggingCalls.push(v); },
      focusAntigravity() {}, openContextMenu() {}, openQuickDispatch() {}, updateSettings() {},
      saveFreePosition(id, pos) { savedPositions[id] = pos; },
      onWorkArea() {}, onSettings() {}, onSnapshot() {}, onCue() {},
      onTelemetry(cb) { telemetryCb = cb; },
      getInitialState: () => Promise.resolve({
        workArea: { width: 1536, height: 824 },
        settings: {
          character: 'uglycat', colorMode: 'signature', palette: 'dmg', scale: 2.5,
          formation: 'bottom_lineup', antiDisturb: 'dodge', bossMode: false, visible: true
        },
        freePositions: {},
        snapshot: {
          isAllIdle: false, topTaskCount: 2, subagentCount: 0, lastUpdatedId: 'task-1',
          groups: [
            { id: 'task-1', taskNumber: 1, pet: { id: 'task-1', isHome: false, isSubagent: false, taskNumber: 1, badge: '#1', state: 'running', steps: [] }, subagents: [] },
            { id: 'task-2', taskNumber: 2, pet: { id: 'task-2', isHome: false, isSubagent: false, taskNumber: 2, badge: '#2', state: 'dancing', steps: [] }, subagents: [] }
          ]
        }
      })
    }
  });
  ctx.window = ctx;

  for (const rel of scriptSrcs) {
    vm.runInContext(fs.readFileSync(path.resolve(rendererDir, rel), 'utf8'), ctx, { filename: rel });
  }
  await new Promise((r) => setTimeout(r, 20));
  rafCb(1016); // Spawn task-1 and task-2 in bottom_lineup

  // Hit-box 0 corresponds to task-1 (top-level #1)
  const pet1Rect = reportedRects[0];
  const startX = pet1Rect.x + 60;
  const startY = pet1Rect.y + 60;
  const emptyTarget = { closest: () => null };

  // 1. Pointer down on active task #1 -> activates #drag-shield & setDragging(true)
  for (const fn of winListeners.pointerdown || []) {
    fn({ button: 0, pointerId: 1, clientX: startX, clientY: startY, target: emptyTarget });
  }
  assert.equal(bodyClasses.has('dragging'), true, 'pointerdown on active pet must activate drag-shield class');
  assert.deepEqual(draggingCalls, [true]);

  // 2. Drag smoothly across screen to (420, 210)
  nowPerf = 1040;
  for (const fn of winListeners.pointermove || []) {
    fn({ buttons: 1, pointerId: 1, clientX: 420, clientY: 210, target: emptyTarget });
  }
  rafCb(1040);

  // 3. Also test OS telemetry fallback if pointermove paused while dragging to (500, 240)
  nowPerf = 1120;
  telemetryCb({ cursor: { x: 500, y: 240 }, lmbDown: true, fgAntigravity: false, typingActive: false, typingRate: 0, fullscreen: false });
  rafCb(1120);

  // 4. Pointer up -> finishes drag, disables drag-shield, persists new coordinate!
  for (const fn of winListeners.pointerup || []) {
    fn({ pointerId: 1, clientX: 500, clientY: 240, target: emptyTarget });
  }
  assert.equal(bodyClasses.has('dragging'), false, 'pointerup must deactivate drag-shield');
  assert.deepEqual(draggingCalls, [true, false]);
  assert.ok(savedPositions['task-1'], 'dragged active task must persist its custom position');
  const savedX = savedPositions['task-1'].x;
  const savedY = savedPositions['task-1'].y;

  // 5. Subsequent animation frames must keep task-1 right at its dragged spot (never snap back to queue!)
  for (let t = 1136; t <= 1300; t += 16) rafCb(t);
  assert.ok(Math.abs(reportedRects[0].x - (savedX - 4 - 6)) <= 2, `task-1 must stay at dragged X=${savedX} (got hitbox ${reportedRects[0].x})`);
  assert.ok(Math.abs(reportedRects[0].y - (savedY - 18 - 6)) <= 2, `task-1 must stay at dragged Y=${savedY} (got hitbox ${reportedRects[0].y})`);

  // 6. Dragging task-2 directly by its .pixel-bubble (non-button header) also moves & persists task-2!
  const bubbleTarget = {
    closest: (sel) => (sel === '.pixel-bubble' ? { dataset: { petId: 'task-2' } } : null)
  };
  nowPerf = 1320;
  for (const fn of winListeners.pointerdown || []) {
    fn({ button: 0, pointerId: 2, clientX: 1200, clientY: 640, target: bubbleTarget });
  }
  nowPerf = 1360;
  for (const fn of winListeners.pointermove || []) {
    fn({ buttons: 1, pointerId: 2, clientX: 800, clientY: 320, target: bubbleTarget });
  }
  for (const fn of winListeners.pointerup || []) {
    fn({ pointerId: 2, clientX: 800, clientY: 320, target: bubbleTarget });
  }
  assert.ok(savedPositions['task-2'], 'dragging active task by its bubble must also persist position');
});

test('Stage FX engine drives sequenced exit (celebrate leap + Bayer pixel dissolve) and delayed bounce entrance', () => {
  // 1. Celebrate exit choreography: anticipation crouch -> upward leap -> Bayer dissolve -> done
  const ghost = createExitGhost({ id: 't2', x: 900, y: 600, size: 96, character: 'derpfrog', taskNumber: 2 }, 'celebrate_exit', 1000);
  const fStart = sampleExitFrame(ghost, 1080);
  assert.equal(fStart.done, false);
  assert.ok(fStart.scaleX > 1.0 && fStart.scaleY < 1.0, 'early exit must crouch (squash) in anticipation');
  assert.equal(fStart.dissolve, 0);

  const fMid = sampleExitFrame(ghost, 1460);
  assert.equal(fMid.done, false);
  assert.ok(fMid.offsetY < -25, `mid exit must leap upward (got offsetY=${fMid.offsetY})`);
  assert.ok(fMid.dissolve > 0.2 && fMid.dissolve < 1, `mid exit must Bayer-dissolve (got ${fMid.dissolve})`);

  const fEnd = sampleExitFrame(ghost, 1750);
  assert.equal(fEnd.done, true);

  // 2. Canceled exit & subagent arc-merge exit
  const cancelGhost = createExitGhost({ id: 't3', x: 400, y: 500, size: 96, character: 'ferris' }, 'canceled_exit', 2000);
  const fCan = sampleExitFrame(cancelGhost, 2300);
  assert.ok(fCan.offsetY > 0 && fCan.dissolve > 0, 'canceled exit must sink gently and dissolve');

  const subGhost = createExitGhost({ id: 'sub-1a', x: 520, y: 500, size: 68, isSubagent: true, parentId: 't1' }, 'subagent_merge', 2000);
  const fSub = sampleExitFrame(subGhost, 2240, { x: 400, y: 500 });
  assert.ok(fSub.x < 520 && fSub.offsetY < -10, 'subagent merge exit must arc-hop toward parent');

  // 3. Delayed drop_in entrance: stays hidden during delayMs, drops from above, lands with squash bounce + justLanded
  const enter = createEnterAnim('drop_in', 1000, { delayMs: 380, durationMs: 520 });
  const eWait = sampleEnterFrame(enter, 1200);
  assert.equal(eWait.visible, false, 'returning default pet must stay hidden while retiring pet exits first');
  assert.equal(eWait.done, false);

  const eAir = sampleEnterFrame(enter, 1460);
  assert.equal(eAir.visible, true);
  assert.equal(eAir.justAppeared, true);
  assert.ok(eAir.offsetY < -15, `entering pet must drop from above (got ${eAir.offsetY})`);

  const eLand = sampleEnterFrame(enter, 1690);
  assert.equal(eLand.justLanded, true, 'crossing landing phase must trigger landing dust cue once');
  assert.ok(eLand.scaleX > 1.0 && eLand.scaleY < 1.0, 'landing phase must squash-bounce');

  const eDone = sampleEnterFrame(enter, 2000);
  assert.equal(eDone.done, true);
  assert.equal(eDone.scaleX, 1);
  assert.equal(eDone.scaleY, 1);

  // 4. renderSpriteToContext honors Bayer dissolve & transform cleanly
  const buf = buildSpriteBuffer({ character: 'uglycat', state: 'celebrate', frame: 0 });
  const pal = getPalette('dmg');
  let fullCount = 0;
  let halfCount = 0;
  let zeroCount = 0;
  const counterCtx = (fn) => ({ save() {}, restore() {}, fillRect: fn });
  renderSpriteToContext(counterCtx(() => fullCount++), buf, 100, 100, 2, pal, 1, { scaleX: 1, scaleY: 1, offsetY: 0, dissolve: 0 });
  renderSpriteToContext(counterCtx(() => halfCount++), buf, 100, 100, 2, pal, 1, { scaleX: 1.1, scaleY: 0.9, offsetY: -10, dissolve: 0.5 });
  renderSpriteToContext(counterCtx(() => zeroCount++), buf, 100, 100, 2, pal, 1, { scaleX: 0.5, scaleY: 0.5, offsetY: -40, dissolve: 1.0 });
  assert.ok(fullCount > 200);
  assert.ok(halfCount > 50 && halfCount < fullCount * 0.7, `50% Bayer dissolve should draw ~half pixels (full=${fullCount}, half=${halfCount})`);
  assert.equal(zeroCount, 0, '100% dissolve should draw zero pixels');
});

test('Overlay sequences last-task exit animation BEFORE default home pet entrance (smooth multi-pet handoff)', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const rendererDir = path.resolve(__dirname, '../src/renderer');
  const html = fs.readFileSync(path.join(rendererDir, 'overlay.html'), 'utf8');
  const scriptSrcs = [];
  const re = /<script\s+src="([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) scriptSrcs.push(m[1]);

  let snapshotCb = null;
  let rafCb = null;
  let reportedRects = [];
  let frameFillCalls = 0;
  const fakeCtx = {
    setTransform() {}, clearRect() { frameFillCalls = 0; }, save() {}, restore() {},
    fillRect() { frameFillCalls++; },
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, setLineDash() {},
    measureText() { return { width: 20 }; }, fillText() {}
  };
  const mkEl = () => ({
    style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} },
    dataset: {}, addEventListener() {}, setPointerCapture() {}, releasePointerCapture() {},
    appendChild() {}, remove() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 30 }; },
    querySelectorAll() { return []; }, getContext() { return fakeCtx; }
  });
  const els = { canvas: mkEl(), 'ui-layer': mkEl(), 'drag-shield': mkEl(), 'boss-pip': mkEl(), 'boss-dot': mkEl(), 'boss-label': mkEl() };

  const ctx = vm.createContext({
    console, Math, Date, Uint8Array, Map, Set, Number, String, Boolean, Array, Object,
    AudioContext: undefined, innerWidth: 1536, innerHeight: 824, devicePixelRatio: 1,
    performance: { now: () => 1000 },
    requestAnimationFrame: (cb) => { rafCb = cb; },
    addEventListener() {},
    document: { getElementById: (id) => els[id] || mkEl(), createElement: () => mkEl(), documentElement: mkEl(), body: mkEl() },
    agPetApi: {
      reportHitRects(r) { reportedRects = r; },
      setDragging() {}, focusAntigravity() {}, openContextMenu() {}, openQuickDispatch() {}, updateSettings() {}, saveFreePosition() {},
      onWorkArea() {}, onSettings() {}, onTelemetry() {}, onCue() {},
      onSnapshot(cb) { snapshotCb = cb; },
      getInitialState: () => Promise.resolve({
        workArea: { width: 1536, height: 824 },
        settings: {
          character: 'uglycat', allStarMix: true, colorMode: 'signature', palette: 'dmg', scale: 2,
          formation: 'bottom_lineup', antiDisturb: 'off', bossMode: false, visible: true
        },
        freePositions: {},
        snapshot: {
          isAllIdle: false, topTaskCount: 1, subagentCount: 0, lastUpdatedId: 'task-2',
          groups: [{
            id: 'task-2', taskNumber: 2, // DerpFrog (different from default UglyCat!)
            pet: { id: 'task-2', isHome: false, isSubagent: false, taskNumber: 2, badge: '#2', state: 'celebrate', steps: [] },
            subagents: []
          }]
        }
      })
    }
  });
  ctx.window = ctx;

  for (const rel of scriptSrcs) {
    vm.runInContext(fs.readFileSync(path.resolve(rendererDir, rel), 'utf8'), ctx, { filename: rel });
  }
  await new Promise((r) => setTimeout(r, 20));
  rafCb(1016); // Task #2 (DerpFrog) active and celebrating
  assert.equal(reportedRects.length, 2, 'active task pet + compact bubble hit rects reported');

  // Task #2 finishes -> snapshot switches back to default __home__ (UglyCat)
  snapshotCb({
    isAllIdle: true, topTaskCount: 0, subagentCount: 0,
    groups: [{ id: '__home__', taskNumber: 0, pet: { id: '__home__', isHome: true, taskNumber: 0, state: 'idle' }, subagents: [] }]
  });

  // Immediately after handoff (+120ms): DerpFrog exit ghost IS drawing pixels while UglyCat waits in the wings!
  rafCb(1136);
  assert.equal(reportedRects.length, 0, 'default __home__ pet must wait briefly while retiring task pet plays exit animation');
  assert.ok(frameFillCalls > 200, `retiring task pet exit ghost must still render pixels on screen (got ${frameFillCalls})`);

  // After handoff delay (+460ms from 1136 -> 1600ms): UglyCat drops in cleanly and becomes interactive!
  rafCb(1600);
  assert.equal(reportedRects.length, 1, 'default __home__ pet must enter cleanly after exit curtain-call delay');
  assert.ok(frameFillCalls > 200, 'entering default pet must draw pixels during drop-in bounce');
});
