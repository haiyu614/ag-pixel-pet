'use strict';

(function () {
  let settings = {};
  let snapshot = { topTaskCount: 0, subagentCount: 0, groups: [] };
  let simTypingOn = false;
  let simFastTypingOn = false;
  let simPlanStepIdx = 0;
  let simParallelCounter = 1;
  let simSubCounter = 0;
  let simAnimToggle = 0;
  let simRestToggle = 0;

  const SAMPLE_STEPS = [
    '分析需求与梳理架构',
    '绘制 48×48 高清像素角色与动画',
    '实现全明星并行编队与智能防打扰',
    '接入 Antigravity Hook 与双击快捷派活',
    '运行端到端测试并发布更新'
  ];

  function renderState() {
    document.getElementById('stat-top').textContent = String(snapshot.topTaskCount || 0);
    document.getElementById('stat-sub').textContent = String(snapshot.subagentCount || 0);

    const visBtn = document.getElementById('btn-toggle-vis');
    visBtn.textContent = settings.visible === false ? '显示' : '隐藏';

    document.querySelectorAll('[data-character]').forEach((b) => {
      b.classList.toggle('active', b.dataset.character === (settings.character || 'uglycat'));
    });
    document.querySelectorAll('[data-colormode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.colormode === (settings.colorMode || 'signature'));
    });
    document.querySelectorAll('[data-palette]').forEach((b) => {
      b.classList.toggle('active', b.dataset.palette === settings.palette);
    });
    document.querySelectorAll('[data-formation]').forEach((b) => {
      b.classList.toggle('active', b.dataset.formation === settings.formation);
    });
    document.querySelectorAll('[data-antidisturb]').forEach((b) => {
      b.classList.toggle('active', b.dataset.antidisturb === settings.antiDisturb);
    });
    document.querySelectorAll('[data-scale]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.scale) === Number(settings.scale));
    });

    document.getElementById('chk-allstar').checked = settings.allStarMix !== false;
    document.getElementById('chk-boss').checked = Boolean(settings.bossMode);
    document.getElementById('chk-focus-suppress').checked = settings.suppressWhenFocused !== false;
    document.getElementById('chk-quiet-hours').checked = Boolean(settings.quietHoursEnabled);
    document.getElementById('chk-typing').checked = settings.typingSensor !== false;
    document.getElementById('chk-sound').checked = Boolean(settings.soundEnabled);
  }

  function buildStepsPayload(activeIdx) {
    return SAMPLE_STEPS.map((title, idx) => ({
      title,
      status: idx < activeIdx ? 'done' : idx === activeIdx ? 'in_progress' : 'pending'
    }));
  }

  // Settings controls
  document.querySelectorAll('[data-character]').forEach((b) => {
    b.addEventListener('click', () => window.agPetApi.updateSettings({ character: b.dataset.character }));
  });
  document.querySelectorAll('[data-colormode]').forEach((b) => {
    b.addEventListener('click', () => window.agPetApi.updateSettings({ colorMode: b.dataset.colormode }));
  });
  document.querySelectorAll('[data-palette]').forEach((b) => {
    b.addEventListener('click', () => window.agPetApi.updateSettings({ palette: b.dataset.palette }));
  });
  document.querySelectorAll('[data-formation]').forEach((b) => {
    b.addEventListener('click', () => window.agPetApi.updateSettings({ formation: b.dataset.formation }));
  });
  document.querySelectorAll('[data-antidisturb]').forEach((b) => {
    b.addEventListener('click', () => window.agPetApi.updateSettings({ antiDisturb: b.dataset.antidisturb }));
  });
  document.querySelectorAll('[data-scale]').forEach((b) => {
    b.addEventListener('click', () => window.agPetApi.updateSettings({ scale: Number(b.dataset.scale) }));
  });
  document.getElementById('chk-allstar').addEventListener('change', (e) => {
    window.agPetApi.updateSettings({ allStarMix: e.target.checked });
  });
  document.getElementById('chk-boss').addEventListener('change', (e) => {
    window.agPetApi.updateSettings({ bossMode: e.target.checked });
  });
  document.getElementById('chk-focus-suppress').addEventListener('change', (e) => {
    window.agPetApi.updateSettings({ suppressWhenFocused: e.target.checked });
  });
  document.getElementById('chk-quiet-hours').addEventListener('change', (e) => {
    window.agPetApi.updateSettings({ quietHoursEnabled: e.target.checked });
  });
  document.getElementById('chk-typing').addEventListener('change', (e) => {
    window.agPetApi.updateSettings({ typingSensor: e.target.checked });
  });
  document.getElementById('chk-sound').addEventListener('change', (e) => {
    window.agPetApi.updateSettings({ soundEnabled: e.target.checked });
  });
  document.getElementById('btn-toggle-vis').addEventListener('click', () => {
    window.agPetApi.updateSettings({ visible: settings.visible === false });
  });
  document.getElementById('btn-quick-dispatch').addEventListener('click', () => {
    window.agPetApi.openQuickDispatch(null);
  });

  // Simulator buttons
  document.getElementById('btn-sim-plan').addEventListener('click', async () => {
    simPlanStepIdx = 0;
    await window.agPetApi.sendSimEvent({
      hookEventName: 'PreInvocation',
      conversationId: 'sim-task-1',
      title: '开发 Ag Pixel Pet v1.1'
    });
    await window.agPetApi.sendSimEvent({
      hookEventName: 'PreToolUse',
      conversationId: 'sim-task-1',
      title: '开发 Ag Pixel Pet v1.1',
      toolCall: {
        name: 'update_steps',
        args: { steps: buildStepsPayload(0) }
      }
    });
  });

  document.getElementById('btn-sim-next-step').addEventListener('click', async () => {
    simPlanStepIdx = Math.min(SAMPLE_STEPS.length, simPlanStepIdx + 1);
    if (simPlanStepIdx >= SAMPLE_STEPS.length) {
      await window.agPetApi.sendSimEvent({
        hookEventName: 'Stop',
        conversationId: 'sim-task-1',
        terminationReason: 'NO_TOOL_CALL',
        fullyIdle: true
      });
      simPlanStepIdx = 0;
      return;
    }
    await window.agPetApi.sendSimEvent({
      hookEventName: 'PreToolUse',
      conversationId: 'sim-task-1',
      title: '开发 Ag Pixel Pet v1.1',
      toolCall: {
        name: 'update_steps',
        args: { steps: buildStepsPayload(simPlanStepIdx) }
      }
    });
  });

  document.getElementById('btn-sim-subagent').addEventListener('click', async () => {
    simSubCounter++;
    const roles = ['代码调研员', '单测验证员', 'UI 审查员', '文档助手'];
    const role = roles[(simSubCounter - 1) % roles.length];
    await window.agPetApi.sendSimEvent({
      hookEventName: 'PreToolUse',
      conversationId: 'sim-task-1',
      title: '开发 Ag Pixel Pet v1.1',
      subagentId: `sim-sub-${simSubCounter}`,
      toolCall: {
        id: `sub-${simSubCounter}`,
        name: 'invoke_subagent',
        args: { Role: role, TypeName: 'research' }
      }
    });
  });

  document.getElementById('btn-sim-parallel').addEventListener('click', async () => {
    simParallelCounter++;
    const cid = `sim-task-${simParallelCounter}`;
    const titles = [
      '重构认证中间件',
      '排查 WebSocket 断连',
      '优化首页首屏渲染',
      '编写接口回归测试',
      '生成版本发布说明',
      '迁移数据库索引'
    ];
    const title = titles[(simParallelCounter - 2) % titles.length];
    await window.agPetApi.sendSimEvent({
      hookEventName: 'PreInvocation',
      conversationId: cid,
      title
    });
    await window.agPetApi.sendSimEvent({
      hookEventName: 'PreToolUse',
      conversationId: cid,
      title,
      toolCall: {
        name: 'update_steps',
        args: {
          steps: [
            { title: `定位 ${title} 相关模块`, status: 'done' },
            { title: `实现 ${title} 核心改动`, status: 'in_progress' },
            { title: '运行测试并回归验证', status: 'pending' }
          ]
        }
      }
    });
  });

  function syncTypingButtons() {
    const b1 = document.getElementById('btn-sim-typing');
    const b2 = document.getElementById('btn-sim-fast-typing');
    b1.textContent = simTypingOn ? '5. 模拟打字聆听 (开)' : '5. 模拟打字聆听 (关)';
    b1.classList.toggle('active', simTypingOn);
    b2.textContent = simFastTypingOn ? '6. 高速狂打字彩蛋 (开)' : '6. 高速狂打字彩蛋 (关)';
    b2.classList.toggle('active', simFastTypingOn);
  }

  document.getElementById('btn-sim-typing').addEventListener('click', async () => {
    simTypingOn = !simTypingOn;
    if (simTypingOn) simFastTypingOn = false;
    syncTypingButtons();
    await window.agPetApi.setSimTyping(simTypingOn, 3.2);
  });

  document.getElementById('btn-sim-fast-typing').addEventListener('click', async () => {
    simFastTypingOn = !simFastTypingOn;
    if (simFastTypingOn) simTypingOn = false;
    syncTypingButtons();
    await window.agPetApi.setSimTyping(simFastTypingOn, 6.8);
  });

  document.getElementById('btn-sim-decision').addEventListener('click', async () => {
    const activeGroups = (snapshot.groups || []).filter((g) => !g.pet.isHome);
    const targetId = activeGroups.length > 0 ? activeGroups[activeGroups.length - 1].id : 'sim-task-1';
    await window.agPetApi.sendSimEvent({
      hookEventName: 'PreToolUse',
      conversationId: targetId,
      title: '需要你拍板决策',
      toolCall: {
        name: 'ask_question',
        args: { questions: [{ question: '是否采用该方案并继续执行？' }] }
      }
    });
  });

  document.getElementById('btn-sim-error').addEventListener('click', async () => {
    const activeGroups = (snapshot.groups || []).filter((g) => !g.pet.isHome);
    const targetId = activeGroups.length > 0 ? activeGroups[activeGroups.length - 1].id : 'sim-task-1';
    await window.agPetApi.sendSimEvent({
      hookEventName: 'PostToolUse',
      conversationId: targetId,
      title: '单元测试任务',
      toolCall: { name: 'run_command', args: { toolSummary: 'npm test' } },
      error: '测试断言失败 (exit 1)'
    });
  });

  document.getElementById('btn-sim-cancel').addEventListener('click', async () => {
    const activeGroups = (snapshot.groups || []).filter((g) => !g.pet.isHome);
    const targetId = activeGroups.length > 0 ? activeGroups[activeGroups.length - 1].id : 'sim-task-1';
    if (activeGroups.length === 0) {
      await window.agPetApi.sendSimEvent({
        hookEventName: 'PreInvocation',
        conversationId: targetId,
        title: '测试取消任务'
      });
    }
    await window.agPetApi.sendSimEvent({
      hookEventName: 'Stop',
      conversationId: targetId,
      terminationReason: 'USER_CANCELED',
      fullyIdle: true
    });
  });

  document.getElementById('btn-sim-dance').addEventListener('click', async () => {
    const activeGroups = (snapshot.groups || []).filter((g) => !g.pet.isHome);
    const targetId = activeGroups.length > 0 ? activeGroups[0].id : 'sim-task-1';
    const tools = [
      { name: 'edit_file', args: { Path: 'src/characters.js' } },
      { name: 'run_command', args: { toolSummary: '运行构建测试' } },
      { name: 'read_file', args: { Path: 'design_plan.md' } },
      { name: 'update_focus', args: { focus: '深度思考架构细节' } }
    ];
    const t = tools[simAnimToggle++ % tools.length];
    await window.agPetApi.sendSimEvent({
      hookEventName: 'PreToolUse',
      conversationId: targetId,
      toolCall: t
    });
  });

  document.getElementById('btn-sim-poke').addEventListener('click', async () => {
    await window.agPetApi.controlApp('poke', '__home__');
  });

  document.getElementById('btn-sim-complete').addEventListener('click', async () => {
    const activeGroups = (snapshot.groups || []).filter((g) => !g.pet.isHome);
    const targetId = activeGroups.length > 0 ? activeGroups[activeGroups.length - 1].id : 'sim-task-1';
    if (activeGroups.length === 0) {
      await window.agPetApi.sendSimEvent({
        hookEventName: 'PreInvocation',
        conversationId: targetId,
        title: '示例完成任务'
      });
    }
    await window.agPetApi.sendSimEvent({
      hookEventName: 'Stop',
      conversationId: targetId,
      terminationReason: 'NO_TOOL_CALL',
      fullyIdle: true
    });
  });

  document.getElementById('btn-sim-rest').addEventListener('click', async () => {
    simTypingOn = false;
    simFastTypingOn = false;
    syncTypingButtons();
    await window.agPetApi.setSimTyping(false, 0);
    await window.agPetApi.sendSimEvent({ hookEventName: 'sim:reset' });
    const modes = ['peekaboo', 'nap'];
    const mode = modes[simRestToggle++ % modes.length];
    document.getElementById('btn-sim-rest').textContent = mode === 'peekaboo' ? '13. 当前: 躲猫猫 (点切睡觉)' : '13. 当前: 睡觉 (点切躲猫猫)';
    await window.agPetApi.previewIdleMode(mode);
  });

  document.getElementById('btn-sim-edge').addEventListener('click', async () => {
    simTypingOn = false;
    simFastTypingOn = false;
    syncTypingButtons();
    await window.agPetApi.setSimTyping(false, 0);
    await window.agPetApi.sendSimEvent({ hookEventName: 'sim:reset' });
    await window.agPetApi.previewIdleMode('edge_peek');
  });

  document.getElementById('btn-sim-reset').addEventListener('click', async () => {
    simTypingOn = false;
    simFastTypingOn = false;
    simPlanStepIdx = 0;
    simParallelCounter = 1;
    simSubCounter = 0;
    syncTypingButtons();
    document.getElementById('btn-sim-rest').textContent = '13. 预览睡觉 / 躲猫猫';
    await window.agPetApi.setSimTyping(false, 0);
    await window.agPetApi.sendSimEvent({ hookEventName: 'sim:reset' });
    await window.agPetApi.previewIdleMode('wake');
  });

  window.agPetApi.onSettings((data) => {
    if (data && data.settings) {
      settings = data.settings;
      renderState();
    }
  });

  window.agPetApi.onSnapshot((snap) => {
    snapshot = snap;
    renderState();
  });

  window.agPetApi.getInitialState().then((init) => {
    settings = init.settings || {};
    snapshot = init.snapshot || snapshot;
    document.getElementById('stat-port').textContent = `:${init.port || 47921}`;
    renderState();
  });
})();
