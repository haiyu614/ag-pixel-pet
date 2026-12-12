'use strict';

(function () {
/**
 * 7 High-Detail 48x48 Retro Pixel Character Renderers for Ag Pixel Pet v1.1.
 *
 * Includes full animation state coverage across all 7 characters:
 *   idle, nap, peekaboo, edge_peek, listening (+fastTyping dizzy easter egg),
 *   thinking, reading, dancing, running, chase, needs_input, error, canceled,
 *   celebrate, dodge, poke, tea + gentle cursor eye-tracking (eyeDx, eyeDy).
 *
 * UglyCat hybrid design (approved by user):
 *   - Core poses strictly 1:1 from user's 4 reference photos (v4):
 *       blank_sit (idle/reading/canceled/error), loaf_lie (nap),
 *       tilt_sit (listening/thinking/needs_input), serious_stand (running)
 *   - Interactive & high-energy animation uses v6 Toy-Car Ride (dancing/celebrate/chase/poke/dodge)!
 *
 * Palette index convention (supports BOTH rich Signature Colors AND 4-tone DMG/Pocket/Dark):
 *   0  = transparent
 *   1  = outline      (deepest ink)
 *   2  = shadow       (body darker shading)
 *   3  = body         (primary body fill)
 *   4  = highlight    (bright shine / cream belly / muzzle)
 *   5  = accentA      (green iris / leaf / visor / silver chain)
 *   6  = alert        (red tongue / orange / red collar / red car seat)
 *   7  = detailDark   (olive-brown hands & feet / dark wheels / dark collar / dark muzzle)
 *   8  = detailMid    (mid-brown / cowboy hat / shading)
 *   9  = accentB      (teal collar buckle / special prop accent)
 *   10 = pureWhite    (crisp white for sclera / teeth / glints / heart highlight)
 *   11 = mouthDark    (deep maroon mouth interior / soft pink nose & inner ear)
 *   12 = eyeRim       (soft watery cool-hazel eye rim)
 *   13 = deepPupil    (deep glossy black pupil)
 *   14 = bumperYellow (toy car yellow bumper)
 *   15 = wheelBlue    (toy car bright blue steering wheel)
 */

const GRID = 48;

const CHARACTER_LIST = [
  { id: 'uglycat',  name: '抽象丑橘猫',   en: 'UglyCat',  desc: 'v4 四姿 1:1 复刻 + 互动/庆祝/追鼠标飙玩具车彩蛋' },
  { id: 'derpfrog', name: '抽象胖蛙',     en: 'DerpFrog', desc: '蛋梨头身 + 绿框大眼 + 捧腹露牙狂笑' },
  { id: 'ferris',   name: 'Rust 小螃蟹',  en: 'Ferris',   desc: 'CC0 开源顶流，波浪壳 + 双钳开合' },
  { id: 'gopher',   name: 'Go 地鼠',      en: 'Gopher',   desc: 'CC BY 4.0，呆萌大眼 + 两颗白门牙' },
  { id: 'dino',     name: '像素小恐龙',   en: 'Dino',     desc: 'BSD 致敬离线小霸王龙' },
  { id: 'capy',     name: '顶橘卡皮巴拉', en: 'Capy',     desc: '情绪稳定水豚 + 头顶圆润小橘子' },
  { id: 'bitbun',   name: '团子耳宠',     en: 'BitBun',   desc: '经典原创复古掌机双耳团子' }
];

const CHARACTER_IDS = CHARACTER_LIST.map((c) => c.id);

const SIGNATURE_PALETTES = {
  uglycat: {
    sprite: {
      1: '#3d2e26', 2: '#d6ae84', 3: '#efd7b9', 4: '#faf1e6',
      5: '#c8d2dc', 6: '#c93c3c', 7: '#2b2e34', 8: '#94633e',
      9: '#39a398', 10: '#ffffff', 11: '#d9918b',
      12: '#857369', 13: '#140f0d', 14: '#ebb038', 15: '#2c7be5'
    }
  },
  derpfrog: {
    sprite: {
      1: '#2b1e08', 2: '#e6a817', 3: '#ffd22b', 4: '#f7e4c1',
      5: '#76c442', 6: '#d94b4b', 7: '#6b5b2a', 8: '#9c8338',
      9: '#52a331', 10: '#ffffff', 11: '#4d1414',
      12: '#6b5b2a', 13: '#140e06', 14: '#ffd22b', 15: '#76c442'
    }
  },
  ferris: {
    sprite: {
      1: '#301008', 2: '#b3381e', 3: '#eb5e34', 4: '#ffbfa8',
      5: '#2b6173', 6: '#d92b2b', 7: '#7d2210', 8: '#ff8a5c',
      9: '#ffd166', 10: '#ffffff', 11: '#4a120a',
      12: '#7d2210', 13: '#1c0905', 14: '#ffd166', 15: '#2b6173'
    }
  },
  gopher: {
    sprite: {
      1: '#0e2833', 2: '#46a3bd', 3: '#74d7eb', 4: '#f0dfbe',
      5: '#1d4f63', 6: '#d94c4c', 7: '#357b91', 8: '#d9c096',
      9: '#ffd166', 10: '#ffffff', 11: '#3d1c1c',
      12: '#357b91', 13: '#091820', 14: '#ffd166', 15: '#46a3bd'
    }
  },
  dino: {
    sprite: {
      1: '#141714', 2: '#474f47', 3: '#6c756c', 4: '#d4dbd2',
      5: '#8bac0f', 6: '#d94848', 7: '#333833', 8: '#929c91',
      9: '#ffd166', 10: '#ffffff', 11: '#2e1616',
      12: '#474f47', 13: '#0e110e', 14: '#ffd166', 15: '#8bac0f'
    }
  },
  capy: {
    sprite: {
      1: '#26180d', 2: '#7a5638', 3: '#b5885e', 4: '#e8d3b8',
      5: '#4da342', 6: '#f2891d', 7: '#593b24', 8: '#966c47',
      9: '#ffd06b', 10: '#ffffff', 11: '#3d2214',
      12: '#593b24', 13: '#1a1008', 14: '#ffd06b', 15: '#4da342'
    }
  },
  bitbun: {
    sprite: {
      1: '#0f380f', 2: '#306230', 3: '#8bac0f', 4: '#c8df6a',
      5: '#1e4d1e', 6: '#8f2c1e', 7: '#234a23', 8: '#5a8220',
      9: '#b0cf4a', 10: '#eef7c3', 11: '#1a2e0f',
      12: '#306230', 13: '#0f380f', 14: '#c8df6a', 15: '#1e4d1e'
    }
  }
};

/**
 * Convert a 4-tone GameBoy/Pocket/Dark/Task-tint palette into full 15-index sprite lookup
 * so every 48x48 character renders cleanly in monochrome retro themes too.
 */
function expandRetroPalette(pal) {
  if (!pal) return SIGNATURE_PALETTES.bitbun;
  const s = pal.sprite || pal;
  if (s[15]) return pal;
  return {
    ...pal,
    sprite: {
      1: s[1],
      2: s[2],
      3: s[3],
      4: s[4],
      5: s[5] || s[2],
      6: s[6] || s[1],
      7: s[2],
      8: s[2],
      9: s[5] || s[3],
      10: s[4],
      11: s[1],
      12: s[2],
      13: s[1],
      14: s[4],
      15: s[5] || s[3]
    }
  };
}

/**
 * Resolve which character renders for a given task slot.
 * - taskNumber <= 1 (home companion or #1 task): uses user's chosen `character`.
 * - taskNumber >= 2: if `allStarMix` is enabled, cycles cleanly through the remaining 6 stars!
 */
function resolveCharacterForTask(settings, taskNumber) {
  const primary = CHARACTER_IDS.includes(settings && settings.character) ? settings.character : 'uglycat';
  if (!taskNumber || taskNumber <= 1 || !settings || settings.allStarMix === false) {
    return primary;
  }
  const rest = CHARACTER_IDS.filter((id) => id !== primary);
  const idx = (taskNumber - 2) % rest.length;
  return rest[idx] || primary;
}

/**
 * Resolve sprite + UI palette honoring Signature Color vs Retro Mono colorMode.
 */
function resolvePetPalette(basePalette, taskPalette, characterId, colorMode) {
  const uiPal = taskPalette || basePalette;
  if (colorMode === 'retro') {
    return expandRetroPalette(uiPal);
  }
  const sig = SIGNATURE_PALETTES[characterId] || SIGNATURE_PALETTES.uglycat;
  return {
    ...uiPal,
    sprite: sig.sprite
  };
}

function createBuffer() {
  return new Uint8Array(GRID * GRID);
}

function setPx(buf, x, y, c) {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || xi >= GRID || yi < 0 || yi >= GRID) return;
  buf[yi * GRID + xi] = c;
}

function drawRect(buf, x, y, w, h, c) {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  for (let dy = 0; dy < Math.round(h); dy++) {
    for (let dx = 0; dx < Math.round(w); dx++) {
      setPx(buf, x0 + dx, y0 + dy, c);
    }
  }
}

function fillEllipse(buf, cx, cy, rx, ry, c, condFn) {
  const x0 = Math.floor(cx - rx - 1);
  const x1 = Math.ceil(cx + rx + 1);
  const y0 = Math.floor(cy - ry - 1);
  const y1 = Math.ceil(cy + ry + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1.0) {
        if (!condFn || condFn(x, y, nx, ny)) {
          setPx(buf, x, y, c);
        }
      }
    }
  }
}

function drawLine(buf, x0, y0, x1, y1, c, thickness = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    if (thickness <= 1) setPx(buf, x, y, c);
    else fillEllipse(buf, x, y, thickness * 0.55, thickness * 0.55, c);
  }
}

function fillTriangle(buf, x1, y1, x2, y2, x3, y3, c) {
  const minX = Math.floor(Math.min(x1, x2, x3));
  const maxX = Math.ceil(Math.max(x1, x2, x3));
  const minY = Math.floor(Math.min(y1, y2, y3));
  const maxY = Math.ceil(Math.max(y1, y2, y3));
  const sign = (px, py, ax, ay, bx, by) => (px - bx) * (ay - by) - (ax - bx) * (py - by);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const d1 = sign(x, y, x1, y1, x2, y2);
      const d2 = sign(x, y, x2, y2, x3, y3);
      const d3 = sign(x, y, x3, y3, x1, y1);
      const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
      const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
      if (!(hasNeg && hasPos)) setPx(buf, x, y, c);
    }
  }
}

function drawPattern(buf, ox, oy, lines, colorMap) {
  for (let r = 0; r < lines.length; r++) {
    const line = lines[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '.' || ch === ' ') continue;
      const idx = colorMap[ch];
      if (idx) setPx(buf, ox + c, oy + r, idx);
    }
  }
}

function applyOutline(buf) {
  const copy = new Uint8Array(buf);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (copy[y * GRID + x] !== 0) continue;
      for (let d = 0; d < 4; d++) {
        const nx = x + dirs[d][0];
        const ny = y + dirs[d][1];
        if (nx >= 0 && nx < GRID && ny >= 0 && ny < GRID && copy[ny * GRID + nx] >= 2) {
          buf[y * GRID + x] = 1;
          break;
        }
      }
    }
  }
}

