'use strict';

const fs = require('fs');
const path = require('path');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  globalShortcut,
  ipcMain,
  screen,
  nativeImage
} = require('electron');

const {
  DEFAULT_SETTINGS,
  DEFAULT_PORT,
  FORMATIONS,
  ANTI_DISTURB_MODES,
  COLOR_MODES
} = require('../shared/protocol');
const { PALETTES } = require('../shared/palettes');
const { CHARACTER_LIST, CHARACTER_IDS } = require('../renderer/characters');
const { TaskCoordinator } = require('./coordinator');
const { LocalHttpServer, getBridgeDir } = require('./http-server');
const { WinSensorBridge } = require('./sensor-bridge');
const { createConversation } = require('./ls-client');

const SETTINGS_PATH = path.join(getBridgeDir(), 'settings.json');
const HOTKEY = 'Super+Alt+T';
const VALID_SCALES = [1.5, 2, 2.5];

let overlayWin = null;
let simulatorWin = null;
let quickDispatchWin = null;
let tray = null;
let coordinator = null;
let httpServer = null;
let sensor = null;
let settings = { ...DEFAULT_SETTINGS };
let freePositions = {};
let lsBridge = {
  address: process.env.ANTIGRAVITY_LS_ADDRESS || '',
  csrfToken: process.env.ANTIGRAVITY_CSRF_TOKEN || '',
  projectId: process.env.ANTIGRAVITY_PROJECT_ID || ''
};
let hitRects = []; // [{ x, y, w, h }] in overlay local DIP coords
let ignoringMouse = true;
let isDraggingOverlay = false;
let simTypingOverride = { active: false, rate: 0 };
let cursorPollTimer = null;
let isQuitting = false;

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const data = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
      settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
      // Normalize legacy 32x32 scale=3 cleanly into 48x48 scale=2.5 (120px)
      if (!VALID_SCALES.includes(Number(settings.scale))) {
        settings.scale = Number(settings.scale) > 2 ? 2.5 : 2;
      }
      if (!CHARACTER_IDS.includes(settings.character)) {
        settings.character = DEFAULT_SETTINGS.character;
      }
      // Migrate legacy hover-ghost / hybrid modes cleanly to direct-click-friendly 'dodge'
      if (!Object.values(ANTI_DISTURB_MODES).includes(settings.antiDisturb)) {
        settings.antiDisturb = ANTI_DISTURB_MODES.DODGE;
      }
      freePositions = data.freePositions || {};
    }
  } catch {
    settings = { ...DEFAULT_SETTINGS };
    freePositions = {};
  }
}

function saveSettings() {
  try {
    fs.mkdirSync(getBridgeDir(), { recursive: true });
    fs.writeFileSync(
      SETTINGS_PATH,
      JSON.stringify({ settings, freePositions }, null, 2),
      'utf8'
    );
  } catch {
    // ignore
  }
}

/**
 * Create a crisp 16x16 retro GameBoy pixel Tamagotchi icon for the Windows System Tray.
 */
function buildTrayIcon() {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  const art = [
    '................',
    '....11....11....',
    '...1331..1331...',
    '...1331..1331...',
    '..113311113311..',
    '.13333333333331.',
    '.13433333333321.',
    '1333113333113321',
    '1333113333113321',
    '1333333333333321',
    '.13331311313321.',
    '.13333111133321.',
    '..133333333321..',
    '...1122222211...',
    '...111....111...',
    '................'
  ];
  const colors = {
    '1': [15, 56, 15, 255],
    '2': [48, 98, 48, 255],
    '3': [139, 172, 15, 255],
    '4': [200, 223, 106, 255]
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ch = art[y][x];
      const rgba = colors[ch] || [0, 0, 0, 0];
      const off = (y * size + x) * 4;
      buf[off] = rgba[0];
      buf[off + 1] = rgba[1];
      buf[off + 2] = rgba[2];
      buf[off + 3] = rgba[3];
    }
  }
  return nativeImage.createFromBuffer(buf, { width: size, height: size });
}

function getWorkArea() {
  const display = screen.getPrimaryDisplay();
  return display.workArea;
}

function broadcast(channel, payload) {
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.webContents.send(channel, payload);
  }
  if (simulatorWin && !simulatorWin.isDestroyed()) {
    simulatorWin.webContents.send(channel, payload);
  }
}

