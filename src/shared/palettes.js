'use strict';

/**
 * Retro Tamagotchi / GameBoy 4-tone + high-contrast palettes.
 * Sprite color indices:
 *   0 = transparent
 *   1 = outline (deepest ink, guarantees visibility on light & dark wallpapers)
 *   2 = shadow  (mid-dark tone / eyes / shading)
 *   3 = body    (primary LCD character fill)
 *   4 = highlight (brightest LCD sheen / cheeks / badge text)
 *   5 = accent  (low-saturation retro highlight / active pip)
 *   6 = alert   (muted retro brick-red for errors / exclamation)
 */
const PALETTES = {
  dmg: {
    id: 'dmg',
    name: 'GameBoy 经典豆绿',
    shortName: 'DMG 豆绿',
    sprite: {
      1: '#0f380f',
      2: '#306230',
      3: '#8bac0f',
      4: '#c8df6a',
      5: '#1e4d1e',
      6: '#8f2c1e'
    },
    ui: {
      bg: '#c4d878',
      bgDeep: '#a6be54',
      border: '#0f380f',
      text: '#0f380f',
      muted: '#306230',
      barTrack: '#9bbc0f',
      barFill: '#0f380f',
      badgeBg: '#0f380f',
      badgeText: '#c8df6a',
      subBadgeBg: '#306230',
      subBadgeText: '#c8df6a',
      alertBg: '#8f2c1e',
      alertText: '#f5f2d8',
      tether: '#306230'
    }
  },
  pocket: {
    id: 'pocket',
    name: 'GameBoy Pocket 暖灰',
    shortName: 'Pocket 暖灰',
    sprite: {
      1: '#1a1e1b',
      2: '#5a6159',
      3: '#c2c8bc',
      4: '#eef2e8',
      5: '#394039',
      6: '#a6342e'
    },
    ui: {
      bg: '#ecefe6',
      bgDeep: '#d4dacd',
      border: '#1a1e1b',
      text: '#1a1e1b',
      muted: '#5a6159',
      barTrack: '#c9cfc2',
      barFill: '#1a1e1b',
      badgeBg: '#1a1e1b',
      badgeText: '#eef2e8',
      subBadgeBg: '#5a6159',
      subBadgeText: '#eef2e8',
      alertBg: '#a6342e',
      alertText: '#f7f5f0',
      tether: '#5a6159'
    }
  },
  dark: {
    id: 'dark',
    name: '暗黑单色 (Dark Mono)',
    shortName: '暗黑单色',
    sprite: {
      1: '#0d1015',
      2: '#5c6675',
      3: '#c5ceda',
      4: '#f3f6fa',
      5: '#8ea4c2',
      6: '#d45d5d'
    },
    ui: {
      bg: '#181c22',
      bgDeep: '#242a33',
      border: '#c5ceda',
      text: '#eef2f7',
      muted: '#8f9aa8',
      barTrack: '#2d3440',
      barFill: '#eef2f7',
      badgeBg: '#eef2f7',
      badgeText: '#14181e',
      subBadgeBg: '#4c5664',
      subBadgeText: '#eef2f7',
      alertBg: '#c94a4a',
      alertText: '#fff5f5',
      tether: '#8f9aa8'
    }
  }
};

/**
 * 6 curated low-saturation GameBoy Color / Tamagotchi cartridge tints for parallel tasks (#1..#6+).
 * Top-level tasks receive distinct colors so users can tell parallel tasks apart at a glance;
 * subagents inherit their parent task's color family.
 */