function flipHorizontal(buf) {
  const flipped = createBuffer();
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      flipped[y * GRID + (GRID - 1 - x)] = buf[y * GRID + x];
    }
  }
  return flipped;
}

function drawStatusBadge(buf, state, frame, isError, fastTyping) {
  if (state === 'dancing') {
    const nx = frame % 2 === 0 ? 39 : 2;
    const ny = frame % 2 === 0 ? 1 : 2;
    drawPattern(buf, nx, ny, [
      '..11111',
      '..1www1',
      '..1w111',
      '..1w1..',
      '111w1..',
      '1www1..',
      '1111...'
    ], { '1': 1, 'w': 10 });
  } else if (state === 'needs_input' || state === 'alert') {
    const hop = frame % 2 === 0 ? 0 : 1;
    drawPattern(buf, 38, hop, [
      '11111111',
      '1wwwwww1',
      '1w1111w1',
      '1w1ww1w1',
      '1www11w1',
      '1ww1www1',
      '1wwwwww1',
      '1ww1www1',
      '11111111'
    ], { '1': 1, 'w': 10 });
    const fx = frame % 2 === 0 ? 1 : 2;
    drawPattern(buf, fx, 2, [
      '16661',
      '16w61',
      '16661',
      '11111',
      '1....',
      '1....',
      '1....'
    ], { '1': 1, '6': 6, 'w': 10 });
  } else if (state === 'chase') {
    const hop = frame % 2 === 0 ? 0 : 1;
    drawPattern(buf, 38, hop, [
      '1111111',
      '1wwwww1',
      '1w111w1',
      '1www1w1',
      '1ww1ww1',
      '1wwwww1',
      '1ww1ww1',
      '1111111'
    ], { '1': 1, 'w': 10 });
    // Tiny speed dust puff behind wheels/feet
    const dx = frame % 2 === 0 ? 1 : 3;
    drawPattern(buf, dx, 41, ['.11', '1w1', '.11'], { '1': 2, 'w': 10 });
  } else if (state === 'error' || (state === 'alert' && isError)) {
    const orbit = frame % 4;
    const spots = [[8, 1], [22, 0], [36, 1], [22, 3]];
    const p1 = spots[orbit];
    const p2 = spots[(orbit + 2) % 4];
    drawPattern(buf, p1[0], p1[1], ['..6..', '.6w6.', '6www6', '.6w6.', '..6..'], { '6': 6, 'w': 10 });
    drawPattern(buf, p2[0], p2[1], ['.1.', '161', '.1.'], { '1': 1, '6': 6 });
    drawPattern(buf, 42, 12 + (frame % 2), ['.1.', '1w1', '1w1', '.1.'], { '1': 1, 'w': 10 });
  } else if (state === 'celebrate') {
    const yOff = frame % 2 === 0 ? 0 : 1;
    drawPattern(buf, 2, 2 + yOff, ['.1.', '1w1', '.1.'], { '1': 1, 'w': 10 });
    drawPattern(buf, 42, 1 - yOff, ['.1.', '1w1', '.1.'], { '1': 1, 'w': 10 });
    drawPattern(buf, 38, 6 + yOff, ['.6.', '6w6', '.6.'], { '6': 6, 'w': 10 });
  } else if (state === 'poke') {
    // Cute floating pixel heart on poke/click!
    const hy = frame % 2 === 0 ? 1 : 0;
    drawPattern(buf, 37, hy, [
      '.11.11.',
      '1661661',
      '16w6661',
      '1666661',
      '.16661.',
      '..161..',
      '...1...'
    ], { '1': 1, '6': 6, 'w': 10 });
  } else if (state === 'tea') {
    // Cozy steaming pixel teacup during calm idle break!
    const sy = frame % 2 === 0 ? 0 : 1;
    drawPattern(buf, 37, 30 + sy, ['.w.', 'w..', '.w.'], { 'w': 10 });
    drawPattern(buf, 35, 34, [
      '11111111..',
      '1wwwwww111',
      '1w6666w1.1',
      '1wwwwww111',
      '.1wwww1...',
      '..1111....'
    ], { '1': 1, '6': 6, 'w': 10 });
  } else if (state === 'reading') {
    // Crisp open pixel book in front
    drawPattern(buf, 16, 33, [
      '1111111111111111',
      '1wwwwww11wwwwww1',
      '1w2222w11w2222w1',
      '1wwwwww11wwwwww1',
      '1w2222w11w2222w1',
      '1wwwwww11wwwwww1',
      '1111111111111111'
    ], { '1': 1, '2': 2, 'w': 10 });
  } else if (state === 'canceled') {
    // Calm sigh cloud drifting up
    const sy = frame % 2 === 0 ? 4 : 3;
    drawPattern(buf, 38, sy, [
      '.111.',
      '1www1',
      '1w2w1',
      '.111.'
    ], { '1': 1, '2': 2, 'w': 10 });
  } else if (state === 'listening') {
    const ph = frame % 3;
    drawPattern(buf, 1, 10, ['..1', '.w1', '.w1', '..1'], { '1': 1, 'w': 10 });
    if (ph >= 1) drawPattern(buf, 4, 8, ['.1', 'w1', 'w1', 'w1', '.1'], { '1': 1, 'w': 10 });
    if (fastTyping) {
      // Fast-typing (>5 keys/s) cute dizzy speed stars easter egg!
      const orbit = frame % 4;
      const pts = [[10, 1], [23, 0], [36, 1], [23, 3]];
      const s1 = pts[orbit];
      const s2 = pts[(orbit + 2) % 4];
      drawPattern(buf, s1[0], s1[1], ['.1.', '1w1', '.1.'], { '1': 6, 'w': 10 });
      drawPattern(buf, s2[0], s2[1], ['.1.', '1w1', '.1.'], { '1': 1, 'w': 10 });
    }
  } else if (state === 'thinking') {
    drawPattern(buf, 39, 1, ['.1111.', '1wwww1', '1w11w1', '1ww1w1', '.1111.', '..1w1.'], { '1': 1, 'w': 10 });
  } else if (state === 'nap') {
    // Crisp animated double Z z sleeping badge clearly visible on both dark & light wallpapers
    const shift = frame % 2 === 0 ? 0 : -1;
    drawPattern(buf, 36, 4 + shift, [
      '1111111',
      '1wwwww1',
      '1111w11',
      '..1w1..',
      '.1w1111',
      '1wwwww1',
      '1111111'
    ], { '1': 1, 'w': 10 });
    drawPattern(buf, 28, 12 - shift, [
      '111111',
      '1wwww1',
      '111w11',
      '11w111',
      '1wwww1',
      '111111'
    ], { '1': 1, 'w': 10 });
  } else if (state === 'dodge') {
    // Cute surprise sweat drop
    drawPattern(buf, 40, 10, ['.1.', '1w1', '1w1', '.1.'], { '1': 1, 'w': 10 });
  }
}

function getPoseOffset(state, frame) {
  let ox = 0;
  let oy = 0;
  if (state === 'idle' || state === 'tea') oy = frame % 4 === 2 ? 1 : 0;
  else if (state === 'nap') oy = frame % 4 < 2 ? 2 : 3;
  else if (state === 'dancing') {
    const f = frame % 4;
    ox = f === 0 ? -1 : f === 2 ? 1 : 0;
    oy = f % 2 === 0 ? -1 : 1;
  } else if (state === 'celebrate' || state === 'poke') oy = frame % 2 === 0 ? -2 : 0;
  else if (state === 'error') { ox = frame % 2 === 0 ? -1 : 1; oy = 1; }
  else if (state === 'needs_input') oy = frame % 2 === 0 ? -1 : 0;
  else if (state === 'running' || state === 'chase' || state === 'dodge') oy = frame % 2 === 0 ? -1 : 0;
  return { ox, oy };
}

// =============================================================================
// 1. UGLYCAT HYBRID (v4 四姿 1:1 复刻为主体 + v6 飙车丑橘为互动/庆祝/追鼠标专属动画!)
// =============================================================================

function drawUglyCatTiltSit(buf, ox, oy, state, frame) {
  const breathe = frame % 4 === 2 ? 1 : 0;
  const hy = oy + breathe;

  // Hindquarters & tucked back paw
  fillEllipse(buf, 19 + ox, 34 + oy, 6.2, 6.8, 3);
  fillEllipse(buf, 16 + ox, 35 + oy, 3.4, 5.2, 2);
  fillEllipse(buf, 21 + ox, 40 + oy, 2.3, 1.5, 2);

  // Slender upright torso & soft chest fur
  fillEllipse(buf, 25 + ox, 29 + oy, 6.8, 7.2, 3);
  fillEllipse(buf, 29 + ox, 28 + oy, 4.2, 6.0, 4);
  drawLine(buf, 24 + ox, 26 + oy, 24 + ox, 30 + oy, 2);
  drawLine(buf, 26 + ox, 27 + oy, 26 + ox, 31 + oy, 8);
  drawLine(buf, 28 + ox, 26 + oy, 28 + ox, 29 + oy, 2);

  // Staggered straight front legs & paws
  drawRect(buf, 28 + ox, 29 + oy, 4, 12, 3);
  drawRect(buf, 31 + ox, 30 + oy, 1, 10, 4);
  fillEllipse(buf, 30.5 + ox, 41.5 + oy, 2.8, 1.7, 4);

  drawRect(buf, 21 + ox, 29 + oy, 4, 14, 3);
  drawRect(buf, 21 + ox, 30 + oy, 2, 12, 4);
  drawRect(buf, 24 + ox, 30 + oy, 1, 12, 2);
  fillEllipse(buf, 23 + ox, 43.5 + oy, 2.8, 1.8, 4);

  // Red collar tucked under jawline
  drawLine(buf, 24 + ox, 24 + oy, 34 + ox, 20 + oy, 6, 2.5);
  drawRect(buf, 25 + ox, 23 + oy, 3, 2, 5);
  setPx(buf, 26 + ox, 25 + oy, 10);

  // Head tilted ~25 deg to camera-left
  fillTriangle(buf, 19 + ox, 13 + hy, 22 + ox, 5 + hy, 27 + ox, 11 + hy, 3);
  fillEllipse(buf, 22.5 + ox, 6.2 + hy, 1.6, 1.5, 3);
  fillTriangle(buf, 21 + ox, 12 + hy, 22 + ox, 7 + hy, 25 + ox, 11 + hy, 11);

  fillTriangle(buf, 30 + ox, 12 + hy, 39 + ox, 10 + hy, 34 + ox, 18 + hy, 3);
  fillEllipse(buf, 38.0 + ox, 11.2 + hy, 1.6, 1.4, 3);
  fillTriangle(buf, 32 + ox, 13 + hy, 37 + ox, 11 + hy, 34 + ox, 16 + hy, 11);

  fillEllipse(buf, 26 + ox, 15 + hy, 8.2, 6.2, 3);
  fillEllipse(buf, 27 + ox, 12 + hy, 6.0, 2.8, 2);
  fillEllipse(buf, 19 + ox, 17 + hy, 3.5, 3.4, 3);
  fillEllipse(buf, 30.5 + ox, 18.2 + hy, 5.2, 4.2, 3);
  fillEllipse(buf, 30.5 + ox, 19.2 + hy, 3.6, 2.5, 4);
  fillEllipse(buf, 21 + ox, 20.5 + hy, 4.2, 3.0, 4);
  setPx(buf, 25 + ox, 11 + hy, 2); setPx(buf, 27 + ox, 12 + hy, 8); setPx(buf, 29 + ox, 12 + hy, 2);

  applyOutline(buf);

  drawLine(buf, 27 + ox, 23 + oy, 33 + ox, 20 + oy, 6, 1.3);
  drawRect(buf, 25 + ox, 23 + oy, 3, 2, 5);
  setPx(buf, 26 + ox, 25 + oy, 10);

  setPx(buf, 22 + ox, 44 + oy, 8); setPx(buf, 24 + ox, 44 + oy, 8);
  setPx(buf, 30 + ox, 42 + oy, 8);

  if (state === 'error') {
    fillEllipse(buf, 18 + ox, 16 + hy, 2.2, 2.0, 10);
    fillEllipse(buf, 27 + ox, 18 + hy, 2.8, 2.0, 10);
    drawLine(buf, 17 + ox, 15 + hy, 19 + ox, 17 + hy, 13); drawLine(buf, 19 + ox, 15 + hy, 17 + ox, 17 + hy, 13);
    drawLine(buf, 25 + ox, 17 + hy, 29 + ox, 19 + hy, 13); drawLine(buf, 29 + ox, 17 + hy, 25 + ox, 19 + hy, 13);
  } else {
    drawPattern(buf, 16 + ox, 14 + hy, [
      '.11.',
      '1wpp',
      '1ppw',
      '.2w.'
    ], { '1': 1, '2': 12, 'w': 10, 'p': 13 });
    drawPattern(buf, 24 + ox, 16 + hy, [
      '.11111.',
      'w2wpp2w',
      'w2pppww',
      '.8w2w8.'
    ], { '1': 1, '2': 12, '8': 8, 'w': 10, 'p': 13 });
  }

  drawRect(buf, 19 + ox, 20 + hy, 2, 2, 11);
  setPx(buf, 18 + ox, 21 + hy, 8);
  setPx(buf, 20 + ox, 22 + hy, 8);
  drawLine(buf, 23 + ox, 22 + hy, 26 + ox, 24 + hy, 10);
  drawLine(buf, 24 + ox, 21 + hy, 28 + ox, 23 + hy, 4);
}

