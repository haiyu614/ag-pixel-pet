'use strict';

(function () {
const DEFAULT_PORT = 47921;
const MAX_VISIBLE_GROUPS = 5;

const FORMATIONS = {
  BOTTOM_LINEUP: 'bottom_lineup',
  RIGHT_STACK: 'right_stack',
  FREE_SCATTER: 'free_scatter'
};

const ANTI_DISTURB_MODES = {
  HYBRID: 'hybrid',
  DODGE: 'dodge',
  GHOST: 'ghost',
  OFF: 'off'
};

const COLOR_MODES = {
  SIGNATURE: 'signature',
  RETRO: 'retro'
};

const PET_STATES = {
  IDLE: 'idle',
  NAP: 'nap',
  PEEKABOO: 'peekaboo',
  LISTENING: 'listening',
  THINKING: 'thinking',
  READING: 'reading',
  DANCING: 'dancing',
  RUNNING: 'running',
  NEEDS_INPUT: 'needs_input',
  CHASE: 'chase',
  ERROR: 'error',
  CANCELED: 'canceled',
  CELEBRATE: 'celebrate',
  POKE: 'poke',
  TEA: 'tea'
};

const DEFAULT_SETTINGS = {
  character: 'uglycat',
  allStarMix: true,
  colorMode: COLOR_MODES.SIGNATURE,
  palette: 'dmg',
  scale: 2, // 48px grid: 1.5 => 72px, 2 => 96px, 2.5 => 120px
  formation: FORMATIONS.BOTTOM_LINEUP,
  antiDisturb: ANTI_DISTURB_MODES.HYBRID,
  suppressWhenFocused: true, // D1: suppress 10s mouse chase & alert sounds when Antigravity is foreground
  bossMode: false,           // D1: one-click minimal status pip mode
  quietHoursEnabled: false,  // D1: optional quiet hours mute & no-chase
  quietHoursStart: 22,
  quietHoursEnd: 8,
  typingSensor: true,
  soundEnabled: false,
  autoLaunch: true,
  visible: true,
  maxVisibleGroups: MAX_VISIBLE_GROUPS
};

/**
 * Pure helper to evaluate whether `date` falls within [startHour, endHour).
 * Handles overnight wrap-around ranges (e.g., 22 -> 8) and daytime ranges (e.g., 13 -> 15).
 */
function isWithinQuietHours(date, startHour, endHour) {
  const s = ((Number(startHour) % 24) + 24) % 24;
  const e = ((Number(endHour) % 24) + 24) % 24;
  if (s === e) return false;
  const hour = (date instanceof Date ? date : new Date()).getHours();
  if (s < e) {
    return hour >= s && hour < e;
  }
  return hour >= s || hour < e;
}

const protocolExports = {
  DEFAULT_PORT,
  MAX_VISIBLE_GROUPS,
  FORMATIONS,
  ANTI_DISTURB_MODES,
  COLOR_MODES,
  PET_STATES,
  DEFAULT_SETTINGS,
  isWithinQuietHours
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = protocolExports;
}
if (typeof window !== 'undefined') {
  window.AgProtocol = protocolExports;
}
})();