function syncOverlayBounds() {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  const wa = getWorkArea();
  overlayWin.setBounds({ x: wa.x, y: wa.y, width: wa.width, height: wa.height });
  overlayWin.webContents.send('display:work-area', { width: wa.width, height: wa.height });
}

function createOverlayWindow() {
  const wa = getWorkArea();
  overlayWin = new BrowserWindow({
    x: wa.x,
    y: wa.y,
    width: wa.width,
    height: wa.height,
    title: 'Ag Pixel Pet Overlay',
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    hasShadow: false,
    focusable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  overlayWin.setIgnoreMouseEvents(true);
  ignoringMouse = true;

  overlayWin.loadFile(path.join(__dirname, '../renderer/overlay.html'));
  overlayWin.once('ready-to-show', () => {
    if (settings.visible) {
      overlayWin.showInactive();
    }
    overlayWin.webContents.send('display:work-area', { width: wa.width, height: wa.height });
    overlayWin.webContents.send('settings:updated', { settings, freePositions });
    overlayWin.webContents.send('state:snapshot', coordinator.getSnapshot());
  });

  overlayWin.on('closed', () => {
    overlayWin = null;
  });
}

function openSimulatorWindow() {
  if (simulatorWin && !simulatorWin.isDestroyed()) {
    if (simulatorWin.isMinimized()) simulatorWin.restore();
    simulatorWin.show();
    simulatorWin.focus();
    return;
  }

  simulatorWin = new BrowserWindow({
    width: 470,
    height: 760,
    minWidth: 400,
    minHeight: 600,
    title: 'Ag Pixel Pet v1.1 — 设置与调试模拟器',
    autoHideMenuBar: true,
    backgroundColor: '#181c22',
    icon: buildTrayIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  simulatorWin.loadFile(path.join(__dirname, '../renderer/simulator.html'));
  simulatorWin.on('closed', () => {
    simulatorWin = null;
  });
}

function closeQuickDispatchWindow() {
  if (quickDispatchWin && !quickDispatchWin.isDestroyed()) {
    quickDispatchWin.close();
  }
  quickDispatchWin = null;
}

function openQuickDispatchWindow(anchor) {
  const wa = getWorkArea();
  const winW = 376;
  const winH = 118;

  let wx = wa.x + wa.width - winW - 28;
  let wy = wa.y + wa.height - winH - 128;
  if (anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y)) {
    wx = Math.round(wa.x + anchor.x - winW / 2);
    wy = Math.round(wa.y + anchor.y - winH - 16);
    if (wy < wa.y + 12) {
      wy = Math.round(wa.y + anchor.y + (anchor.size || 96) + 14);
    }
  }
  wx = Math.max(wa.x + 10, Math.min(wa.x + wa.width - winW - 10, wx));
  wy = Math.max(wa.y + 10, Math.min(wa.y + wa.height - winH - 10, wy));

  if (quickDispatchWin && !quickDispatchWin.isDestroyed()) {
    quickDispatchWin.setBounds({ x: wx, y: wy, width: winW, height: winH });
    quickDispatchWin.show();
    quickDispatchWin.focus();
    return;
  }

  quickDispatchWin = new BrowserWindow({
    x: wx,
    y: wy,
    width: winW,
    height: winH,
    title: '快捷派发 Antigravity 任务',
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    focusable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  quickDispatchWin.setAlwaysOnTop(true, 'screen-saver');
  quickDispatchWin.loadFile(path.join(__dirname, '../renderer/quick-dispatch.html'));
  quickDispatchWin.once('ready-to-show', () => {
    if (quickDispatchWin && !quickDispatchWin.isDestroyed()) {
      quickDispatchWin.show();
      quickDispatchWin.focus();
    }
  });
  quickDispatchWin.on('blur', () => {
    setTimeout(() => {
      if (quickDispatchWin && !quickDispatchWin.isDestroyed() && !quickDispatchWin.isFocused()) {
        quickDispatchWin.close();
      }
    }, 120);
  });
  quickDispatchWin.on('closed', () => {
    quickDispatchWin = null;
  });
}

function clearCustomTaskPositions() {
  const next = {};
  if (freePositions['__home__']) next['__home__'] = freePositions['__home__'];
  freePositions = next;
  saveSettings();
  broadcast('settings:updated', { settings, freePositions });
}

function applySettingsPatch(patch) {
  if (!patch || typeof patch !== 'object') return settings;
  const prevTyping = settings.typingSensor;
  const prevVisible = settings.visible;
  const switchingQueueFormation =
    patch.formation &&
    patch.formation !== settings.formation &&
    (patch.formation === FORMATIONS.BOTTOM_LINEUP || patch.formation === FORMATIONS.RIGHT_STACK);
  settings = { ...settings, ...patch };
  if (switchingQueueFormation) {
    const next = {};
    if (freePositions['__home__']) next['__home__'] = freePositions['__home__'];
    freePositions = next;
  }
  saveSettings();

  if (sensor && settings.typingSensor !== prevTyping) {
    sensor.setTypingEnabled(settings.typingSensor);
  }
  if (overlayWin && !overlayWin.isDestroyed() && settings.visible !== prevVisible) {
    if (settings.visible) overlayWin.showInactive();
    else overlayWin.hide();
  }

  broadcast('settings:updated', { settings, freePositions });
  rebuildTrayMenu();
  return settings;
}

function toggleVisibility() {
  applySettingsPatch({ visible: !settings.visible });
}

function buildContextMenuTemplate() {
  return [
    {
      label: settings.visible ? '隐藏桌宠 (Win+Alt+T)' : '显示桌宠 (Win+Alt+T)',
      click: () => toggleVisibility()
    },
    {
      label: '快捷派发新任务... (双击桌宠)',
      click: () => openQuickDispatchWindow(null)
    },
    {
      label: '极简专注 / 摸鱼模式（收起为角落小胶囊）',
      type: 'checkbox',
      checked: Boolean(settings.bossMode),
      click: (item) => applySettingsPatch({ bossMode: item.checked })
    },
    {
      label: '打开设置与调试模拟器',
      click: () => openSimulatorWindow()
    },
    { type: 'separator' },
    {
      label: '像素角色形象 (48×48)',
      submenu: [
        ...CHARACTER_LIST.map((ch) => ({
          label: `${ch.name} (${ch.en})`,
          type: 'radio',
          checked: settings.character === ch.id,
          click: () => applySettingsPatch({ character: ch.id })
        })),
        { type: 'separator' },
        {
          label: '全明星并行混编（多任务自动轮换不同角色）',
          type: 'checkbox',
          checked: settings.allStarMix !== false,
          click: (item) => applySettingsPatch({ allStarMix: item.checked })
        }
      ]
    },
    {
      label: '配色模式与主题',
      submenu: [
        {
          label: '角色原色模式（推荐）',
          type: 'radio',
          checked: settings.colorMode !== COLOR_MODES.RETRO,
          click: () => applySettingsPatch({ colorMode: COLOR_MODES.SIGNATURE })
        },
        {
          label: '复古掌机单色模式',
          type: 'radio',
          checked: settings.colorMode === COLOR_MODES.RETRO,
          click: () => applySettingsPatch({ colorMode: COLOR_MODES.RETRO })
        },
        { type: 'separator' },
        ...Object.values(PALETTES).map((pal) => ({
          label: `对话框/复古主题：${pal.name}`,
          type: 'radio',
          checked: settings.palette === pal.id,
          click: () => applySettingsPatch({ palette: pal.id })
        }))
      ]
    },
    {
      label: '排队编队模式',
      submenu: [
        {
          label: '底部任务栏横排',
          type: 'radio',
          checked: settings.formation === FORMATIONS.BOTTOM_LINEUP,
          click: () => applySettingsPatch({ formation: FORMATIONS.BOTTOM_LINEUP })
        },
        {
          label: '右侧贴边纵队',
          type: 'radio',
          checked: settings.formation === FORMATIONS.RIGHT_STACK,
          click: () => applySettingsPatch({ formation: FORMATIONS.RIGHT_STACK })
        },
        {
          label: '自由散落模式',
          type: 'radio',
          checked: settings.formation === FORMATIONS.FREE_SCATTER,
          click: () => applySettingsPatch({ formation: FORMATIONS.FREE_SCATTER })
        },
        { type: 'separator' },
        {
          label: '重新整队归位（清除手动拖拽位置）',
          click: () => clearCustomTaskPositions()
        }
      ]
    },
    {
      label: '智能防打扰设置',
      submenu: [
        {
          label: '空闲停留自动让路（无虚化，随时可点击）',
          type: 'radio',
          checked: settings.antiDisturb !== ANTI_DISTURB_MODES.OFF,
          click: () => applySettingsPatch({ antiDisturb: ANTI_DISTURB_MODES.DODGE })
        },
        {
          label: '关闭鼠标避让（原地待机）',
          type: 'radio',
          checked: settings.antiDisturb === ANTI_DISTURB_MODES.OFF,
          click: () => applySettingsPatch({ antiDisturb: ANTI_DISTURB_MODES.OFF })
        },
        { type: 'separator' },
        {
          label: 'Antigravity 在前台时自动静默（不追鼠标/不响音）',
          type: 'checkbox',
          checked: settings.suppressWhenFocused !== false,
          click: (item) => applySettingsPatch({ suppressWhenFocused: item.checked })
        },
        {
          label: `夜间勿扰时段 (${settings.quietHoursStart}:00-${settings.quietHoursEnd}:00)`,
          type: 'checkbox',
          checked: Boolean(settings.quietHoursEnabled),
          click: (item) => applySettingsPatch({ quietHoursEnabled: item.checked })
        }
      ]
    },
    {
      label: '像素缩放 (48×48)',
      submenu: [
        { label: '1.5x 紧凑 (72px)', type: 'radio', checked: Number(settings.scale) === 1.5, click: () => applySettingsPatch({ scale: 1.5 }) },
        { label: '2x 标准 (96px)', type: 'radio', checked: Number(settings.scale) === 2, click: () => applySettingsPatch({ scale: 2 }) },
        { label: '2.5x 大号 (120px)', type: 'radio', checked: Number(settings.scale) === 2.5, click: () => applySettingsPatch({ scale: 2.5 }) }
      ]
    },
    { type: 'separator' },
    {
      label: '输入聆听（零键录节拍检测）',
      type: 'checkbox',
      checked: settings.typingSensor,
      click: (item) => applySettingsPatch({ typingSensor: item.checked })
    },
    {
      label: '8-bit 复古提示音',
      type: 'checkbox',
      checked: settings.soundEnabled,
      click: (item) => applySettingsPatch({ soundEnabled: item.checked })
    },
    { type: 'separator' },
    {
      label: '退出 Ag Pixel Pet',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ];
}

function rebuildTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate(buildContextMenuTemplate()));
}

function createTray() {
  tray = new Tray(buildTrayIcon());
  tray.setToolTip('Ag Pixel Pet — Antigravity 复古像素桌宠 (Win+Alt+T)');
  rebuildTrayMenu();
  tray.on('double-click', () => openSimulatorWindow());
}

/**
 * 30Hz cursor + Win32 telemetry loop in Main:
 * - Reads exact Electron DIP cursor coordinates relative to overlay workArea
 * - Dynamically toggles OS-level click-through (`setIgnoreMouseEvents`) based on hitRects
 * - Auto-hides smoothly during fullscreen games / videos
 */
function startTelemetryLoop() {
  let hiddenByFullscreen = false;
  let lastInteractiveAt = 0;

  cursorPollTimer = setInterval(() => {
    if (!overlayWin || overlayWin.isDestroyed()) return;

    const wa = getWorkArea();
    const pt = screen.getCursorScreenPoint();
    const localX = pt.x - wa.x;
    const localY = pt.y - wa.y;
    const now = Date.now();

    const rawSensor = sensor ? sensor.state : {
      altHeld: false,
      lmbDown: undefined,
      fgAntigravity: false,
      typingActive: false,
      typingRate: 0,
      fullscreen: false
    };

    // Fullscreen auto-hide
    if (settings.visible) {
      if (rawSensor.fullscreen && !hiddenByFullscreen) {
        hiddenByFullscreen = true;
        overlayWin.hide();
      } else if (!rawSensor.fullscreen && hiddenByFullscreen) {
        hiddenByFullscreen = false;
        overlayWin.showInactive();
      }
    }

    // Dynamic OS click-through hit test with 120ms exit grace period (eliminates click-drag start race!)
    let overInteractive = false;
    for (let i = 0; i < hitRects.length; i++) {
      const r = hitRects[i];
      if (localX >= r.x && localX <= r.x + r.w && localY >= r.y && localY <= r.y + r.h) {
        overInteractive = true;
        lastInteractiveAt = now;
        break;
      }
    }

    const withinGrace = (now - lastInteractiveAt) < 120;
    const wantIgnore = isDraggingOverlay ? false : !(overInteractive || withinGrace);
    if (wantIgnore !== ignoringMouse) {
      ignoringMouse = wantIgnore;
      overlayWin.setIgnoreMouseEvents(ignoringMouse);
    }

    const typingActive = simTypingOverride.active || (settings.typingSensor && rawSensor.typingActive);
    const typingRate = simTypingOverride.active ? simTypingOverride.rate : rawSensor.typingRate;

    overlayWin.webContents.send('sensor:telemetry', {
      cursor: { x: localX, y: localY },
      altHeld: rawSensor.altHeld,
      lmbDown: rawSensor.lmbDown,
      fgAntigravity: rawSensor.fgAntigravity,
      typingActive,
      typingRate,
      fullscreen: rawSensor.fullscreen
    });
  }, 16);
}

async function handleControlRequest(body) {
  const action = String(body.action || '').trim();
  const val = body.value;
  switch (action) {
    case 'show':
      applySettingsPatch({ visible: true });
      return { visible: true };
    case 'hide':
      applySettingsPatch({ visible: false });
      return { visible: false };
    case 'toggle':
      toggleVisibility();
      return { visible: settings.visible };
    case 'open-simulator':
      openSimulatorWindow();
      return { opened: true };
    case 'quick-dispatch':
      openQuickDispatchWindow(null);
      return { opened: true, lsConnected: Boolean(lsBridge.address && lsBridge.csrfToken) };
    case 'character':
      if (CHARACTER_IDS.includes(val)) applySettingsPatch({ character: val });
      return { character: settings.character };
    case 'allStarMix':
      applySettingsPatch({ allStarMix: val === true || val === 'true' });
      return { allStarMix: settings.allStarMix };
    case 'colorMode':
      if (val === COLOR_MODES.SIGNATURE || val === COLOR_MODES.RETRO) applySettingsPatch({ colorMode: val });
      return { colorMode: settings.colorMode };
    case 'bossMode':
      applySettingsPatch({ bossMode: val === true || val === 'true' });
      return { bossMode: settings.bossMode };
    case 'suppressWhenFocused':
      applySettingsPatch({ suppressWhenFocused: val === true || val === 'true' });
      return { suppressWhenFocused: settings.suppressWhenFocused };
    case 'quietHoursEnabled':
      applySettingsPatch({ quietHoursEnabled: val === true || val === 'true' });
      return { quietHoursEnabled: settings.quietHoursEnabled };
    case 'palette':
      if (PALETTES[val]) applySettingsPatch({ palette: val });
      return { palette: settings.palette };
    case 'formation':
      if (Object.values(FORMATIONS).includes(val)) applySettingsPatch({ formation: val });
      return { formation: settings.formation };
    case 'antiDisturb':
      if (Object.values(ANTI_DISTURB_MODES).includes(val)) applySettingsPatch({ antiDisturb: val });
      return { antiDisturb: settings.antiDisturb };
    case 'scale': {
      const n = Number(val);
      if (VALID_SCALES.includes(n)) applySettingsPatch({ scale: n });
      return { scale: settings.scale };
    }
    case 'poke':
      broadcast('pet:cue', { type: 'poke', id: String(val || '__home__') });
      return { poked: true };
    case 'sound':
      applySettingsPatch({ soundEnabled: val === true || val === 'true' });
      return { soundEnabled: settings.soundEnabled };
    case 'typingSensor':
      applySettingsPatch({ typingSensor: val === true || val === 'true' });
      return { typingSensor: settings.typingSensor };
    case 'focus':
      if (sensor) sensor.focusAntigravity();
      return { focused: true };
    case 'idleMode':
      broadcast('pet:cue', { type: 'sim_idle', mode: String(val || 'wake') });
      return { idleMode: String(val || 'wake') };
    case 'quit':
      isQuitting = true;
      setTimeout(() => app.quit(), 60);
      return { quitting: true };
    default:
      return { ignored: true };
  }
}

function registerIpc() {
  ipcMain.on('overlay:hit-rects', (_e, rects) => {
    hitRects = Array.isArray(rects) ? rects : [];
  });

  ipcMain.on('overlay:dragging', (_e, active) => {
    isDraggingOverlay = Boolean(active);
    if (overlayWin && !overlayWin.isDestroyed() && isDraggingOverlay && ignoringMouse) {
      ignoringMouse = false;
      overlayWin.setIgnoreMouseEvents(false);
    }
  });

  ipcMain.on('pet:focus-antigravity', () => {
    if (sensor) sensor.focusAntigravity();
  });

  ipcMain.on('pet:context-menu', () => {
    const menu = Menu.buildFromTemplate(buildContextMenuTemplate());
    menu.popup({ window: overlayWin || undefined });
  });

  ipcMain.on('app:open-simulator', () => openSimulatorWindow());
  ipcMain.on('app:open-quick-dispatch', (_e, anchor) => openQuickDispatchWindow(anchor));
  ipcMain.on('app:close-quick-dispatch', () => closeQuickDispatchWindow());

  ipcMain.handle('dispatch:status', () => ({
    connected: Boolean(lsBridge.address && lsBridge.csrfToken),
    hasProject: Boolean(lsBridge.projectId)
  }));

  ipcMain.handle('dispatch:submit', async (_e, payload) => {
    const res = await createConversation(lsBridge, payload || {});
    if (res.ok) {
      broadcast('pet:cue', {
        type: 'dispatched',
        conversationId: res.conversationId,
        prompt: String((payload && payload.prompt) || '').slice(0, 26)
      });
    }
    return res;
  });

  ipcMain.on('pet:save-pos', (_e, data) => {
    if (data && data.groupId && data.pos) {
      freePositions[data.groupId] = { x: Math.round(data.pos.x), y: Math.round(data.pos.y) };
      saveSettings();
    }
  });

  ipcMain.handle('app:get-state', () => ({
    snapshot: coordinator.getSnapshot(),
    settings,
    freePositions,
    workArea: getWorkArea(),
    port: DEFAULT_PORT
  }));

  ipcMain.handle('settings:update', (_e, patch) => applySettingsPatch(patch));

  ipcMain.handle('sim:event', (_e, payload) => {
    coordinator.handleEvent(payload);
    return coordinator.getSnapshot();
  });

  ipcMain.handle('sim:typing', (_e, data) => {
    simTypingOverride = {
      active: Boolean(data && data.active),
      rate: Number(data && data.rate) || 4.0
    };
    return simTypingOverride;
  });

  ipcMain.handle('sim:idle-mode', (_e, mode) => {
    broadcast('pet:cue', { type: 'sim_idle', mode: String(mode || 'wake') });
    return { mode };
  });

  ipcMain.handle('app:control', (_e, data) => handleControlRequest(data || {}));
}

// Single-instance guard
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (argv.includes('--open-simulator')) {
      openSimulatorWindow();
    } else if (!settings.visible) {
      applySettingsPatch({ visible: true });
    }
  });

  app.whenReady().then(async () => {
    loadSettings();

    coordinator = new TaskCoordinator();
    coordinator.on('change', (snap) => broadcast('state:snapshot', snap));
    coordinator.on('cue', (cue) => broadcast('pet:cue', cue));

    sensor = new WinSensorBridge();
    sensor.start(settings.typingSensor);

    httpServer = new LocalHttpServer({
      port: DEFAULT_PORT,
      coordinator,
      onControl: handleControlRequest,
      onLsBridge: (info) => {
        if (info && info.address && info.csrfToken) {
          lsBridge = {
            address: String(info.address),
            csrfToken: String(info.csrfToken),
            projectId: String(info.projectId || lsBridge.projectId || '')
          };
        }
      },
      getLsConnected: () => Boolean(lsBridge.address && lsBridge.csrfToken),
      getSettings: () => settings
    });
    try {
      await httpServer.start();
    } catch (err) {
      console.error('[ag-pixel-pet] HTTP server failed:', err.message);
    }

    registerIpc();
    createTray();
    createOverlayWindow();
    startTelemetryLoop();

    try {
      globalShortcut.register(HOTKEY, () => toggleVisibility());
    } catch {
      // hotkey already registered elsewhere
    }

    screen.on('display-metrics-changed', () => syncOverlayBounds());
    screen.on('display-added', () => syncOverlayBounds());
    screen.on('display-removed', () => syncOverlayBounds());

    if (process.argv.includes('--open-simulator')) {
      openSimulatorWindow();
    }
  });

  app.on('window-all-closed', (e) => {
    if (!isQuitting) e.preventDefault();
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (cursorPollTimer) clearInterval(cursorPollTimer);
    if (sensor) sensor.stop();
    if (httpServer) httpServer.stop();
    if (coordinator) coordinator.destroy();
  });
}