function drawUglyCatLoafLie(buf, ox, oy, state, frame) {
  const breathe = frame % 4 === 2 ? 1 : 0;
  const hy = oy + breathe;

  fillEllipse(buf, 34 + ox, 29 + oy, 9.5, 8.2, 3);
  fillEllipse(buf, 34 + ox, 25 + oy, 8.2, 4.4, 2);
  fillEllipse(buf, 40 + ox, 31 + oy, 3.0, 5.2, 3);

  fillEllipse(buf, 26 + ox, 32 + oy, 10.5, 6.8, 3);
  fillEllipse(buf, 27 + ox, 36 + oy, 9.0, 2.8, 2);
  drawLine(buf, 28 + ox, 28 + oy, 29 + ox, 33 + oy, 2);
  drawLine(buf, 31 + ox, 27 + oy, 32 + ox, 32 + oy, 2);

  drawLine(buf, 17 + ox, 34 + oy, 10 + ox, 39 + oy, 3, 4.0);
  fillEllipse(buf, 9.5 + ox, 39.5 + oy, 3.6, 2.2, 4);

  drawLine(buf, 28 + ox, 36 + oy, 18 + ox, 40.5 + oy, 3, 4.6);
  drawLine(buf, 25 + ox, 38 + oy, 18 + ox, 40 + oy, 4, 2.0);
  fillEllipse(buf, 17.5 + ox, 41 + oy, 4.0, 2.3, 4);

  fillTriangle(buf, 15 + ox, 20 + hy, 9 + ox, 16 + hy, 11 + ox, 24 + hy, 3);
  fillEllipse(buf, 10.2 + ox, 17.2 + hy, 1.6, 1.3, 3);
  fillTriangle(buf, 14 + ox, 20 + hy, 10 + ox, 17 + hy, 11 + ox, 22 + hy, 11);

  fillTriangle(buf, 21 + ox, 20 + hy, 27 + ox, 16 + hy, 25 + ox, 24 + hy, 3);
  fillEllipse(buf, 25.8 + ox, 17.2 + hy, 1.6, 1.3, 3);
  fillTriangle(buf, 22 + ox, 20 + hy, 26 + ox, 17 + hy, 25 + ox, 22 + hy, 11);

  fillEllipse(buf, 18 + ox, 25 + hy, 7.6, 5.8, 3);
  fillEllipse(buf, 18 + ox, 21 + hy, 5.4, 2.2, 2);
  fillEllipse(buf, 12.5 + ox, 26.5 + hy, 3.3, 2.6, 3);
  fillEllipse(buf, 23.5 + ox, 26.5 + hy, 3.3, 2.6, 3);
  fillEllipse(buf, 18 + ox, 28.5 + hy, 4.4, 2.7, 4);
  drawLine(buf, 16 + ox, 20 + hy, 16 + ox, 22 + hy, 2);
  drawLine(buf, 18 + ox, 20 + hy, 18 + ox, 23 + hy, 2);
  drawLine(buf, 20 + ox, 20 + hy, 20 + ox, 22 + hy, 2);

  applyOutline(buf);

  setPx(buf, 8 + ox, 40 + oy, 8); setPx(buf, 10 + ox, 40 + oy, 8);
  setPx(buf, 15 + ox, 42 + oy, 8); setPx(buf, 17 + ox, 42 + oy, 8);

  for (let i = 0; i < 6; i++) {
    const cx = 14 + i * 2 + ox;
    const cy = 32 + (i >= 2 && i <= 3 ? 1 : 0) + oy;
    drawRect(buf, cx, cy, 2, 2, 5);
    setPx(buf, cx, cy, i % 2 === 0 ? 10 : 5);
    setPx(buf, cx + 1, cy + 1, 7);
  }

  if (state === 'nap') {
    drawLine(buf, 13 + ox, 25 + hy, 16 + ox, 25 + hy, 1);
    drawLine(buf, 20 + ox, 25 + hy, 23 + ox, 25 + hy, 1);
  } else {
    drawPattern(buf, 12 + ox, 23 + hy, [
      '.2112',
      'w2wpp',
      '.w22.'
    ], { '1': 1, '2': 12, 'w': 10, 'p': 13 });
    drawPattern(buf, 20 + ox, 23 + hy, [
      '2112.',
      'ppw2w',
      '.22w.'
    ], { '1': 1, '2': 12, 'w': 10, 'p': 13 });
  }

  drawRect(buf, 17 + ox, 27 + hy, 3, 1, 11);
  setPx(buf, 18 + ox, 28 + hy, 11);
  setPx(buf, 18 + ox, 29 + hy, 2);
  drawRect(buf, 17 + ox, 30 + hy, 3, 1, 8);
  drawLine(buf, 9 + ox, 28 + hy, 13 + ox, 28 + hy, 4);
  drawLine(buf, 10 + ox, 30 + hy, 14 + ox, 29 + hy, 10);
  drawLine(buf, 23 + ox, 28 + hy, 27 + ox, 28 + hy, 4);
  drawLine(buf, 22 + ox, 29 + hy, 26 + ox, 30 + hy, 10);
}

function drawUglyCatBlankSit(buf, ox, oy, state, frame, eyeDx) {
  const breathe = frame % 4 === 2 ? 1 : 0;
  const hy = oy + breathe;
  const ex = Math.max(-1, Math.min(1, eyeDx || 0));
  const blink = (state === 'idle' || state === 'tea') && (frame % 18 === 9);

  fillEllipse(buf, 35 + ox, 41 + oy, 3.2, 1.9, 4);
  fillEllipse(buf, 32 + ox, 41 + oy, 2.2, 1.4, 3);

  fillEllipse(buf, 16.5 + ox, 35 + oy, 3.8, 6.0, 2);
  fillEllipse(buf, 31.5 + ox, 35 + oy, 3.8, 6.0, 2);
  fillEllipse(buf, 17.5 + ox, 34 + oy, 2.5, 4.5, 3);
  fillEllipse(buf, 30.5 + ox, 34 + oy, 2.5, 4.5, 3);

  fillEllipse(buf, 24 + ox, 28 + oy, 7.6, 8.0, 3);
  drawRect(buf, 17 + ox, 22 + oy, 14, 13, 3);
  fillEllipse(buf, 21 + ox, 26 + oy, 2.8, 3.2, 4);
  fillEllipse(buf, 27 + ox, 26 + oy, 2.8, 3.2, 4);
  drawLine(buf, 24 + ox, 25 + oy, 24 + ox, 31 + oy, 8);
  fillEllipse(buf, 24 + ox, 32 + oy, 2.6, 2.0, 2);

  drawRect(buf, 18 + ox, 30 + oy, 4, 12, 3);
  drawRect(buf, 18 + ox, 31 + oy, 2, 10, 4);
  fillEllipse(buf, 19.5 + ox, 43 + oy, 2.6, 1.7, 4);

  drawRect(buf, 26 + ox, 30 + oy, 4, 12, 3);
  drawRect(buf, 28 + ox, 31 + oy, 2, 10, 4);
  fillEllipse(buf, 28.5 + ox, 43 + oy, 2.6, 1.7, 4);

  drawRect(buf, 22 + ox, 35 + oy, 4, 9, 0);

  fillTriangle(buf, 17 + ox, 12 + hy, 17 + ox, 5 + hy, 22 + ox, 10 + hy, 3);
  fillEllipse(buf, 18.0 + ox, 6.2 + hy, 1.4, 1.3, 3);
  fillTriangle(buf, 18 + ox, 11 + hy, 18 + ox, 7 + hy, 21 + ox, 10 + hy, 11);

  fillTriangle(buf, 31 + ox, 12 + hy, 31 + ox, 5 + hy, 26 + ox, 10 + hy, 3);
  fillEllipse(buf, 30.0 + ox, 6.2 + hy, 1.4, 1.3, 3);
  fillTriangle(buf, 30 + ox, 11 + hy, 30 + ox, 7 + hy, 27 + ox, 10 + hy, 11);

  fillEllipse(buf, 24 + ox, 14 + hy, 7.8, 5.4, 3);
  fillEllipse(buf, 24 + ox, 10.8 + hy, 5.4, 2.0, 2);
  fillEllipse(buf, 17.8 + ox, 15 + hy, 3.0, 2.7, 3);
  fillEllipse(buf, 30.2 + ox, 15 + hy, 3.0, 2.7, 3);
  fillEllipse(buf, 24 + ox, 16.6 + hy, 4.2, 2.5, 4);
  fillEllipse(buf, 18 + ox, 16.8 + hy, 2.0, 0.9, 2);
  fillEllipse(buf, 30 + ox, 16.8 + hy, 2.0, 0.9, 2);
  drawRect(buf, 21 + ox, 18 + hy, 6, 2, 2);

  applyOutline(buf);

  drawRect(buf, 18 + ox, 20 + hy, 12, 2, 7);
  fillEllipse(buf, 19 + ox, 22 + hy, 1.7, 1.7, 5);
  setPx(buf, 18 + ox, 21 + hy, 10);

  if (state === 'error') {
    fillEllipse(buf, 20 + ox, 13 + hy, 2.2, 1.8, 10);
    fillEllipse(buf, 28 + ox, 13 + hy, 2.2, 1.8, 10);
    drawLine(buf, 19 + ox, 12 + hy, 21 + ox, 14 + hy, 13); drawLine(buf, 21 + ox, 12 + hy, 19 + ox, 14 + hy, 13);
    drawLine(buf, 27 + ox, 12 + hy, 29 + ox, 14 + hy, 13); drawLine(buf, 29 + ox, 12 + hy, 27 + ox, 14 + hy, 13);
  } else if (blink) {
    drawLine(buf, 18 + ox, 13 + hy, 21 + ox, 13 + hy, 1);
    drawLine(buf, 27 + ox, 13 + hy, 30 + ox, 13 + hy, 1);
  } else {
    drawPattern(buf, 17 + ox, 12 + hy, [
      '.211.',
      ex < 0 ? 'wpp2w' : (ex > 0 ? 'w2wpp' : 'w2wpp'),
      ex < 0 ? '.p2w.' : '.w2p.'
    ], { '1': 1, '2': 12, 'w': 10, 'p': 13 });
    drawPattern(buf, 26 + ox, 12 + hy, [
      '.112.',
      ex > 0 ? 'w2ppw' : (ex < 0 ? 'ppw2w' : 'ppw2w'),
      ex > 0 ? '.w2p.' : '.p2w.'
    ], { '1': 1, '2': 12, 'w': 10, 'p': 13 });
  }

  drawLine(buf, 23 + ox, 14 + hy, 23 + ox, 15 + hy, 2);
  drawLine(buf, 25 + ox, 14 + hy, 25 + ox, 15 + hy, 2);
  drawRect(buf, 23 + ox, 15 + hy, 3, 1, 11);
  setPx(buf, 24 + ox, 16 + hy, 11);
  drawRect(buf, 23 + ox, 18 + hy, 3, 1, 7);
  setPx(buf, 22 + ox, 18 + hy, 8);
  setPx(buf, 26 + ox, 18 + hy, 8);
}

