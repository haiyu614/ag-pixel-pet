'use strict';

const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');

const STALE_TASK_MS = 3 * 60 * 1000;      // 3 min inactivity -> auto-retire zombie task
const CELEBRATE_HOLD_MS = 2100;           // Keep celebrating pet visible before playing exit animation
const SUBAGENT_CELEBRATE_MS = 1800;
const CANCELED_HOLD_MS = 1700;            // Calm goodbye wave before fade-exit

const ERROR_STOP_REASONS = new Set([
  'ERROR',
  'MAX_INVOCATIONS',
  'MAX_FORCED_INVOCATIONS',
  'MAX_TOKEN_BUDGET_EXCEEDED',
  'TERMINAL_CUSTOM_HOOK'
]);

function trimLabel(text, maxLen = 28) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? clean.slice(0, maxLen - 1) + '…' : clean;
}

/**
 * Parse markdown checklist items (- [x], - [/], - [ ]) from plan/task artifact files.
 */
function parseMarkdownChecklist(markdown) {
  if (!markdown || typeof markdown !== 'string') return [];
  const lines = markdown.split(/\r?\n/);
  const steps = [];
  const re = /^\s*[-*]\s+\[([ xX/!-])\]\s+(.+)$/;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (!m) continue;
    const mark = m[1].toLowerCase();
    const title = trimLabel(m[2].replace(/[`*_]/g, ''), 44);
    if (!title) continue;
    let status = 'pending';
    if (mark === 'x') status = 'done';
    else if (mark === '/') status = 'in_progress';
    else if (mark === '!') status = 'failed';
    else if (mark === '-') status = 'skipped';
    steps.push({ title, status });
    if (steps.length >= 16) break;
  }
  return steps;
}

/**
 * Map Antigravity tool names & args to animation state + readable Chinese summary.
 */
function describeToolCall(toolName, args) {
  const raw = String(toolName || '').trim();
  const low = raw.split(':').pop().split('.').pop().toLowerCase();
  const a = (args && typeof args === 'object') ? args : {};

  if (low === 'update_steps') {
    return { state: 'thinking', label: '更新任务规划' };
  }
  if (low === 'update_focus') {
    return { state: 'thinking', label: trimLabel(a.focus || '切换阶段焦点', 26) };
  }
  if (low === 'ask_question') {
    const q = Array.isArray(a.questions) && a.questions[0] ? a.questions[0].question : '';
    return { state: 'needs_input', needsInput: true, label: trimLabel(q || '需要你拍板决策', 26) };
  }
  if (low === 'read_file' || low === 'view_file' || low === 'read_resource') {
    const p = a.Path || a.path || a.Uri || '';
    const base = p ? path.basename(String(p)) : '';
    return { state: 'reading', label: base ? `阅读 ${trimLabel(base, 18)}` : '阅读文件中' };
  }
  if (low === 'search_web' || low === 'grep_search' || low === 'find_by_name' || low === 'list_resources') {
    const q = a.query || a.Query || a.Pattern || '';
    return { state: 'reading', label: q ? `检索 ${trimLabel(q, 18)}` : '检索资料中' };
  }
  if (low === 'edit_file' || low === 'write_file' || low === 'replace_file_content') {
    const p = a.Path || a.path || a.TargetFile || '';
    const base = p ? path.basename(String(p)) : '';
    return { state: 'dancing', label: base ? `编写 ${trimLabel(base, 18)}` : '编写代码中' };
  }
  if (low === 'run_command' || low === 'execute_command' || low === 'shell') {
    const sum = a.toolSummary || a.CommandLine || a.command || '';
    return { state: 'running', label: sum ? `执行 ${trimLabel(sum, 18)}` : '运行终端命令' };
  }
  if (low === 'invoke_subagent' || low === 'swarm' || low === 'run_workflow') {
    const role = a.Role || a.name || a.Description || '';
    return { state: 'dancing', label: role ? `协作 ${trimLabel(role, 18)}` : '调度子代理中' };
  }
  return { state: 'dancing', label: raw ? `调用 ${trimLabel(low, 18)}` : '执行任务中' };
}

class TaskCoordinator extends EventEmitter {
  constructor() {
    super();
    this.tasks = new Map();       // conversationId -> top-level task record
    this.subagents = new Map();   // subId -> { id, parentId, letter, role, state, ... }
    this.nextTaskNum = 1;
    this.lastUpdatedId = null;
    this.reconcileTimer = setInterval(() => this.reconcileStale(), 1000);
    if (this.reconcileTimer.unref) this.reconcileTimer.unref();
  }

  destroy() {
    if (this.reconcileTimer) clearInterval(this.reconcileTimer);
  }

  allocateTaskNumber() {
    const used = new Set();
    for (const t of this.tasks.values()) used.add(t.taskNumber);
    let n = 1;
    while (used.has(n)) n++;
    return n;
  }

  allocateSubLetter(parentId) {
    const used = new Set();
    for (const s of this.subagents.values()) {
      if (s.parentId === parentId) used.add(s.letter);
    }
    const alphabet = 'abcdefghijklmnopqrstuvwxyz';
    for (let i = 0; i < alphabet.length; i++) {
      if (!used.has(alphabet[i])) return alphabet[i];
    }
    return String(used.size + 1);
  }

  ensureTopTask(conversationId, title) {
    let task = this.tasks.get(conversationId);
    const isNew = !task;
    const now = Date.now();
    if (!task) {
      task = {
        id: conversationId,
        taskNumber: this.allocateTaskNumber(),
        title: trimLabel(title || `任务 #${this.nextTaskNum}`, 26),
        state: 'thinking',
        isError: false,
        needsInput: false,
        needsInputAt: 0,
        pendingFeedback: false,
        focus: '',
        currentLabel: '准备执行',
        steps: [],           // [{ title, status }]
        bgTasks: [],         // [{ id, label }]
        createdAt: now,
        updatedAt: now,
        retireAt: 0
      };
      this.nextTaskNum++;
      this.tasks.set(conversationId, task);
      this.emit('cue', { type: 'split', id: conversationId, isSubagent: false });
    } else {
      if (title && (!task.title || task.title.startsWith('任务 #'))) {
        task.title = trimLabel(title, 26);
      }
      task.updatedAt = now;
      task.retireAt = 0;
    }
    this.lastUpdatedId = conversationId;
    return { task, isNew };
  }

  spawnOrUpdateSubagent(subId, parentId, info) {
    if (!this.tasks.has(parentId)) {
      this.ensureTopTask(parentId, info.parentTitle || '主任务');
    }
    const parent = this.tasks.get(parentId);
    let sub = this.subagents.get(subId);
    const now = Date.now();
    if (!sub) {
      const letter = this.allocateSubLetter(parentId);
      sub = {
        id: subId,
        parentId,
        taskNumber: parent.taskNumber,
        letter,
        badge: `${parent.taskNumber}${letter}`,
        title: trimLabel(info.role || info.title || `子代理 ${parent.taskNumber}${letter}`, 24),
        state: info.state || 'dancing',
        isError: false,
        needsInput: false,
        needsInputAt: 0,
        focus: '',
        currentLabel: trimLabel(info.label || info.role || '子代理协作中', 24),
        steps: [],
        createdAt: now,
        updatedAt: now,
        retireAt: 0
      };
      this.subagents.set(subId, sub);
      this.emit('cue', { type: 'split', id: subId, parentId, isSubagent: true });
    } else {
      if (info.role || info.title) sub.title = trimLabel(info.role || info.title, 24);
      if (info.state) sub.state = info.state;
      if (info.label) sub.currentLabel = trimLabel(info.label, 24);
      if (typeof info.isError === 'boolean') sub.isError = info.isError;
      if (typeof info.needsInput === 'boolean') sub.needsInput = info.needsInput;
      sub.updatedAt = now;
      sub.retireAt = 0;
    }
    parent.updatedAt = now;
    this.lastUpdatedId = subId;
    return sub;
  }

  completeSubagent(subId, outcome = 'complete', message = '') {
    const sub = this.subagents.get(subId);
    if (!sub) return;
    const mode = outcome === true ? 'error' : (outcome === false ? 'complete' : outcome);
    const now = Date.now();
    sub.updatedAt = now;
    if (mode === 'error') {
      sub.state = 'error';
      sub.isError = true;
      sub.needsInput = false;
      sub.needsInputAt = 0;
      sub.currentLabel = trimLabel(message || '子代理执行失败', 24);
      this.emit('cue', { type: 'error', id: subId });
    } else if (mode === 'canceled') {
      sub.state = 'canceled';
      sub.isError = false;
      sub.needsInput = false;
      sub.needsInputAt = 0;
      sub.currentLabel = '子任务已取消';
      sub.retireAt = now + CANCELED_HOLD_MS;
      this.emit('cue', { type: 'canceled', id: subId, isSubagent: true, parentId: sub.parentId });
    } else {
      sub.state = 'celebrate';
      sub.isError = false;
      sub.needsInput = false;
      sub.needsInputAt = 0;
      sub.currentLabel = '子任务完成!';
      sub.retireAt = now + SUBAGENT_CELEBRATE_MS;
      this.emit('cue', { type: 'complete', id: subId, isSubagent: true, parentId: sub.parentId });
    }
    this.lastUpdatedId = subId;
  }

  completeTopTask(conversationId, outcome = 'complete', message = '') {
    const task = this.tasks.get(conversationId);
    if (!task) return;
    const mode = outcome === true ? 'error' : (outcome === false ? 'complete' : outcome);
    const now = Date.now();
    task.updatedAt = now;
    if (mode === 'error') {
      task.state = 'error';
      task.isError = true;
      task.needsInput = false;
      task.needsInputAt = 0;
      task.pendingFeedback = false;
      task.currentLabel = trimLabel(message || '任务失败，请查看', 26);
      this.emit('cue', { type: 'error', id: conversationId });
    } else if (mode === 'needs_input') {
      task.state = 'needs_input';
      task.isError = false;
      task.needsInput = true;
      task.needsInputAt = now;
      task.pendingFeedback = false;
      task.retireAt = 0;
      task.currentLabel = trimLabel(message || '方案待你确认决策', 26);
      this.emit('cue', { type: 'needs_input', id: conversationId });
    } else if (mode === 'canceled') {
      task.state = 'canceled';
      task.isError = false;
      task.needsInput = false;
      task.needsInputAt = 0;
      task.pendingFeedback = false;
      task.currentLabel = '任务已取消';
      task.retireAt = now + CANCELED_HOLD_MS;
      this.emit('cue', { type: 'canceled', id: conversationId, isSubagent: false });
    } else {
      task.state = 'celebrate';
      task.isError = false;
      task.needsInput = false;
      task.needsInputAt = 0;
      task.pendingFeedback = false;
      task.currentLabel = '任务已完成!';
      if (task.steps.length > 0) {
        task.steps = task.steps.map((s) =>
          s.status === 'in_progress' ? { ...s, status: 'done' } : s
        );
      }
      task.retireAt = now + CELEBRATE_HOLD_MS;
      this.emit('cue', { type: 'complete', id: conversationId, isSubagent: false });
    }
    this.lastUpdatedId = conversationId;
  }

  /**
   * Process an Antigravity Hook event or synthetic simulator event.
   */
  handleEvent(payload) {
    if (!payload || typeof payload !== 'object') return;
    const evt = String(payload.hookEventName || payload.event || '').trim();
    const conversationId = String(payload.conversationId || 'default');
    const parentId = String(payload.parentConversationId || payload.parentId || '').trim();
    const title = payload.title || payload.lastUserInput || '';
    const toolCall = payload.toolCall || {};
    const toolName = String(toolCall.name || payload.toolName || '').trim();
    const toolArgs = (toolCall.args && typeof toolCall.args === 'object') ? toolCall.args : (payload.toolArgs || {});
    const isKnownSub = this.subagents.has(conversationId) || (Boolean(parentId) && parentId !== conversationId);

    // Direct simulator / synthetic commands
    if (evt === 'sim:reset') {
      this.tasks.clear();
      this.subagents.clear();
      this.nextTaskNum = 1;
      this.lastUpdatedId = null;
      this.emitChange();
      return;
    }

    if (evt === 'sim:retire_task') {
      this.completeTopTask(conversationId, false);
      this.emitChange();
      return;
    }

    if (evt === 'SessionStart') {
      // Session start alone does not spawn an active working clone until work starts
      this.emitChange();
      return;
    }

    if (evt === 'PreInvocation') {
      if (isKnownSub) {
        const pid = parentId || this.subagents.get(conversationId).parentId;
        this.spawnOrUpdateSubagent(conversationId, pid, {
          title,
          state: 'thinking',
          isError: false,
          needsInput: false,
          label: '思考下一步...'
        });
      } else {
        const { task } = this.ensureTopTask(conversationId, title);
        task.state = 'thinking';
        task.isError = false;
        task.needsInput = false;
        task.needsInputAt = 0;
        task.pendingFeedback = false;
        if (!task.currentLabel || task.currentLabel === '准备执行') {
          task.currentLabel = '思考方案中...';
        }
      }
      this.emitChange();
      return;
    }

    if (evt === 'PreToolUse' || evt === 'PostToolUse') {
      const lowTool = toolName.split(':').pop().split('.').pop().toLowerCase();

      // 1. Subagent lifecycle tools invoked from a parent task
      if (lowTool === 'invoke_subagent' || lowTool === 'run_workflow') {
        const { task } = this.ensureTopTask(conversationId, title);
        const role = toolArgs.Role || toolArgs.Description || toolArgs.TypeName || '子代理';
        const subId = payload.subagentId || `${conversationId}:sub:${trimLabel(role, 16)}:${toolCall.id || Date.now()}`;
        if (evt === 'PreToolUse') {
          this.spawnOrUpdateSubagent(subId, conversationId, {
            role,
            state: 'dancing',
            label: `${trimLabel(role, 16)} 启动中`
          });
        } else if (payload.subagentConversationId) {
          // Remap provisional subId if real conversationId was extracted from output
          const existing = this.subagents.get(subId);
          if (existing && payload.subagentConversationId !== subId) {
            this.subagents.delete(subId);
            existing.id = payload.subagentConversationId;
            this.subagents.set(existing.id, existing);
          }
        }
        task.state = 'dancing';
        task.currentLabel = `委派 ${trimLabel(role, 16)}`;
        this.emitChange();
        return;
      }

      if (lowTool === 'swarm') {
        const act = String(toolArgs.action || '').toLowerCase();
        const { task } = this.ensureTopTask(conversationId, title);
        const member = String(toolArgs.name || 'worker');
        if (act === 'add' && evt === 'PreToolUse') {
          this.spawnOrUpdateSubagent(`${conversationId}:swarm:${member}`, conversationId, {
            role: `Swarm:${member}`,
            state: 'dancing',
            label: `Swarm ${member}`
          });
          task.currentLabel = `启动 Swarm:${member}`;
        } else if (act === 'kill' && evt === 'PostToolUse') {
          const targetId = `${conversationId}:swarm:${member}`;
          if (this.subagents.has(targetId)) this.completeSubagent(targetId, false);
        }
        this.emitChange();
        return;
      }

      if (lowTool === 'manage_subagents' && evt === 'PostToolUse') {
        const act = String(toolArgs.Action || toolArgs.action || '').toLowerCase();
        if (act === 'kill_all') {
          for (const [sid, sub] of this.subagents.entries()) {
            if (sub.parentId === conversationId) this.completeSubagent(sid, false);
          }
        } else if (act === 'kill' && Array.isArray(toolArgs.ConversationIds)) {
          for (const sid of toolArgs.ConversationIds) {
            if (this.subagents.has(sid)) this.completeSubagent(sid, false);
          }
        }
        this.emitChange();
        return;
      }

      // Resolve target entity (either subagent or top-level task)
      let target;
      if (isKnownSub) {
        const pid = parentId || this.subagents.get(conversationId).parentId;
        target = this.spawnOrUpdateSubagent(conversationId, pid, { title });
      } else {
        target = this.ensureTopTask(conversationId, title).task;
      }

      // 2. Plan checklist updates (`update_steps`)
      if (lowTool === 'update_steps' && Array.isArray(toolArgs.steps)) {
        const prevDone = target.steps.filter((s) => s.status === 'done').length;
        target.steps = toolArgs.steps
          .filter((s) => s && typeof s.title === 'string')
          .map((s) => ({
            title: trimLabel(s.title, 44),
            status: String(s.status || 'pending')
          }));
        const nowDone = target.steps.filter((s) => s.status === 'done').length;
        const active = target.steps.find((s) => s.status === 'in_progress');
        if (active) {
          target.currentLabel = trimLabel(active.title, 28);
          target.state = 'dancing';
        }
        if (nowDone > prevDone) {
          this.emit('cue', { type: 'step', id: target.id });
        }
        this.lastUpdatedId = target.id;
        this.emitChange();
        return;
      }

      // 3. Focus stage updates (`update_focus`)
      if (lowTool === 'update_focus' && toolArgs.focus) {
        target.focus = trimLabel(toolArgs.focus, 34);
        target.currentLabel = target.focus;
        this.lastUpdatedId = target.id;
        this.emitChange();
        return;
      }

      // 4. Plan Markdown artifact sync (`write_file` / `edit_file` inside artifactDirectoryPath)
      if (lowTool === 'write_file' || lowTool === 'edit_file') {
        const meta = toolArgs.ArtifactMetadata || toolArgs.artifactMetadata;
        if (meta && meta.RequestFeedback === true && !isKnownSub) {
          target.pendingFeedback = true;
        }
      }
      if ((lowTool === 'write_file' || lowTool === 'edit_file') && evt === 'PostToolUse') {
        const filePath = String(toolArgs.Path || toolArgs.path || '');
        const artifactDir = String(payload.artifactDirectoryPath || '');
        if (filePath && filePath.toLowerCase().endsWith('.md') && artifactDir &&
            filePath.toLowerCase().startsWith(artifactDir.toLowerCase())) {
          try {
            const content = toolArgs.Content || (fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '');
            const parsed = parseMarkdownChecklist(content);
            if (parsed.length >= 2 && target.steps.length === 0) {
              target.steps = parsed;
            }
          } catch {
            // non-fatal
          }
        }
      }

      // 5. Background shell / timer folded into parent task's bgTasks list (no extra pet clutter!)
      if (!isKnownSub && (lowTool === 'run_command' || lowTool === 'schedule')) {
        const isBg = toolArgs.IsDaemon === true || lowTool === 'schedule';
        if (isBg && evt === 'PreToolUse') {
          const bgLabel = trimLabel(toolArgs.toolSummary || toolArgs.Prompt || toolArgs.CommandLine || '后台任务', 22);
          const bgId = toolCall.id || `bg-${Date.now()}`;
          if (!target.bgTasks.some((b) => b.id === bgId)) {
            target.bgTasks.push({ id: bgId, label: bgLabel });
            if (target.bgTasks.length > 4) target.bgTasks.shift();
          }
        }
      }

      // 6. Tool error handling on PostToolUse
      if (evt === 'PostToolUse' && payload.error) {
        target.state = 'error';
        target.isError = true;
        target.needsInput = false;
        target.needsInputAt = 0;
        target.currentLabel = `失败: ${trimLabel(payload.error, 22)}`;
        this.emit('cue', { type: 'error', id: target.id });
        this.lastUpdatedId = target.id;
        this.emitChange();
        return;
      }

      // 7. Normal tool execution mapping
      const desc = describeToolCall(toolName, toolArgs);
      if (evt === 'PreToolUse') {
        target.state = desc.state;
        target.needsInput = Boolean(desc.needsInput);
        target.isError = false;
        target.currentLabel = desc.label;
        if (target.needsInput) {
          target.needsInputAt = Date.now();
          this.emit('cue', { type: 'needs_input', id: target.id });
        }
      } else {
        // PostToolUse succeeded -> stay lively dancing/thinking until Stop
        target.isError = false;
        target.needsInput = false;
        target.needsInputAt = 0;
        if (target.state === 'error' || target.state === 'needs_input') target.state = 'thinking';
      }

      this.lastUpdatedId = target.id;
      this.emitChange();
      return;
    }

    if (evt === 'PostInvocation') {
      if (isKnownSub && this.subagents.has(conversationId)) {
        const sub = this.subagents.get(conversationId);
        sub.updatedAt = Date.now();
      } else if (this.tasks.has(conversationId)) {
        const task = this.tasks.get(conversationId);
        task.updatedAt = Date.now();
      }
      this.emitChange();
      return;
    }

    if (evt === 'Stop') {
      const reason = String(payload.terminationReason || '');
      const isCanceled = reason === 'USER_CANCELED';
      const hasErr = Boolean(payload.error) || ERROR_STOP_REASONS.has(reason);
      const errMsg = payload.error || (reason === 'MAX_INVOCATIONS' ? '达到最大调用次数中断' : reason === 'MAX_TOKEN_BUDGET_EXCEEDED' ? '超出上下文预算中断' : '任务执行失败');

      if (isKnownSub && this.subagents.has(conversationId)) {
        const subOutcome = isCanceled ? 'canceled' : (hasErr ? 'error' : 'complete');
        this.completeSubagent(conversationId, subOutcome, hasErr ? errMsg : '');
      } else if (this.tasks.has(conversationId)) {
        const task = this.tasks.get(conversationId);
        let outcome = 'complete';
        if (isCanceled) outcome = 'canceled';
        else if (hasErr) outcome = 'error';
        else if (task.pendingFeedback) outcome = 'needs_input';

        this.completeTopTask(conversationId, outcome, hasErr ? errMsg : '');

        // Cleanly wrap up any remaining subagents under this parent when fullyIdle
        if (!hasErr && outcome !== 'needs_input' && payload.fullyIdle !== false) {
          for (const [sid, sub] of this.subagents.entries()) {
            if (sub.parentId === conversationId && !sub.retireAt) {
              this.completeSubagent(sid, isCanceled ? 'canceled' : 'complete');
            }
          }
        }
      }
      this.emitChange();
    }
  }

  reconcileStale() {
    const now = Date.now();
    let changed = false;

    for (const [sid, sub] of this.subagents.entries()) {
      const expiredCelebrate = sub.retireAt > 0 && now >= sub.retireAt;
      const stale = sub.retireAt === 0 && !sub.isError && !sub.needsInput && (now - sub.updatedAt > STALE_TASK_MS);
      if (expiredCelebrate || stale) {
        this.subagents.delete(sid);
        this.emit('cue', { type: 'merge', id: sid, parentId: sub.parentId, isSubagent: true });
        changed = true;
      }
    }

    for (const [tid, task] of this.tasks.entries()) {
      const expiredCelebrate = task.retireAt > 0 && now >= task.retireAt;
      const stale = task.retireAt === 0 && !task.isError && !task.needsInput && (now - task.updatedAt > STALE_TASK_MS);
      if (expiredCelebrate || stale) {
        // Retire orphaned subagents too
        for (const [sid, sub] of this.subagents.entries()) {
          if (sub.parentId === tid) this.subagents.delete(sid);
        }
        this.tasks.delete(tid);
        this.emit('cue', { type: 'merge', id: tid, isSubagent: false });
        changed = true;
      }
    }

    if (changed) this.emitChange();
  }

  getSnapshot() {
    const sortedTasks = Array.from(this.tasks.values()).sort((a, b) => a.taskNumber - b.taskNumber);
    const groups = sortedTasks.map((t) => {
      const subs = Array.from(this.subagents.values())
        .filter((s) => s.parentId === t.id)
        .sort((a, b) => a.letter.localeCompare(b.letter))
        .map((s) => ({
          id: s.id,
          parentId: s.parentId,
          taskNumber: t.taskNumber,
          isHome: false,
          isSubagent: true,
          badge: s.badge,
          title: s.title,
          state: s.state,
          isError: s.isError,
          needsInput: s.needsInput,
          needsInputAt: s.needsInputAt || 0,
          focus: s.focus,
          currentLabel: s.currentLabel,
          steps: s.steps,
          updatedAt: s.updatedAt,
          retireAt: s.retireAt
        }));

      return {
        id: t.id,
        taskNumber: t.taskNumber,
        pet: {
          id: t.id,
          parentId: null,
          taskNumber: t.taskNumber,
          isHome: false,
          isSubagent: false,
          badge: `#${t.taskNumber}`,
          title: t.title,
          state: t.state,
          isError: t.isError,
          needsInput: t.needsInput,
          needsInputAt: t.needsInputAt || 0,
          focus: t.focus,
          currentLabel: t.currentLabel,
          steps: t.steps,
          bgTasks: t.bgTasks,
          subagentCount: subs.length,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
          retireAt: t.retireAt
        },
        subagents: subs
      };
    });

    const isAllIdle = groups.length === 0;
    if (isAllIdle) {
      groups.push({
        id: '__home__',
        taskNumber: 0,
        pet: {
          id: '__home__',
          parentId: null,
          taskNumber: 0,
          isHome: true,
          isSubagent: false,
          badge: '',
          title: '待机伴侣',
          state: 'idle',
          isError: false,
          needsInput: false,
          needsInputAt: 0,
          focus: '',
          currentLabel: '',
          steps: [],
          bgTasks: [],
          subagentCount: 0,
          updatedAt: Date.now(),
          retireAt: 0
        },
        subagents: []
      });
    }

    return {
      isAllIdle,
      topTaskCount: sortedTasks.length,
      subagentCount: this.subagents.size,
      lastUpdatedId: this.lastUpdatedId,
      groups
    };
  }

  emitChange() {
    this.emit('change', this.getSnapshot());
  }
}

module.exports = { TaskCoordinator, parseMarkdownChecklist, describeToolCall };
