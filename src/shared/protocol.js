'use strict';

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
  CELEBRATE: 'celebrate'
};

const DEFAULT_SETTINGS = {
  palette: 'dmg',
  scale: 2, // 2 => 64px, 3 => 96px
  formation: FORMATIONS.BOTTOM_LINEUP,
  antiDisturb: ANTI_DISTURB_MODES.HYBRID,
  typingSensor: true,
  soundEnabled: false,
  autoLaunch: true,
  visible: true,
  maxVisibleGroups: MAX_VISIBLE_GROUPS
};

module.exports = {
  DEFAULT_PORT,
  MAX_VISIBLE_GROUPS,
  FORMATIONS,
  ANTI_DISTURB_MODES,
  PET_STATES,
  DEFAULT_SETTINGS
};