function drawUglyCatSeriousStand(buf, ox, oy, state, frame, eyeDx) {
  const step = (state === 'running' || state === 'chase' || state === 'dancing') ? (frame % 2 === 0 ? -1 : 1) : 0;
  const ex = Math.max(-1, Math.min(1, eyeDx || 0));

  fillEllipse(buf, 34 + ox, 30 + oy, 9.0, 9.2, 3);
  fillEllipse(buf, 36 + ox, 25 + oy, 6.8, 4.4, 2);
  drawRect(buf, 37 + ox, 34 + oy, 4, 8, 3);
  drawRect(buf, 37 + ox, 35 + oy, 1, 6, 8);
  drawRect(buf, 38 + ox - step, 41 + oy, 4, 4, 10);

  fillEllipse(buf, 22 + ox, 32 + oy, 8.2, 6.2, 3);
  fillEllipse(buf, 22 + ox, 31 + oy, 4.5, 3.2, 4);
  drawLine(buf, 22 + ox, 33 + oy, 22 + ox, 37 + oy, 8);

  drawRect(buf, 15 + ox, 34 + oy, 4, 10 + (step < 0 ? -1 : 0), 3);
  drawRect(buf, 15 + ox, 35 + oy, 2, 8, 4);
  fillEllipse(buf, 17 + ox, 44 + oy + (step < 0 ? -1 : 0), 2.5, 1.5, 4);

  drawRect(buf, 26 + ox, 34 + oy, 4, 10 + (step > 0 ? -1 : 0), 3);
  drawRect(buf, 28 + ox, 35 + oy, 2, 8, 4);
  fillEllipse(buf, 28 + ox, 44 + oy + (step > 0 ? -1 : 0), 2.5, 1.5, 4);

  fillTriangle(buf, 17 + ox, 11 + oy, 9 + ox, 5 + oy, 10 + ox, 14 + oy, 3);
  fillEllipse(buf, 10.5 + ox, 6.5 + oy, 2.0, 1.6, 3);
  fillTriangle(buf, 15 + ox, 11 + oy, 11 + ox, 7 + oy, 11 + ox, 13 + oy, 11);

  fillTriangle(buf, 27 + ox, 11 + oy, 35 + ox, 5 + oy, 34 + ox, 14 + oy, 3);
  fillEllipse(buf, 33.5 + ox, 6.5 + oy, 2.0, 1.6, 3);
  fillTriangle(buf, 29 + ox, 11 + oy, 33 + ox, 7 + oy, 33 + ox, 13 + oy, 11);

  fillEllipse(buf, 22 + ox, 14 + oy, 10.6, 6.6, 3);
  fillEllipse(buf, 22 + ox, 9.5 + oy, 6.8, 2.5, 2);
  fillEllipse(buf, 11.5 + ox, 16.5 + oy, 4.4, 4.0, 3);
  fillEllipse(buf, 32.5 + ox, 16.5 + oy, 4.4, 4.0, 3);
  fillEllipse(buf, 11.5 + ox, 16.0 + oy, 2.6, 2.4, 4);
  fillEllipse(buf, 32.5 + ox, 16.0 + oy, 2.6, 2.4, 4);
  fillEllipse(buf, 22 + ox, 21.5 + oy, 7.8, 5.2, 3);
  fillEllipse(buf, 22 + ox, 19.0 + oy, 2.4, 3.8, 4);
  fillEllipse(buf, 18.5 + ox, 23.5 + oy, 3.8, 2.5, 4);
  fillEllipse(buf, 25.5 + ox, 23.5 + oy, 3.8, 2.5, 4);
  fillEllipse(buf, 22 + ox, 26.2 + oy, 3.5, 1.5, 4);
  fillEllipse(buf, 13 + ox, 20.5 + oy, 2.4, 1.3, 2);
  fillEllipse(buf, 31 + ox, 20.5 + oy, 2.4, 1.3, 2);

  applyOutline(buf);

  drawLine(buf, 15 + ox, 27 + oy, 28 + ox, 29 + oy, 7, 2.2);
  drawRect(buf, 23 + ox, 27 + oy, 6, 3, 9);
  drawRect(buf, 27 + ox, 28 + oy, 1, 2, 10);

  drawPattern(buf, 12 + ox, 14 + oy, [
    '.1111..',
    ex < 0 ? 'wpp2w2.' : 'w2wpp2.',
    ex < 0 ? 'wpp2w2w' : 'w2ppp2w',
    '.w2ppw8',
    '..222..'
  ], { '1': 1, '2': 12, '8': 8, 'w': 10, 'p': 13 });

  drawPattern(buf, 26 + ox, 14 + oy, [
    '..1111.',
    ex > 0 ? '.2w2ppw' : '.2wpp2w',
    ex > 0 ? 'w2w2ppw' : 'w2ppp2w',
    '8wpp2w.',
    '..222..'
  ], { '1': 1, '2': 12, '8': 8, 'w': 10, 'p': 13 });

  drawRect(buf, 20 + ox, 21 + oy, 5, 2, 11);
  drawRect(buf, 21 + ox, 23 + oy, 3, 1, 11);
  setPx(buf, 20 + ox, 22 + oy, 7);
  setPx(buf, 24 + ox, 22 + oy, 7);
  setPx(buf, 22 + ox, 24 + oy, 8);
  drawRect(buf, 20 + ox, 25 + oy, 5, 1, 7);
  setPx(buf, 19 + ox, 25 + oy, 8);
  setPx(buf, 25 + ox, 25 + oy, 8);

  drawLine(buf, 5 + ox, 22 + oy, 13 + ox, 23 + oy, 10);
  drawLine(buf, 6 + ox, 25 + oy, 13 + ox, 24 + oy, 5);
  drawLine(buf, 31 + ox, 23 + oy, 39 + ox, 22 + oy, 10);
  drawLine(buf, 31 + ox, 24 + oy, 38 + ox, 25 + oy, 5);
}

/**
 * Interactive & High-Energy Toy-Car Ride Animation (v6: V3 base + round chin + subtle whiskers + V4 watery eyes!)
 * Triggered on dancing, celebrate, chase (10s cursor chase!), poke (click interaction!), and dodge!
 */