const TASK_TINTS = [
  {
    id: 'olive',
    name: '经典豆绿',
    sprite: { 1: '#0f380f', 2: '#306230', 3: '#8bac0f', 4: '#c8df6a', 5: '#1e4d1e', 6: '#8f2c1e' },
    lightUi: {
      bg: '#c8dc80', bgDeep: '#adc45e', border: '#0f380f', text: '#0f380f', muted: '#306230',
      barTrack: '#a6c24a', barFill: '#0f380f', badgeBg: '#0f380f', badgeText: '#c8df6a',
      subBadgeBg: '#306230', subBadgeText: '#c8df6a', alertBg: '#8f2c1e', alertText: '#f5f2d8', tether: '#306230'
    },
    darkUi: {
      bg: '#181e18', bgDeep: '#222b22', border: '#9bbd28', text: '#ebf5d3', muted: '#99b086',
      barTrack: '#293626', barFill: '#a6c930', badgeBg: '#8bac0f', badgeText: '#0f240f',
      subBadgeBg: '#3c5922', subBadgeText: '#dff29b', alertBg: '#c94a4a', alertText: '#fff5f5', tether: '#8bac0f'
    }
  },
  {
    id: 'teal',
    name: '复古青蓝',
    sprite: { 1: '#0f2d38', 2: '#2b6173', 3: '#63a9bd', 4: '#b4e1ed', 5: '#1b4957', 6: '#a6342e' },
    lightUi: {
      bg: '#cde6ee', bgDeep: '#aecfd9', border: '#0f2d38', text: '#0f2d38', muted: '#2b6173',
      barTrack: '#96c5d4', barFill: '#0f2d38', badgeBg: '#0f2d38', badgeText: '#b4e1ed',
      subBadgeBg: '#2b6173', subBadgeText: '#d9f2fa', alertBg: '#a6342e', alertText: '#f7f5f0', tether: '#2b6173'
    },
    darkUi: {
      bg: '#161e24', bgDeep: '#202b33', border: '#6db5ca', text: '#e3f4f9', muted: '#89aebc',
      barTrack: '#253540', barFill: '#7bc3d6', badgeBg: '#63a9bd', badgeText: '#0c2028',
      subBadgeBg: '#2b5968', subBadgeText: '#ccecf5', alertBg: '#c94a4a', alertText: '#fff5f5', tether: '#63a9bd'
    }
  },
  {
    id: 'amber',
    name: '拓麻琥珀',
    sprite: { 1: '#3b2508', 2: '#855817', 3: '#d9a441', 4: '#f5d98e', 5: '#633e0b', 6: '#a6342e' },
    lightUi: {
      bg: '#f2e0ad', bgDeep: '#dec787', border: '#3b2508', text: '#3b2508', muted: '#7a5014',
      barTrack: '#d9bc6c', barFill: '#3b2508', badgeBg: '#3b2508', badgeText: '#f5d98e',
      subBadgeBg: '#855817', subBadgeText: '#fff1c9', alertBg: '#a6342e', alertText: '#f7f5f0', tether: '#855817'
    },
    darkUi: {
      bg: '#221d15', bgDeep: '#2e271c', border: '#e0ad4c', text: '#faf0d7', muted: '#bda780',
      barTrack: '#3b3222', barFill: '#e8bc64', badgeBg: '#d9a441', badgeText: '#261704',
      subBadgeBg: '#735017', subBadgeText: '#fae6b4', alertBg: '#c94a4a', alertText: '#fff5f5', tether: '#d9a441'
    }
  },
  {
    id: 'coral',
    name: '复古珊瑚',
    sprite: { 1: '#3d1519', 2: '#8a3b42', 3: '#d67478', 4: '#f5b8ba', 5: '#69252b', 6: '#b52424' },
    lightUi: {
      bg: '#f3cfd1', bgDeep: '#dfb1b3', border: '#3d1519', text: '#3d1519', muted: '#7d343a',
      barTrack: '#db9a9d', barFill: '#3d1519', badgeBg: '#3d1519', badgeText: '#f5b8ba',
      subBadgeBg: '#8a3b42', subBadgeText: '#ffe0e2', alertBg: '#b52424', alertText: '#fff5f5', tether: '#8a3b42'
    },
    darkUi: {
      bg: '#24181a', bgDeep: '#302023', border: '#df8286', text: '#fae6e7', muted: '#bf9396',
      barTrack: '#3d282c', barFill: '#e69195', badgeBg: '#d67478', badgeText: '#2b0d10',
      subBadgeBg: '#733137', subBadgeText: '#fad2d4', alertBg: '#d45d5d', alertText: '#fff5f5', tether: '#d67478'
    }
  },
  {
    id: 'lavender',
    name: '复古淡紫',
    sprite: { 1: '#22183d', 2: '#56428a', 3: '#9884cf', 4: '#d1c5f5', 5: '#3e2d6b', 6: '#a6342e' },
    lightUi: {
      bg: '#dcd5f2', bgDeep: '#c3b8e3', border: '#22183d', text: '#22183d', muted: '#523f85',
      barTrack: '#b0a0db', barFill: '#22183d', badgeBg: '#22183d', badgeText: '#d1c5f5',
      subBadgeBg: '#56428a', subBadgeText: '#ece6ff', alertBg: '#a6342e', alertText: '#f7f5f0', tether: '#56428a'
    },
    darkUi: {
      bg: '#1c1926', bgDeep: '#272336', border: '#a592db', text: '#eee9fa', muted: '#a196bd',
      barTrack: '#312b45', barFill: '#b5a4e6', badgeBg: '#9884cf', badgeText: '#171029',
      subBadgeBg: '#4c3b7a', subBadgeText: '#dfd6fa', alertBg: '#c94a4a', alertText: '#fff5f5', tether: '#9884cf'
    }
  },
  {
    id: 'mint',
    name: '复古薄荷',
    sprite: { 1: '#0d3326', 2: '#287058', 3: '#5cb896', 4: '#ace8d1', 5: '#1a523f', 6: '#a6342e' },
    lightUi: {
      bg: '#c7eadc', bgDeep: '#a7d6c3', border: '#0d3326', text: '#0d3326', muted: '#236650',
      barTrack: '#8bc9b1', barFill: '#0d3326', badgeBg: '#0d3326', badgeText: '#ace8d1',
      subBadgeBg: '#287058', subBadgeText: '#daf7ec', alertBg: '#a6342e', alertText: '#f7f5f0', tether: '#287058'
    },
    darkUi: {
      bg: '#15211d', bgDeep: '#1e2e28', border: '#66c4a1', text: '#e3f7ef', muted: '#8ab5a4',
      barTrack: '#243b33', barFill: '#7dd4b3', badgeBg: '#5cb896', badgeText: '#0a241b',
      subBadgeBg: '#245e49', subBadgeText: '#caf2e3', alertBg: '#c94a4a', alertText: '#fff5f5', tether: '#5cb896'
    }
  }
];

function getPalette(id) {
  return PALETTES[id] || PALETTES.dmg;
}

/**
 * Resolve palette for a specific task number.
 * - taskNumber <= 0 (idle companion pet): uses the user's selected base theme palette.
 * - taskNumber >= 1 (active task & its subagents): assigns a distinct retro cartridge color
 *   while honoring light (dmg/pocket) vs dark (dark) UI readability.
 */
function getTaskPalette(basePaletteId, taskNumber) {
  const base = getPalette(basePaletteId);
  if (!taskNumber || taskNumber <= 0) return base;
  const tint = TASK_TINTS[(taskNumber - 1) % TASK_TINTS.length];
  return {
    id: `${base.id}:${tint.id}`,
    tintId: tint.id,
    name: tint.name,
    sprite: tint.sprite,
    ui: base.id === 'dark' ? tint.darkUi : tint.lightUi
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { PALETTES, TASK_TINTS, getPalette, getTaskPalette };
}
if (typeof window !== 'undefined') {
  window.AgPalettes = { PALETTES, TASK_TINTS, getPalette, getTaskPalette };
}