function drawUglyCatCarRide(buf, ox, oy, state, frame) {
  const wheelBounce = frame % 2;
  const wearHat = state === 'celebrate' || state === 'poke' || state === 'chase';

  drawRect(buf, 9 + ox,  35 + oy, 30, 6, 7);
  drawRect(buf, 11 + ox, 33 + oy, 14, 3, 6);
  drawRect(buf, 34 + ox, 36 + oy, 6, 4, 14);
  drawRect(buf, 35 + ox, 37 + oy, 4, 2, 4);
  fillEllipse(buf, 15 + ox, 42 + oy, 3.6, 3.6, 7);
  fillEllipse(buf, 15 + ox, 42 + oy, 1.5, 1.5, 5);
  if (wheelBounce) setPx(buf, 15 + ox, 41 + oy, 1);
  fillEllipse(buf, 33 + ox, 42 + oy, 3.6, 3.6, 7);
  fillEllipse(buf, 33 + ox, 42 + oy, 1.5, 1.5, 5);
  if (wheelBounce) setPx(buf, 33 + ox, 41 + oy, 1);

  // Iconic bright blue steering wheel (index 15)
  drawRect(buf, 27 + ox, 31 + oy, 3, 5, 15);
  fillEllipse(buf, 28 + ox, 31 + oy, 6.8, 2.3, 15);
  fillEllipse(buf, 28 + ox, 31 + oy, 2.8, 1.0, 7);

  // Cat body perched upright + splayed paws on blue steering wheel
  fillEllipse(buf, 17 + ox, 28 + oy, 6.5, 5.8, 3);
  fillEllipse(buf, 16 + ox, 31 + oy, 4.5, 2.0, 2);
  drawRect(buf, 22 + ox, 23 + oy, 4, 8, 3);
  drawRect(buf, 28 + ox, 23 + oy, 4, 8, 3);
  drawRect(buf, 24 + ox, 24 + oy, 4, 4, 4);
  drawRect(buf, 21 + ox, 30 + oy, 6, 2, 4);
  setPx(buf, 21 + ox, 32 + oy, 4); setPx(buf, 23 + ox, 32 + oy, 4); setPx(buf, 25 + ox, 32 + oy, 4);
  drawRect(buf, 28 + ox, 30 + oy, 6, 2, 4);
  setPx(buf, 28 + ox, 32 + oy, 4); setPx(buf, 30 + ox, 32 + oy, 4); setPx(buf, 32 + ox, 32 + oy, 4);

  // V3 soft airplane cat ears + fuller rounder mochi chin
  fillTriangle(buf, 19 + ox, 10 + oy, 10 + ox, 8 + oy, 12 + ox, 15 + oy, 3);
  drawRect(buf, 10 + ox, 8 + oy, 3, 2, 3);
  fillTriangle(buf, 17 + ox, 11 + oy, 12 + ox, 9 + oy, 13 + ox, 14 + oy, 11);

  fillTriangle(buf, 29 + ox, 10 + oy, 38 + ox, 8 + oy, 36 + ox, 15 + oy, 3);
  drawRect(buf, 35 + ox, 8 + oy, 3, 2, 3);
  fillTriangle(buf, 31 + ox, 11 + oy, 36 + ox, 9 + oy, 35 + ox, 14 + oy, 11);

  fillEllipse(buf, 24 + ox, 14.5 + oy, 9.8, 5.4, 3);
  fillEllipse(buf, 24 + ox, 10.5 + oy, 6.2, 1.8, 2);
  fillEllipse(buf, 14.2 + ox, 16.5 + oy, 4.4, 3.2, 3);
  fillEllipse(buf, 33.8 + ox, 16.5 + oy, 4.4, 3.2, 3);
  fillEllipse(buf, 24 + ox, 19.2 + oy, 7.6, 3.0, 3);
  fillEllipse(buf, 24 + ox, 19.3 + oy, 4.8, 2.2, 4);
  fillEllipse(buf, 15.2 + ox, 18.8 + oy, 2.6, 0.9, 2);
  fillEllipse(buf, 32.8 + ox, 18.8 + oy, 2.6, 0.9, 2);
  drawRect(buf, 13 + ox, 17 + oy, 2, 1, 11);
  drawRect(buf, 33 + ox, 17 + oy, 2, 1, 11);

  if (wearHat) {
    fillEllipse(buf, 24 + ox, 9 + oy, 10.2, 1.8, 8);
    fillEllipse(buf, 24 + ox, 6 + oy, 5.4, 3.0, 8);
    drawRect(buf, 19 + ox, 8 + oy, 10, 1, 7);
  }

  applyOutline(buf);

  // Silver chain collar
  for (let i = 0; i < 6; i++) {
    const cx = 19 + i * 2 + ox;
    const cy = 22 + (i >= 2 && i <= 3 ? 1 : 0) + oy;
    drawRect(buf, cx, cy, 2, 2, 5);
    setPx(buf, cx, cy, i % 2 === 0 ? 10 : 5);
    setPx(buf, cx + 1, cy + 1, 7);
    setPx(buf, cx, cy + 2, 1);
  }

  // Subtle anchored whiskers
  setPx(buf, 9 + ox, 17 + oy, 2);  setPx(buf, 10 + ox, 17 + oy, 4);
  setPx(buf, 10 + ox, 19 + oy, 2); setPx(buf, 11 + ox, 19 + oy, 4);
  setPx(buf, 39 + ox, 17 + oy, 2); setPx(buf, 38 + ox, 17 + oy, 4);
  setPx(buf, 38 + ox, 19 + oy, 2); setPx(buf, 37 + ox, 19 + oy, 4);

  // V4 watery soulful big eyes
  drawPattern(buf, 14 + ox, 13 + oy, [
    '.1111..',
    'w2wpp2w',
    'w2ppp2w',
    '.w2p2w2'
  ], { '1': 1, '2': 12, 'w': 10, 'p': 13 });
  drawPattern(buf, 28 + ox, 13 + oy, [
    '..1111.',
    'w2wpp2w',
    'w2ppp2w',
    '2w2p2w.'
  ], { '1': 1, '2': 12, 'w': 10, 'p': 13 });

  drawRect(buf, 23 + ox, 18 + oy, 3, 1, 11);
  setPx(buf, 24 + ox, 19 + oy, 11);
  setPx(buf, 22 + ox, 20 + oy, 2);
  setPx(buf, 23 + ox, 20 + oy, 12);
  setPx(buf, 24 + ox, 20 + oy, 1);
  setPx(buf, 25 + ox, 20 + oy, 12);
  setPx(buf, 26 + ox, 20 + oy, 2);
}

function renderUglyCat(buf, state, frame, isSubagent, isError, eyeDx, fastTyping) {
  const { ox, oy } = getPoseOffset(state, frame);

  if (state === 'dancing' || state === 'celebrate' || state === 'chase' || state === 'poke' || state === 'dodge' || state === 'car_ride') {
    drawUglyCatCarRide(buf, ox, oy, state, frame);
  } else if (state === 'tilt_sit' || state === 'listening' || state === 'thinking' || state === 'needs_input') {
    drawUglyCatTiltSit(buf, ox, oy, state, frame);
  } else if (state === 'loaf_lie' || state === 'nap') {
    drawUglyCatLoafLie(buf, ox, oy, state, frame);
  } else if (state === 'serious_stand' || state === 'running') {
    drawUglyCatSeriousStand(buf, ox, oy, state, frame, eyeDx);
  } else {
    drawUglyCatBlankSit(buf, ox, oy, state, frame, eyeDx);
  }

  if (isSubagent) drawRect(buf, 18 + ox, 2 + oy, 10, 1, 9);
  drawStatusBadge(buf, state, frame, isError, fastTyping);
}

// =============================================================================
// 2. DERPFROG (奶蛙神韵：蛋梨头身 + 绿虹膜黑大瞳 + 米白大肚 + 深棕绿手蹼脚 + 捧腹狂笑)
// =============================================================================
function renderDerpFrog(buf, state, frame, isSubagent, isError, eyeDx, fastTyping) {
  const { ox, oy } = getPoseOffset(state, frame);
  const isLaughing = state === 'celebrate' || state === 'dancing' || state === 'poke';
  const step = (state === 'running' || state === 'chase' || state === 'dancing' || state === 'dodge') ? (frame % 2 === 0 ? -1 : 1) : 0;
  const ex = Math.max(-1, Math.min(1, eyeDx || 0));

  // Cozy unmistakable curled/lying-on-belly sleeping pose for DerpFrog!
  if (state === 'nap') {
    const breath = frame % 2 === 0 ? 0 : 1;
    // Relaxed yellow pear body lying sideways/snugly on ground
    fillEllipse(buf, 23 + ox, 34 + oy + breath, 15.0, 8.2, 3);
    fillEllipse(buf, 23 + ox, 34 + oy + breath, 15.0, 8.2, 2, (_x, _y, _nx, ny) => ny > 0.55);
    fillEllipse(buf, 24 + ox, 36 + oy + breath, 10.5, 5.2, 4); // cream belly peeking out
    // Round yellow head resting peacefully on folded dark-brown frog hands (left side)
    fillEllipse(buf, 13 + ox, 31 + oy + breath, 6.8, 6.2, 3);
    fillEllipse(buf, 14 + ox, 38 + oy, 4.0, 2.2, 7); // tucked brown hands under chin
    fillEllipse(buf, 36 + ox, 39 + oy, 4.2, 2.0, 7); // relaxed webbed feet stretched back
    applyOutline(buf);
    // Peaceful closed sleeping eyes + cute snot/sleep bubble!
    drawLine(buf, 9 + ox, 30 + oy + breath, 12 + ox, 30 + oy + breath, 1);
    drawLine(buf, 15 + ox, 30 + oy + breath, 18 + ox, 30 + oy + breath, 1);
    drawRect(buf, 12 + ox, 33 + oy + breath, 3, 1, 1);
    if (frame % 2 === 0) {
      fillEllipse(buf, 9 + ox, 34 + oy, 2.2, 2.2, 10);
      setPx(buf, 8 + ox, 33 + oy, 5);
    }
    drawStatusBadge(buf, state, frame, isError, fastTyping);
    return;
  }

  fillTriangle(buf, 14 + ox, 33 + oy, 20 + ox, 34 + oy, 17 + ox + step, 42 + oy, 3);
  drawLine(buf, 16 + ox, 35 + oy, 17 + ox + step, 42 + oy, 2, 3);
  fillEllipse(buf, 15 + ox + step, 43 + oy, 4.5, 1.8, 7);
  drawRect(buf, 10 + ox + step, 43 + oy, 3, 2, 7);
  drawRect(buf, 15 + ox + step, 44 + oy, 3, 1, 7);

  fillTriangle(buf, 27 + ox, 34 + oy, 33 + ox, 33 + oy, 31 + ox - step, 42 + oy, 3);
  drawLine(buf, 29 + ox, 35 + oy, 31 + ox - step, 42 + oy, 2, 3);
  fillEllipse(buf, 32 + ox - step, 43 + oy, 4.5, 1.8, 7);
  drawRect(buf, 34 + ox - step, 43 + oy, 3, 2, 7);
  drawRect(buf, 30 + ox - step, 44 + oy, 3, 1, 7);

  fillTriangle(buf, 34 + ox, 33 + oy, 38 + ox, 35 + oy, 34 + ox, 36 + oy, 2);

  const headShiftX = isLaughing ? 2 : 0;
  fillEllipse(buf, 24 + ox + headShiftX, 11 + oy, 7.2, 6.8, 3);
  for (let y = 11; y <= 24; y++) {
    const t = (y - 11) / 13;
    const halfW = 7.0 + t * 7.8;
    const cx = 24 + ox + headShiftX * (1 - t);
    drawRect(buf, cx - halfW, y + oy, halfW * 2, 1, 3);
  }
  fillEllipse(buf, 24 + ox, 27 + oy, 13.5, 11.2, 3);
  fillEllipse(buf, 24 + ox, 27 + oy, 13.5, 11.2, 2, (_x, _y, nx, ny) => ny > 0.62 || nx > 0.72);
  fillEllipse(buf, 23 + ox, 26 + oy, 9.6, 8.2, 4);

  if (isLaughing) {
    drawLine(buf, 11 + ox, 21 + oy, 9 + ox, 26 + oy, 3, 4);
    drawLine(buf, 9 + ox, 26 + oy, 14 + ox, 28 + oy, 3, 4);
    fillEllipse(buf, 15 + ox, 28 + oy, 2.8, 2.2, 7);
    drawRect(buf, 16 + ox, 27 + oy, 2, 1, 7);
    drawRect(buf, 16 + ox, 29 + oy, 2, 1, 7);

    drawLine(buf, 36 + ox, 21 + oy, 38 + ox, 26 + oy, 3, 4);
    drawLine(buf, 38 + ox, 26 + oy, 30 + ox, 28 + oy, 3, 4);
    fillEllipse(buf, 29 + ox, 28 + oy, 3.0, 2.3, 7);
    drawRect(buf, 25 + ox, 27 + oy, 3, 1, 7);
    drawRect(buf, 25 + ox, 28 + oy, 3, 1, 7);
    drawRect(buf, 26 + ox, 29 + oy, 2, 1, 7);
  } else if (state === 'needs_input' || state === 'chase') {
    drawLine(buf, 12 + ox, 20 + oy, 7 + ox, 13 + oy, 3, 3.5);
    fillEllipse(buf, 7 + ox, 11 + oy, 2.3, 2.3, 7);
    drawLine(buf, 35 + ox, 21 + oy, 38 + ox, 29 + oy, 3, 4);
    fillEllipse(buf, 37 + ox, 31 + oy, 2.5, 2.5, 7);
  } else {
    drawLine(buf, 12 + ox, 21 + oy, 9 + ox, 29 + oy, 3, 4);
    fillEllipse(buf, 10 + ox, 31 + oy, 2.4, 2.6, 7);
    drawLine(buf, 35 + ox, 21 + oy, 38 + ox, 29 + oy, 3, 4);
    fillEllipse(buf, 37 + ox, 31 + oy, 2.5, 2.6, 7);
  }

  applyOutline(buf);
  if (isSubagent) drawRect(buf, 19 + ox, 5 + oy, 10, 2, 5);

  if (isLaughing) {
    drawLine(buf, 20 + ox, 6 + oy, 23 + ox, 5 + oy, 1, 1);
    drawLine(buf, 30 + ox, 6 + oy, 33 + ox, 8 + oy, 1, 1);
    fillEllipse(buf, 26 + ox, 11 + oy, 5.2, 4.4, 11);
    for (let a = 0; a < 36; a++) {
      const ang = (Math.PI * 2 * a) / 36;
      setPx(buf, 26 + ox + Math.cos(ang) * 5.3, 11 + oy + Math.sin(ang) * 4.5, 1);
    }
    drawRect(buf, 23 + ox, 8 + oy, 6, 2, 10);
    setPx(buf, 22 + ox, 9 + oy, 10); setPx(buf, 29 + ox, 9 + oy, 10);
    drawRect(buf, 23 + ox, 14 + oy, 5, 1, 10);
  } else if (state === 'nap') {
    drawLine(buf, 17 + ox, 10 + oy, 21 + ox, 10 + oy, 1);
    drawLine(buf, 26 + ox, 10 + oy, 30 + ox, 10 + oy, 1);
    drawRect(buf, 22 + ox, 14 + oy, 3, 1, 1);
  } else if (state === 'error') {
    fillEllipse(buf, 19 + ox, 10 + oy, 2.8, 2.8, 5);
    fillEllipse(buf, 28 + ox, 10 + oy, 2.8, 2.8, 5);
    drawLine(buf, 18 + ox, 9 + oy, 20 + ox, 11 + oy, 1); drawLine(buf, 20 + ox, 9 + oy, 18 + ox, 11 + oy, 1);
    drawLine(buf, 27 + ox, 9 + oy, 29 + ox, 11 + oy, 1); drawLine(buf, 29 + ox, 9 + oy, 27 + ox, 11 + oy, 1);
    drawLine(buf, 21 + ox, 15 + oy, 26 + ox, 15 + oy, 1);
    drawRect(buf, 22 + ox, 15 + oy, 3, 2, 11);
  } else {
    fillEllipse(buf, 19 + ox, 10 + oy, 2.8, 2.8, 8);
    fillEllipse(buf, 19 + ox, 10 + oy, 2.4, 2.4, 5);
    fillEllipse(buf, 19 + ox + ex, 10 + oy, 1.3, 1.4, 1);
    setPx(buf, 18 + ox + ex, 9 + oy, 10);

    fillEllipse(buf, 27 + ox, 10 + oy, 2.8, 2.8, 8);
    fillEllipse(buf, 27 + ox, 10 + oy, 2.4, 2.4, 5);
    fillEllipse(buf, 27 + ox + ex, 10 + oy, 1.3, 1.4, 1);
    setPx(buf, 26 + ox + ex, 9 + oy, 10);

    if (state === 'needs_input') {
      drawRect(buf, 21 + ox, 14 + oy, 4, 2, 11);
    } else {
      drawRect(buf, 21 + ox, 14 + oy, 5, 1, 1);
      setPx(buf, 20 + ox, 13 + oy, 2);
      setPx(buf, 26 + ox, 13 + oy, 2);
    }
  }

  drawStatusBadge(buf, state, frame, isError, fastTyping);
}

// =============================================================================
// 3. FERRIS — Rust 小螃蟹 (48x48 High-Detail CC0)
// =============================================================================
function renderFerris(buf, state, frame, isSubagent, isError, eyeDx, fastTyping) {
  const { ox, oy } = getPoseOffset(state, frame);
  const snap = (state === 'dancing' || state === 'celebrate' || state === 'needs_input' || state === 'poke') && frame % 2 === 0;
  const legAlt = (state === 'dancing' || state === 'running' || state === 'chase' || state === 'dodge') ? (frame % 2) : 0;
  const ex = Math.max(-1, Math.min(1, eyeDx || 0));

  const legs = [
    [10, 34, 8, 41 + legAlt], [14, 35, 12, 42 - legAlt], [18, 36, 17, 42 + legAlt],
    [30, 36, 31, 42 - legAlt], [34, 35, 36, 42 + legAlt], [38, 34, 40, 41 - legAlt]
  ];
  for (let i = 0; i < legs.length; i++) {
    drawLine(buf, legs[i][0] + ox, legs[i][1] + oy, legs[i][2] + ox, legs[i][3] + oy, 2, 2.8);
  }

  const clawY = snap ? 11 : 14;
  drawLine(buf, 11 + ox, 24 + oy, 7 + ox, clawY + 5 + oy, 3, 3.2);
  fillEllipse(buf, 7 + ox, clawY + 2 + oy, 4.6, 4.6, 3);
  fillTriangle(buf, 7 + ox, clawY + 2 + oy, 11 + ox, clawY - 3 + oy, 13 + ox, clawY + 1 + oy, 0);

  const rClawY = state === 'needs_input' ? 16 : clawY;
  drawLine(buf, 37 + ox, 24 + oy, 41 + ox, rClawY + 5 + oy, 3, 3.2);
  fillEllipse(buf, 41 + ox, rClawY + 2 + oy, 4.6, 4.6, 3);
  fillTriangle(buf, 41 + ox, rClawY + 2 + oy, 37 + ox, rClawY - 3 + oy, 35 + ox, rClawY + 1 + oy, 0);

  fillTriangle(buf, 13 + ox, 19 + oy, 15 + ox, 14 + oy, 18 + ox, 18 + oy, 3);
  fillTriangle(buf, 18 + ox, 17 + oy, 21 + ox, 12 + oy, 24 + ox, 17 + oy, 3);
  fillTriangle(buf, 24 + ox, 17 + oy, 27 + ox, 12 + oy, 30 + ox, 17 + oy, 3);
  fillTriangle(buf, 30 + ox, 18 + oy, 33 + ox, 14 + oy, 35 + ox, 19 + oy, 3);

  fillEllipse(buf, 24 + ox, 26 + oy, 14.5, 10.5, 3);
  fillEllipse(buf, 24 + ox, 26 + oy, 14.5, 10.5, 2, (_x, _y, nx, ny) => ny > 0.55 || nx > 0.7);
  fillEllipse(buf, 19 + ox, 20 + oy, 5.0, 2.2, 4);

  applyOutline(buf);
  if (isSubagent) drawRect(buf, 14 + ox, 17 + oy, 20, 2, 5);

  if (state === 'error') {
    drawLine(buf, 17 + ox, 22 + oy, 21 + ox, 26 + oy, 1); drawLine(buf, 21 + ox, 22 + oy, 17 + ox, 26 + oy, 1);
    drawLine(buf, 27 + ox, 22 + oy, 31 + ox, 26 + oy, 1); drawLine(buf, 31 + ox, 22 + oy, 27 + ox, 26 + oy, 1);
    drawRect(buf, 21 + ox, 30 + oy, 6, 2, 1);
  } else if (state === 'nap') {
    drawLine(buf, 17 + ox, 24 + oy, 21 + ox, 24 + oy, 1);
    drawLine(buf, 27 + ox, 24 + oy, 31 + ox, 24 + oy, 1);
    drawRect(buf, 23 + ox, 30 + oy, 2, 1, 1);
  } else if (state === 'dancing' || state === 'celebrate' || state === 'poke') {
    drawLine(buf, 17 + ox, 25 + oy, 19 + ox, 23 + oy, 1); drawLine(buf, 19 + ox, 23 + oy, 21 + ox, 25 + oy, 1);
    drawLine(buf, 27 + ox, 25 + oy, 29 + ox, 23 + oy, 1); drawLine(buf, 29 + ox, 23 + oy, 31 + ox, 25 + oy, 1);
    fillEllipse(buf, 24 + ox, 30 + oy, 4.0, 2.2, 1);
    drawRect(buf, 22 + ox, 30 + oy, 4, 2, 4);
  } else {
    fillEllipse(buf, 19 + ox + ex, 24 + oy, 2.4, 2.6, 1); setPx(buf, 18 + ox + ex, 23 + oy, 10);
    fillEllipse(buf, 29 + ox + ex, 24 + oy, 2.4, 2.6, 1); setPx(buf, 28 + ox + ex, 23 + oy, 10);
    drawLine(buf, 21 + ox, 29 + oy, 24 + ox, 31 + oy, 1);
    drawLine(buf, 24 + ox, 31 + oy, 27 + ox, 29 + oy, 1);
  }

  drawStatusBadge(buf, state, frame, isError, fastTyping);
}

// =============================================================================
// 4. GOPHER — Go 地鼠 (48x48 High-Detail CC BY 4.0 by Renee French)
// =============================================================================
function renderGopher(buf, state, frame, isSubagent, isError, eyeDx, fastTyping) {
  const { ox, oy } = getPoseOffset(state, frame);
  const fShift = (state === 'dancing' || state === 'running' || state === 'chase' || state === 'dodge') ? (frame % 2 === 0 ? -1 : 1) : 0;
  const ex = Math.max(-1, Math.min(1, eyeDx || 0));

  // Cozy unmistakable curled sleeping pose for Go Gopher!
  if (state === 'nap') {
    const breath = frame % 2 === 0 ? 0 : 1;
    fillEllipse(buf, 24 + ox, 34 + oy + breath, 14.5, 8.2, 3);
    fillEllipse(buf, 24 + ox, 34 + oy + breath, 14.5, 8.2, 2, (_x, _y, _nx, ny) => ny > 0.55);
    fillEllipse(buf, 12 + ox, 27 + oy + breath, 2.8, 2.5, 3);
    fillEllipse(buf, 12 + ox, 27 + oy + breath, 1.3, 1.2, 2);
    fillEllipse(buf, 24 + ox, 26 + oy + breath, 2.8, 2.5, 3);
    fillEllipse(buf, 24 + ox, 26 + oy + breath, 1.3, 1.2, 2);
    fillEllipse(buf, 15 + ox, 40 + oy, 3.8, 2.0, 4);
    fillEllipse(buf, 34 + ox, 40 + oy, 3.8, 2.0, 4);
    applyOutline(buf);
    // Big closed white eyelids + cute snout & buck teeth peeking out while napping
    fillEllipse(buf, 14 + ox, 32 + oy + breath, 3.4, 2.6, 10);
    drawLine(buf, 11 + ox, 32 + oy + breath, 17 + ox, 32 + oy + breath, 1);
    fillEllipse(buf, 22 + ox, 32 + oy + breath, 3.4, 2.6, 10);
    drawLine(buf, 19 + ox, 32 + oy + breath, 25 + ox, 32 + oy + breath, 1);
    fillEllipse(buf, 18 + ox, 36 + oy + breath, 3.2, 2.0, 4);
    fillEllipse(buf, 18 + ox, 35 + oy + breath, 2.0, 1.3, 1);
    drawRect(buf, 16 + ox, 38 + oy + breath, 4, 2, 10);
    drawStatusBadge(buf, state, frame, isError, fastTyping);
    return;
  }

  fillEllipse(buf, 17 + ox + fShift, 42 + oy, 3.8, 2.0, 4);
  fillEllipse(buf, 31 + ox - fShift, 42 + oy, 3.8, 2.0, 4);

  fillEllipse(buf, 12 + ox, 13 + oy, 3.0, 3.0, 3);
  fillEllipse(buf, 12 + ox, 13 + oy, 1.5, 1.5, 2);
  fillEllipse(buf, 36 + ox, 13 + oy, 3.0, 3.0, 3);
  fillEllipse(buf, 36 + ox, 13 + oy, 1.5, 1.5, 2);

  if (state === 'dancing' || state === 'celebrate' || state === 'poke') {
    fillEllipse(buf, 10 + ox, 24 + oy, 3.0, 2.0, 4);
    fillEllipse(buf, 38 + ox, 24 + oy, 3.0, 2.0, 4);
  } else if (state === 'needs_input' || state === 'chase') {
    drawLine(buf, 12 + ox, 25 + oy, 8 + ox, 17 + oy, 4, 3);
    fillEllipse(buf, 37 + ox, 30 + oy, 2.2, 3.0, 4);
  } else {
    fillEllipse(buf, 11 + ox, 30 + oy, 2.2, 3.2, 4);
    fillEllipse(buf, 37 + ox, 30 + oy, 2.2, 3.2, 4);
  }

  fillEllipse(buf, 24 + ox, 16 + oy, 10.5, 8.5, 3);
  drawRect(buf, 13.5 + ox, 16 + oy, 21, 18, 3);
  fillEllipse(buf, 24 + ox, 34 + oy, 10.5, 7.5, 3);
  drawRect(buf, 32 + ox, 15 + oy, 3, 21, 2);
  fillEllipse(buf, 24 + ox, 37 + oy, 9.5, 4.0, 2, (_x, _y, _nx, ny) => ny > 0.35);

  applyOutline(buf);
  if (isSubagent) drawRect(buf, 16 + ox, 10 + oy, 16, 2, 5);

  fillEllipse(buf, 18 + ox, 17 + oy, 4.4, 4.4, 1);
  fillEllipse(buf, 18 + ox, 17 + oy, 3.6, 3.6, 10);
  fillEllipse(buf, 30 + ox, 17 + oy, 4.4, 4.4, 1);
  fillEllipse(buf, 30 + ox, 17 + oy, 3.6, 3.6, 10);

  if (state === 'error') {
    drawLine(buf, 16 + ox, 15 + oy, 20 + ox, 19 + oy, 1); drawLine(buf, 20 + ox, 15 + oy, 16 + ox, 19 + oy, 1);
    drawLine(buf, 28 + ox, 15 + oy, 32 + ox, 19 + oy, 1); drawLine(buf, 32 + ox, 15 + oy, 28 + ox, 19 + oy, 1);
  } else if (state === 'nap') {
    drawLine(buf, 15 + ox, 17 + oy, 21 + ox, 17 + oy, 1);
    drawLine(buf, 27 + ox, 17 + oy, 33 + ox, 17 + oy, 1);
  } else {
    // Centered straight-looking cute pupils (no wall-eyed divergence), tracking cursor cleanly together!
    const lpx = 18 + ex;
    const rpx = 30 + ex;
    fillEllipse(buf, lpx + ox, 17 + oy, 1.7, 1.9, 1); setPx(buf, lpx - 1 + ox, 16 + oy, 10);
    fillEllipse(buf, rpx + ox, 17 + oy, 1.7, 1.9, 1); setPx(buf, rpx - 1 + ox, 16 + oy, 10);
  }

  fillEllipse(buf, 21 + ox, 24 + oy, 3.2, 2.2, 4);
  fillEllipse(buf, 27 + ox, 24 + oy, 3.2, 2.2, 4);
  fillEllipse(buf, 24 + ox, 22 + oy, 2.6, 1.8, 1);
  setPx(buf, 23 + ox, 21 + oy, 10);
  drawRect(buf, 20 + ox, 26 + oy, 8, 5, 1);
  drawRect(buf, 21 + ox, 26 + oy, 2, 4, 10);
  drawRect(buf, 25 + ox, 26 + oy, 2, 4, 10);

  drawStatusBadge(buf, state, frame, isError, fastTyping);
}

// =============================================================================
// 5. DINO — 像素小恐龙 (48x48 High-Detail Classic Offline T-Rex Runner)
// =============================================================================
function renderDino(buf, state, frame, isSubagent, isError, eyeDx, fastTyping) {
  const { ox, oy } = getPoseOffset(state, frame);
  const runToggle = (state === 'dancing' || state === 'running' || state === 'chase' || state === 'celebrate' || state === 'dodge') && (frame % 2 === 1);
  const ex = Math.max(-1, Math.min(1, eyeDx || 0));

  drawRect(buf, 22 + ox, 7 + oy,  15, 2, 3);
  drawRect(buf, 20 + ox, 9 + oy,  19, 7, 3);
  drawRect(buf, 20 + ox, 16 + oy, 10, 2, 3);
  if (state === 'celebrate' || state === 'dancing' || state === 'error' || state === 'poke') {
    drawRect(buf, 20 + ox, 18 + oy, 16, 2, 3);
  } else {
    drawRect(buf, 20 + ox, 17 + oy, 15, 3, 3);
  }

  drawRect(buf, 18 + ox, 19 + oy, 10, 5, 3);
  drawRect(buf, 14 + ox, 23 + oy, 15, 10, 3);
  drawRect(buf, 16 + ox, 22 + oy, 14, 10, 3);
  drawRect(buf, 24 + ox, 25 + oy, 5, 7, 4);

  const armY = (state === 'dancing' || state === 'needs_input' || state === 'celebrate' || state === 'poke') ? 22 : 25;
  drawRect(buf, 30 + ox, armY + oy, 5, 2, 3);
  drawRect(buf, 33 + ox, armY + 2 + oy, 2, 2, 3);

  drawRect(buf, 11 + ox, 26 + oy, 5, 6, 3);
  drawRect(buf, 8 + ox,  24 + oy, 4, 6, 3);
  drawRect(buf, 6 + ox,  21 + oy, 3, 6, 3);

  drawRect(buf, 18 + ox, 14 + oy, 2, 2, 2);
  drawRect(buf, 16 + ox, 20 + oy, 2, 2, 2);
  drawRect(buf, 13 + ox, 23 + oy, 2, 2, 2);

  if (runToggle) {
    drawRect(buf, 16 + ox, 33 + oy, 4, 6, 2);
    drawRect(buf, 17 + ox, 38 + oy, 5, 2, 2);
    drawRect(buf, 23 + ox, 33 + oy, 4, 9, 2);
    drawRect(buf, 24 + ox, 41 + oy, 5, 2, 2);
  } else {
    drawRect(buf, 16 + ox, 33 + oy, 4, 9, 2);
    drawRect(buf, 17 + ox, 41 + oy, 5, 2, 2);
    drawRect(buf, 23 + ox, 33 + oy, 4, 7, 2);
    drawRect(buf, 24 + ox, 39 + oy, 5, 2, 2);
  }

  applyOutline(buf);
  if (isSubagent) drawRect(buf, 22 + ox, 9 + oy, 15, 2, 5);

  if (state === 'error') {
    drawRect(buf, 24 + ox, 10 + oy, 4, 4, 10);
    drawRect(buf, 25 + ox, 11 + oy, 2, 2, 1);
  } else if (state === 'nap') {
    drawRect(buf, 25 + ox, 12 + oy, 3, 1, 1);
  } else {
    drawRect(buf, 25 + ox, 11 + oy, 3, 3, 10);
    setPx(buf, 26 + ox + Math.max(0, ex), 12 + oy, 1);
  }
  if (state === 'celebrate' || state === 'dancing' || state === 'poke') {
    drawRect(buf, 33 + ox, 16 + oy, 2, 1, 10);
  }

  drawStatusBadge(buf, state, frame, isError, fastTyping);
}

// =============================================================================
// 6. CAPY — 顶橘子卡皮巴拉 (48x48 High-Detail Zen Loaf + Juicy Tangerine!)
// =============================================================================
function renderCapy(buf, state, frame, isSubagent, isError, eyeDx, fastTyping) {
  const { ox, oy } = getPoseOffset(state, frame);
  const step = (state === 'dancing' || state === 'running' || state === 'chase' || state === 'dodge') ? (frame % 2 === 0 ? -1 : 1) : 0;

  drawRect(buf, 11 + ox + step, 36 + oy, 4, 6, 7);
  drawRect(buf, 17 + ox - step, 36 + oy, 4, 6, 7);
  drawRect(buf, 25 + ox + step, 36 + oy, 4, 6, 7);
  drawRect(buf, 31 + ox - step, 36 + oy, 4, 6, 7);

  fillEllipse(buf, 22 + ox, 30 + oy, 13.5, 9.0, 3);
  fillEllipse(buf, 22 + ox, 30 + oy, 13.5, 9.0, 2, (_x, _y, nx, ny) => ny > 0.58 || nx < -0.65);

  fillEllipse(buf, 26 + ox, 20 + oy, 9.0, 6.2, 3);
  drawRect(buf, 26 + ox, 15 + oy, 14, 10, 3);
  drawRect(buf, 34 + ox, 16 + oy, 6, 8, 2);

  fillEllipse(buf, 19 + ox, 13 + oy, 2.5, 2.2, 2);
  fillEllipse(buf, 27 + ox, 13 + oy, 2.2, 2.0, 2);

  const oHop = (state === 'celebrate' || state === 'dancing' || state === 'poke') ? (frame % 2 === 0 ? -2 : 0) : 0;
  fillEllipse(buf, 24 + ox, 10 + oy + oHop, 4.2, 3.4, 6);
  fillEllipse(buf, 22 + ox, 9 + oy + oHop, 1.3, 1.0, 10);
  drawRect(buf, 24 + ox, 6 + oy + oHop, 1, 2, 7);
  fillEllipse(buf, 27 + ox, 5 + oy + oHop, 2.4, 1.2, 5);

  applyOutline(buf);
  if (isSubagent) drawRect(buf, 18 + ox, 15 + oy, 12, 2, 5);

  if (state === 'error') {
    drawLine(buf, 25 + ox, 18 + oy, 28 + ox, 21 + oy, 1);
    drawLine(buf, 28 + ox, 18 + oy, 25 + ox, 21 + oy, 1);
  } else {
    drawRect(buf, 25 + ox, 19 + oy, 5, 1, 1);
    if (state !== 'nap') drawRect(buf, 27 + ox + Math.max(-1, Math.min(1, eyeDx || 0)), 20 + oy, 2, 1, 1);
    drawRect(buf, 24 + ox, 21 + oy, 2, 1, 4);
  }
  drawRect(buf, 37 + ox, 18 + oy, 2, 2, 1);
  drawLine(buf, 34 + ox, 22 + oy, 39 + ox, 22 + oy, 1);

  drawStatusBadge(buf, state, frame, isError, fastTyping);
}

// =============================================================================
// 7. BITBUN — 团子耳宠 (48x48 High-Detail Original Retro LCD Pet)
// =============================================================================
function renderBitBun(buf, state, frame, isSubagent, isError, eyeDx, fastTyping) {
  const { ox, oy } = getPoseOffset(state, frame);
  const fShift = (state === 'dancing' || state === 'running' || state === 'chase' || state === 'dodge') ? (frame % 2 === 0 ? -1 : 1) : 0;
  const ex = Math.max(-1, Math.min(1, eyeDx || 0));

  if (state === 'nap') {
    fillEllipse(buf, 24 + ox, 34 + oy, 14.5, 8.5, 3);
    fillEllipse(buf, 24 + ox, 34 + oy, 14.5, 8.5, 2, (_x, _y, _nx, ny) => ny > 0.52);
    fillEllipse(buf, 14 + ox, 27 + oy, 4.5, 2.5, 3);
    fillEllipse(buf, 34 + ox, 27 + oy, 4.5, 2.5, 3);
    applyOutline(buf);
    drawLine(buf, 16 + ox, 33 + oy, 20 + ox, 33 + oy, 1);
    drawLine(buf, 28 + ox, 33 + oy, 32 + ox, 33 + oy, 1);
    drawRect(buf, 23 + ox, 36 + oy, 2, 1, 1);
    drawStatusBadge(buf, state, frame, isError, fastTyping);
    return;
  }

  fillEllipse(buf, 18 + ox + fShift, 41 + oy, 4.0, 2.2, 2);
  fillEllipse(buf, 30 + ox - fShift, 41 + oy, 4.0, 2.2, 2);

  if (state !== 'error') {
    fillEllipse(buf, 17 + ox, 13 + oy, 3.6, 8.2, 3);
    fillEllipse(buf, 17 + ox, 13 + oy, 1.5, 5.0, 4);
    fillEllipse(buf, 31 + ox, 13 + oy, 3.6, 8.2, 3);
    fillEllipse(buf, 31 + ox, 13 + oy, 1.5, 5.0, 4);
  } else {
    fillEllipse(buf, 11 + ox, 22 + oy, 5.2, 3.0, 3);
    fillEllipse(buf, 37 + ox, 22 + oy, 5.2, 3.0, 3);
  }

  if (state === 'dancing' || state === 'celebrate' || state === 'poke') {
    fillEllipse(buf, 8 + ox, 22 + oy, 3.2, 4.0, 3);
    fillEllipse(buf, 40 + ox, 22 + oy, 3.2, 4.0, 3);
  } else if (state === 'needs_input' || state === 'chase') {
    drawLine(buf, 11 + ox, 25 + oy, 7 + ox, 16 + oy, 3, 4.0);
    fillEllipse(buf, 39 + ox, 29 + oy, 2.6, 3.2, 3);
  } else {
    fillEllipse(buf, 9 + ox, 29 + oy, 2.8, 3.4, 3);
    fillEllipse(buf, 39 + ox, 29 + oy, 2.8, 3.4, 3);
  }

  fillEllipse(buf, 24 + ox, 29 + oy, 14.0, 11.5, 3);
  fillEllipse(buf, 24 + ox, 29 + oy, 14.0, 11.5, 2, (_x, _y, nx, ny) => ny > 0.56 || nx > 0.68);
  fillEllipse(buf, 19 + ox, 22 + oy, 4.6, 2.2, 4);

  applyOutline(buf);
  if (isSubagent) drawRect(buf, 14 + ox, 22 + oy, 20, 2, 5);

  if (state === 'error') {
    drawLine(buf, 16 + ox, 26 + oy, 20 + ox, 30 + oy, 1); drawLine(buf, 20 + ox, 26 + oy, 16 + ox, 30 + oy, 1);
    drawLine(buf, 28 + ox, 26 + oy, 32 + ox, 30 + oy, 1); drawLine(buf, 32 + ox, 26 + oy, 28 + ox, 30 + oy, 1);
    drawLine(buf, 21 + ox, 34 + oy, 27 + ox, 34 + oy, 1);
  } else if (state === 'dancing' || state === 'celebrate' || state === 'poke') {
    drawLine(buf, 16 + ox, 29 + oy, 18 + ox, 27 + oy, 1); drawLine(buf, 18 + ox, 27 + oy, 20 + ox, 29 + oy, 1);
    drawLine(buf, 28 + ox, 29 + oy, 30 + ox, 27 + oy, 1); drawLine(buf, 30 + ox, 27 + oy, 32 + ox, 29 + oy, 1);
    drawLine(buf, 21 + ox, 32 + oy, 24 + ox, 34 + oy, 1); drawLine(buf, 24 + ox, 34 + oy, 27 + ox, 32 + oy, 1);
  } else {
    fillEllipse(buf, 18 + ox + ex, 28 + oy, 2.2, 2.4, 1); setPx(buf, 17 + ox + ex, 27 + oy, 10);
    fillEllipse(buf, 30 + ox + ex, 28 + oy, 2.2, 2.4, 1); setPx(buf, 29 + ox + ex, 27 + oy, 10);
    drawRect(buf, 13 + ox, 31 + oy, 3, 2, 4);
    drawRect(buf, 32 + ox, 31 + oy, 3, 2, 4);
    drawLine(buf, 22 + ox, 32 + oy, 24 + ox, 33 + oy, 1);
    drawLine(buf, 24 + ox, 33 + oy, 26 + ox, 32 + oy, 1);
  }

  drawStatusBadge(buf, state, frame, isError, fastTyping);
}

// =============================================================================
// UNIVERSAL COMPACT LOW-FOOTPRINT COMPOSITORS (peekaboo & edge_peek for all 7!)
// =============================================================================
function renderBaseCharacter(character, state, frame, isSubagent, isError, eyeDx, fastTyping) {
  const buf = createBuffer();
  switch (character) {
    case 'uglycat':  renderUglyCat(buf, state, frame, isSubagent, isError, eyeDx, fastTyping); break;
    case 'derpfrog': renderDerpFrog(buf, state, frame, isSubagent, isError, eyeDx, fastTyping); break;
    case 'ferris':   renderFerris(buf, state, frame, isSubagent, isError, eyeDx, fastTyping); break;
    case 'gopher':   renderGopher(buf, state, frame, isSubagent, isError, eyeDx, fastTyping); break;
    case 'dino':     renderDino(buf, state, frame, isSubagent, isError, eyeDx, fastTyping); break;
    case 'capy':     renderCapy(buf, state, frame, isSubagent, isError, eyeDx, fastTyping); break;
    case 'bitbun':
    default:         renderBitBun(buf, state, frame, isSubagent, isError, eyeDx, fastTyping); break;
  }
  return buf;
}

function findTopOccupiedRow(buf) {
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (buf[y * GRID + x] !== 0) return y;
    }
  }
  return 0;
}

function buildPeekabooComposite(character, frame, eyeDx) {
  const baseState = character === 'uglycat' ? 'serious_stand' : 'idle';
  const src = renderBaseCharacter(character, baseState, frame, false, false, eyeDx, false);
  const topY = findTopOccupiedRow(src);
  const phase = frame % 8;
  const duckY = (phase <= 1) ? 5 : (phase >= 6 ? 3 : 0);
  // Anchor top of head cleanly around y = 24 + duckY so only upper ~48% peeks over taskbar!
  const shiftY = (24 + duckY) - topY;
  const out = createBuffer();
  for (let y = 0; y < GRID; y++) {
    const sy = y - shiftY;
    if (sy < 0 || sy >= GRID) continue;
    for (let x = 0; x < GRID; x++) {
      out[y * GRID + x] = src[sy * GRID + x];
    }
  }
  // Tiny gripping paws peeking at the bottom taskbar edge
  if (duckY <= 3) {
    drawRect(out, 11, 44, 5, 4, 3);
    drawRect(out, 32, 44, 5, 4, 3);
    drawRect(out, 10, 44, 1, 4, 1);
    drawRect(out, 16, 44, 1, 4, 1);
    drawRect(out, 11, 43, 5, 1, 1);
    drawRect(out, 31, 44, 1, 4, 1);
    drawRect(out, 37, 44, 1, 4, 1);
    drawRect(out, 32, 43, 5, 1, 1);
  }
  return out;
}

function buildEdgePeekComposite(character, edgeSide, frame, sleepyEdge, eyeDx) {
  const baseState = sleepyEdge ? 'nap' : (character === 'uglycat' ? 'serious_stand' : 'idle');
  let src = renderBaseCharacter(character, baseState, frame, false, false, eyeDx, false);
  if (edgeSide === 'right') {
    // Flip right-facing sprites (dino/capy) so they peek INWARD toward the desktop!
    if (character === 'dino' || character === 'capy') {
      src = flipHorizontal(src);
    }
  }
  const phase = frame % 8;
  const leanOut = sleepyEdge ? 0 : (phase >= 2 && phase <= 5 ? 3 : 0);
  // Protrude ~52% of the sprite from the left or right screen edge!
  const shiftX = edgeSide === 'right' ? (22 - leanOut) : -(22 - leanOut);
  const out = createBuffer();
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const sx = x - shiftX;
      if (sx < 0 || sx >= GRID) continue;
      out[y * GRID + x] = src[y * GRID + sx];
    }
  }
  if (sleepyEdge) {
    const zx = edgeSide === 'right' ? 12 : 30;
    drawPattern(out, zx, 8 + (frame % 2 ? -1 : 0), [
      '1111111',
      '1wwwww1',
      '1111w11',
      '..1w1..',
      '.1w1111',
      '1wwwww1',
      '1111111'
    ], { '1': 1, 'w': 10 });
  }
  return out;
}

function buildCharacterSprite(options = {}) {
  const {
    character = 'uglycat',
    state = 'idle',
    frame = 0,
    isSubagent = false,
    isError = false,
    edgeSide = null,
    sleepyEdge = false,
    facing = 1,
    eyeDx = 0,
    fastTyping = false
  } = options;

  if (state === 'peekaboo') {
    return buildPeekabooComposite(character, frame, eyeDx);
  }
  if (state === 'edge_peek' && edgeSide) {
    return buildEdgePeekComposite(character, edgeSide, frame, sleepyEdge, eyeDx);
  }

  const effectiveEyeDx = facing < 0 ? -eyeDx : eyeDx;
  const buf = renderBaseCharacter(character, state, frame, isSubagent, isError, effectiveEyeDx, fastTyping);
  return facing < 0 ? flipHorizontal(buf) : buf;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    GRID,
    CHARACTER_LIST,
    CHARACTER_IDS,
    SIGNATURE_PALETTES,
    expandRetroPalette,
    resolveCharacterForTask,
    resolvePetPalette,
    buildCharacterSprite
  };
}
if (typeof window !== 'undefined') {
  window.AgCharacters = {
    GRID,
    CHARACTER_LIST,
    CHARACTER_IDS,
    SIGNATURE_PALETTES,
    expandRetroPalette,
    resolveCharacterForTask,
    resolvePetPalette,
    buildCharacterSprite
  };
}
})();
