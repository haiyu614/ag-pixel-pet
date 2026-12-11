'use strict';

/**
 * 32x32 Authentic Tamagotchi / GameBoy Pixel Sprite Composer & Particle Engine.
 * Every pixel is placed on a strict integer 32x32 grid using palette indices:
 *   0 = transparent
 *   1 = outline  (deep ink)
 *   2 = shadow   (mid-dark)
 *   3 = body     (main fill)
 *   4 = highlight (bright sheen / cheeks)
 *   5 = accent   (visor / active indicator)
 *   6 = alert    (retro brick-red)
 */

const GRID = 32;

// Base rounded Tamagotchi torso + head (drawn with slight squash/bounce offset)
const BASE_BODY_ROWS = [
  { y: 10, x1: 11, x2: 20 },
  { y: 11, x1: 10, x2: 21 },
  { y: 12, x1: 9,  x2: 22 },
  { y: 13, x1: 9,  x2: 22 },
  { y: 14, x1: 8,  x2: 23 },
  { y: 15, x1: 8,  x2: 23 },
  { y: 16, x1: 8,  x2: 23 },
  { y: 17, x1: 8,  x2: 23 },
  { y: 18, x1: 8,  x2: 23 },
  { y: 19, x1: 8,  x2: 23 },
  { y: 20, x1: 9,  x2: 22 },
  { y: 21, x1: 9,  x2: 22 },
  { y: 22, x1: 10, x2: 21 },
  { y: 23, x1: 11, x2: 20 }
];

// Curled compact sleeping body for `nap` (snuggled low near taskbar to reduce footprint)
const NAP_BODY_ROWS = [
  { y: 19, x1: 10, x2: 21 },
  { y: 20, x1: 8,  x2: 23 },
  { y: 21, x1: 7,  x2: 24 },
  { y: 22, x1: 7,  x2: 24 },
  { y: 23, x1: 7,  x2: 24 },
  { y: 24, x1: 7,  x2: 24 },
  { y: 25, x1: 8,  x2: 23 },
  { y: 26, x1: 9,  x2: 22 },
  { y: 27, x1: 11, x2: 20 }
];

function createBuffer() {
  return new Uint8Array(GRID * GRID);
}

function setPx(buf, x, y, c) {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || xi >= GRID || yi < 0 || yi >= GRID) return;
  buf[yi * GRID + xi] = c;
}

function getPx(buf, x, y) {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || xi >= GRID || yi < 0 || yi >= GRID) return 0;
  return buf[yi * GRID + xi];
}

function drawRect(buf, x, y, w, h, c) {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      setPx(buf, x + dx, y + dy, c);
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

// Auto-outline any filled pixels (> 1) with index 1 on 4-neighbors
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

function drawBodyShape(buf, rows, ox, oy) {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    for (let x = row.x1; x <= row.x2; x++) {
      // Subtle LCD shading on bottom and right inner rim, shine on top-left
      let col = 3;
      if (i >= rows.length - 2 || x === row.x2) col = 2;
      else if (i <= 2 && x <= row.x1 + 3) col = 4;
      setPx(buf, x + ox, row.y + oy, col);
    }
  }
}

function drawEars(buf, ox, oy, style) {
  // Twin Tamagotchi rabbit/cat pixel ears
  if (style === 'droop') {
    drawRect(buf, 8 + ox, 14 + oy, 2, 3, 3);
    drawRect(buf, 22 + ox, 14 + oy, 2, 3, 3);
    return;
  }
  if (style === 'perk_left') {
    // Left ear perked tall for listening!
    drawRect(buf, 9 + ox, 5 + oy, 3, 6, 3);
    drawRect(buf, 10 + ox, 6 + oy, 1, 4, 4);
    drawRect(buf, 19 + ox, 7 + oy, 3, 4, 3);
    setPx(buf, 20 + ox, 8 + oy, 4);
    return;
  }
  if (style === 'bounce_left') {
    drawRect(buf, 9 + ox, 6 + oy, 3, 5, 3);
    setPx(buf, 10 + ox, 7 + oy, 4);
    drawRect(buf, 20 + ox, 7 + oy, 3, 4, 3);
    setPx(buf, 21 + ox, 8 + oy, 4);
    return;
  }
  if (style === 'bounce_right') {
    drawRect(buf, 9 + ox, 7 + oy, 3, 4, 3);
    setPx(buf, 10 + ox, 8 + oy, 4);
    drawRect(buf, 20 + ox, 6 + oy, 3, 5, 3);
    setPx(buf, 21 + ox, 7 + oy, 4);
    return;
  }
  // Standard upright cute ears
  drawRect(buf, 10 + ox, 6 + oy, 3, 5, 3);
  setPx(buf, 11 + ox, 7 + oy, 4);
  setPx(buf, 11 + ox, 8 + oy, 4);
  drawRect(buf, 19 + ox, 6 + oy, 3, 5, 3);
  setPx(buf, 20 + ox, 7 + oy, 4);
  setPx(buf, 20 + ox, 8 + oy, 4);
}

function drawFeet(buf, ox, oy, mode, frame) {
  if (mode === 'none') return;
  if (mode === 'jump') {
    drawRect(buf, 11 + ox, 24 + oy, 3, 2, 2);
    drawRect(buf, 18 + ox, 24 + oy, 3, 2, 2);
    return;
  }
  if (mode === 'run' || mode === 'dodge') {
    const shift = frame % 2 === 0 ? -1 : 1;
    drawRect(buf, 10 + ox + shift, 24 + oy, 3, 2, 2);
    drawRect(buf, 19 + ox - shift, 24 + oy + (frame % 2 === 0 ? 0 : -1), 3, 2, 2);
    return;
  }
  if (mode === 'dance') {
    const leftUp = frame % 2 === 0 ? -1 : 0;
    const rightUp = frame % 2 === 0 ? 0 : -1;
    drawRect(buf, 10 + ox, 24 + oy + leftUp, 3, 2, 2);
    drawRect(buf, 19 + ox, 24 + oy + rightUp, 3, 2, 2);
    return;
  }
  // Standing feet
  drawRect(buf, 11 + ox, 24 + oy, 3, 2, 2);
  drawRect(buf, 18 + ox, 24 + oy, 3, 2, 2);
}

function drawArms(buf, ox, oy, mode, frame) {
  if (mode === 'rest') {
    drawRect(buf, 6 + ox, 17 + oy, 2, 3, 3);
    drawRect(buf, 24 + ox, 17 + oy, 2, 3, 3);
  } else if (mode === 'dance') {
    if (frame % 4 === 0 || frame % 4 === 1) {
      // Left arm up, right arm out
      drawRect(buf, 5 + ox, 13 + oy, 2, 4, 3);
      drawRect(buf, 24 + ox, 17 + oy, 3, 2, 3);
    } else {
      // Right arm up, left arm out
      drawRect(buf, 5 + ox, 17 + oy, 3, 2, 3);
      drawRect(buf, 25 + ox, 13 + oy, 2, 4, 3);
    }
  } else if (mode === 'celebrate' || mode === 'alert') {
    const lift = frame % 2 === 0 ? 0 : -1;
    drawRect(buf, 5 + ox, 12 + oy + lift, 2, 4, 3);
    drawRect(buf, 25 + ox, 12 + oy + lift, 2, 4, 3);
  } else if (mode === 'wave_one') {
    // Polite decision-needed beckoning: left paw raised high waving, right paw at side
    const waveX = frame % 2 === 0 ? 4 : 6;
    drawRect(buf, waveX + ox, 10 + oy, 2, 5, 3);
    drawRect(buf, 24 + ox, 17 + oy, 2, 3, 3);
  } else if (mode === 'goodbye') {
    // Gentle low wave for user-canceled task
    const lift = frame % 2 === 0 ? 0 : -1;
    drawRect(buf, 6 + ox, 17 + oy, 2, 3, 3);
    drawRect(buf, 24 + ox, 14 + oy + lift, 2, 4, 3);
  } else if (mode === 'slump') {
    // Drooped slumped arms for failure / error
    drawRect(buf, 6 + ox, 19 + oy, 2, 3, 2);
    drawRect(buf, 24 + ox, 19 + oy, 2, 3, 2);
  } else if (mode === 'listen') {
    // Left paw cupped up near ear
    drawRect(buf, 5 + ox, 12 + oy, 3, 3, 3);
    drawRect(buf, 24 + ox, 17 + oy, 2, 3, 3);
  } else if (mode === 'think') {
    // Right paw resting on chin
    drawRect(buf, 6 + ox, 17 + oy, 2, 3, 3);
    drawRect(buf, 22 + ox, 18 + oy, 3, 2, 3);
  } else if (mode === 'run' || mode === 'dodge') {
    const swing = frame % 2 === 0 ? -1 : 1;
    drawRect(buf, 5 + ox, 16 + oy + swing, 3, 2, 3);
    drawRect(buf, 24 + ox, 16 + oy - swing, 3, 2, 3);
  }
}

function drawFace(buf, ox, oy, expr, lookDir) {
  const lx = lookDir || 0;
  if (expr === 'blink' || expr === 'nap') {
    // Closed peaceful eyes: --  --
    drawRect(buf, 11 + ox, 16 + oy, 3, 1, 1);
    drawRect(buf, 18 + ox, 16 + oy, 3, 1, 1);
    if (expr === 'nap') {
      setPx(buf, 15 + ox, 18 + oy, 1);
      setPx(buf, 16 + ox, 18 + oy, 1);
    } else {
      drawRect(buf, 15 + ox, 18 + oy, 2, 1, 1);
    }
    return;
  }

  if (expr === 'happy') {
    // Joyful ^ ^ eyes
    setPx(buf, 11 + ox, 16 + oy, 1);
    setPx(buf, 12 + ox, 15 + oy, 1);
    setPx(buf, 13 + ox, 16 + oy, 1);
    setPx(buf, 18 + ox, 16 + oy, 1);
    setPx(buf, 19 + ox, 15 + oy, 1);
    setPx(buf, 20 + ox, 16 + oy, 1);
    // Big cheerful mouth + cheeks
    drawRect(buf, 14 + ox, 18 + oy, 4, 2, 1);
    drawRect(buf, 15 + ox, 19 + oy, 2, 1, 4);
    setPx(buf, 10 + ox, 17 + oy, 4);
    setPx(buf, 21 + ox, 17 + oy, 4);
    return;
  }

  if (expr === 'dizzy_x') {
    // Classic X X knocked-out eyes + wavy frown for task error / failure
    setPx(buf, 11 + ox, 15 + oy, 1); setPx(buf, 13 + ox, 15 + oy, 1);
    setPx(buf, 12 + ox, 16 + oy, 1);
    setPx(buf, 11 + ox, 17 + oy, 1); setPx(buf, 13 + ox, 17 + oy, 1);

    setPx(buf, 18 + ox, 15 + oy, 1); setPx(buf, 20 + ox, 15 + oy, 1);
    setPx(buf, 19 + ox, 16 + oy, 1);
    setPx(buf, 18 + ox, 17 + oy, 1); setPx(buf, 20 + ox, 17 + oy, 1);

    // Wavy sad frown
    setPx(buf, 14 + ox, 20 + oy, 1);
    setPx(buf, 15 + ox, 19 + oy, 1);
    setPx(buf, 16 + ox, 19 + oy, 1);
    setPx(buf, 17 + ox, 20 + oy, 1);
    return;
  }

  if (expr === 'eager') {
    // Bright sparkling expectant eyes + cute calling-out smile for needs_input
    drawRect(buf, 11 + ox + lx, 14 + oy, 3, 3, 1);
    setPx(buf, 11 + ox + lx, 14 + oy, 4);
    setPx(buf, 13 + ox + lx, 16 + oy, 4);
    drawRect(buf, 18 + ox + lx, 14 + oy, 3, 3, 1);
    setPx(buf, 18 + ox + lx, 14 + oy, 4);
    setPx(buf, 20 + ox + lx, 16 + oy, 4);
    // Cute calling 'o' mouth + rosy cheeks
    drawRect(buf, 15 + ox, 18 + oy, 2, 2, 1);
    setPx(buf, 10 + ox, 17 + oy, 4);
    setPx(buf, 21 + ox, 17 + oy, 4);
    return;
  }

  if (expr === 'sigh') {
    // Calm half-closed eyes + gentle sigh mouth for canceled task
    drawRect(buf, 11 + ox, 16 + oy, 3, 1, 1);
    drawRect(buf, 18 + ox, 16 + oy, 3, 1, 1);
    setPx(buf, 15 + ox, 19 + oy, 1);
    setPx(buf, 16 + ox, 19 + oy, 1);
    return;
  }

  if (expr === 'alert') {
    // Wide startled eyes
    drawRect(buf, 11 + ox, 14 + oy, 3, 3, 1);
    setPx(buf, 12 + ox, 15 + oy, 4);
    drawRect(buf, 18 + ox, 14 + oy, 3, 3, 1);
    setPx(buf, 19 + ox, 15 + oy, 4);
    // Open 'O' mouth
    drawRect(buf, 15 + ox, 18 + oy, 2, 2, 1);
    return;
  }

  if (expr === 'focus') {
    // Determined / reading eyes
    drawRect(buf, 11 + ox + lx, 15 + oy, 2, 2, 1);
    drawRect(buf, 19 + ox + lx, 15 + oy, 2, 2, 1);
    drawRect(buf, 14 + ox, 18 + oy, 4, 1, 1);
    return;
  }

  // Standard cute glossy eyes + 'w' smile + cheeks
  drawRect(buf, 11 + ox + lx, 15 + oy, 2, 2, 1);
  setPx(buf, 11 + ox + lx, 15 + oy, 4);
  drawRect(buf, 19 + ox + lx, 15 + oy, 2, 2, 1);
  setPx(buf, 19 + ox + lx, 15 + oy, 4);
  // Tiny cute smile
  setPx(buf, 14 + ox, 18 + oy, 1);
  setPx(buf, 15 + ox, 19 + oy, 1);
  setPx(buf, 16 + ox, 19 + oy, 1);
  setPx(buf, 17 + ox, 18 + oy, 1);
  // Soft pixel cheeks
  setPx(buf, 10 + ox, 17 + oy, 4);
  setPx(buf, 21 + ox, 17 + oy, 4);
}

function drawSubagentVisor(buf, ox, oy) {
  // Subtle pixel headband across forehead to distinguish subagent mini-clones at a glance
  drawRect(buf, 10 + ox, 12 + oy, 12, 2, 5);
  setPx(buf, 15 + ox, 12 + oy, 4);
  setPx(buf, 16 + ox, 12 + oy, 4);
}

function drawProps(buf, state, frame, isError) {
  if (state === 'dancing') {
    // Floating pixel musical note ♪ alternating sides
    const nx = frame % 2 === 0 ? 25 : 2;
    const ny = frame % 2 === 0 ? 3 : 4;
    drawPattern(buf, nx, ny, [
      '..111',
      '..1.1',
      '..1..',
      '111..',
      '111..'
    ], { '1': 1 });
  } else if (state === 'listening') {
    // Animated pixel soundwave arcs near the perked left ear
    const wavePhase = frame % 3;
    drawPattern(buf, 1, 7, [
      '..1',
      '.1.',
      '.1.',
      '..1'
    ], { '1': 1 });
    if (wavePhase >= 1) {
      drawPattern(buf, 3, 6, [
        '.1',
        '1.',
        '1.',
        '1.',
        '.1'
      ], { '1': 5 });
    }
    if (wavePhase >= 2) {
      setPx(buf, 1, 5, 5);
      setPx(buf, 1, 12, 5);
    }
  } else if (state === 'thinking') {
    // Floating blinking '?' or tiny pixel lightbulb
    if (frame % 4 < 2) {
      drawPattern(buf, 24, 2, [
        '.111.',
        '1...1',
        '...1.',
        '..1..',
        '.....',
        '..1..'
      ], { '1': 1 });
    } else {
      drawPattern(buf, 24, 2, [
        '.111.',
        '14441',
        '14441',
        '.121.',
        '..1..'
      ], { '1': 1, '2': 2, '4': 4 });
    }
  } else if (state === 'reading') {
    // Tiny open pixel book held in front
    drawPattern(buf, 10, 20, [
      '111111111111',
      '144441144441',
      '142241142241',
      '144441144441',
      '142241142241',
      '111111111111'
    ], { '1': 1, '2': 2, '4': 4 });
  } else if (state === 'nap') {
    // Floating pixel Zzz tucked closely above sleeping body
    const shift = frame % 2 === 0 ? 0 : -1;
    drawPattern(buf, 22, 9 + shift, [
      '1111',
      '..1.',
      '.1..',
      '1111'
    ], { '1': 1 });
    drawPattern(buf, 17, 14 - shift, [
      '111',
      '.1.',
      '111'
    ], { '1': 2 });
  } else if (state === 'error' || (state === 'alert' && isError)) {
    // Orbiting retro brick-red dizzy stars + pixel sweat drop + red X badge
    const orbit = frame % 4;
    const starPositions = [
      [8, 2], [15, 0], [22, 2], [15, 4]
    ];
    const p1 = starPositions[orbit];
    const p2 = starPositions[(orbit + 2) % 4];
    drawPattern(buf, p1[0], p1[1], ['.6.', '646', '.6.'], { '6': 6, '4': 4 });
    drawPattern(buf, p2[0], p2[1], ['.1.', '161', '.1.'], { '1': 1, '6': 6 });
    // Sweat drop on side
    const dropY = frame % 2 === 0 ? 11 : 12;
    drawPattern(buf, 25, dropY, ['.1.', '141', '.1.'], { '1': 1, '4': 4 });
  } else if (state === 'needs_input' || state === 'alert') {
    // Bouncing high-contrast pixel '?' decision placard above head + waving flag
    const hop = frame % 2 === 0 ? 0 : 1;
    drawPattern(buf, 12, hop, [
      '1111111',
      '1444441',
      '1411141',
      '1444141',
      '1441441',
      '1444441',
      '1441441',
      '1111111'
    ], { '1': 1, '4': 4 });
    // Little pixel pennant held in waving left paw
    const fx = frame % 2 === 0 ? 1 : 3;
    drawPattern(buf, fx, 6, [
      '155',
      '154',
      '1..',
      '1..'
    ], { '1': 1, '4': 4, '5': 5 });
  } else if (state === 'chase') {
    // Running dust + miniature floating '?' so user knows why pet is chasing their cursor!
    if (frame % 2 === 0) {
      drawPattern(buf, 2, 23, ['.11', '141'], { '1': 2, '4': 4 });
    } else {
      drawPattern(buf, 4, 24, ['141'], { '1': 2, '4': 4 });
    }
    const qy = frame % 2 === 0 ? 0 : 1;
    drawPattern(buf, 23, qy, [
      '.111.',
      '14441',
      '...1.',
      '..1..',
      '..1..'
    ], { '1': 1, '4': 4 });
  } else if (state === 'canceled') {
    // Small calm sigh puff drifting upward
    const sy = frame % 2 === 0 ? 4 : 3;
    drawPattern(buf, 23, sy, [
      '.22',
      '242',
      '22.'
    ], { '2': 2, '4': 4 });
  } else if (state === 'celebrate') {
    // Pixel sparkles around head
    const yOff = frame % 2 === 0 ? 0 : 1;
    drawPattern(buf, 3, 2 + yOff, ['.1.', '141', '.1.'], { '1': 1, '4': 4 });
    drawPattern(buf, 26, 3 - yOff, ['.1.', '141', '.1.'], { '1': 1, '4': 4 });
    setPx(buf, 15, 1 + yOff, 4);
    setPx(buf, 16, 2 + yOff, 1);
  } else if (state === 'running') {
    // Tiny speed dust puff behind feet
    if (frame % 2 === 0) {
      drawPattern(buf, 2, 23, ['.11', '141'], { '1': 2, '4': 4 });
    } else {
      drawPattern(buf, 4, 24, ['141'], { '1': 2, '4': 4 });
    }
  } else if (state === 'dodge') {
    // Cute surprise sweat drop
    drawPattern(buf, 25, 8, ['.1.', '141', '.1.'], { '1': 1, '4': 4 });
  }
}

/**
 * Render bottom-edge peek-a-boo (`peekaboo`) sprite:
 * Hides behind the bottom taskbar edge with only twin ears, curious peeking eyes,
 * and tiny paws poking up (< 42% vertical height).
 */
function buildPeekabooBuffer(frame) {
  const buf = createBuffer();
  const phase = frame % 8;
  // phase 0..1: ducked super low (just ears + crown); phase 2..5: peeking up looking around; 6..7: ducking shyly
  const duckY = (phase <= 1) ? 5 : (phase >= 6 ? 3 : 0);
  const lookX = phase === 3 ? -1 : (phase === 4 ? 1 : 0);
  const isBlink = phase === 5;

  // Twin cute ears poking up
  drawRect(buf, 10, 19 + duckY, 3, 5, 3);
  setPx(buf, 11, 20 + duckY, 4);
  setPx(buf, 11, 21 + duckY, 4);
  drawRect(buf, 19, 19 + duckY, 3, 5, 3);
  setPx(buf, 20, 20 + duckY, 4);
  setPx(buf, 20, 21 + duckY, 4);

  // Upper half of rounded head peeking over the bottom edge
  const headRows = [
    { y: 23, x1: 11, x2: 20 },
    { y: 24, x1: 10, x2: 21 },
    { y: 25, x1: 9,  x2: 22 },
    { y: 26, x1: 8,  x2: 23 },
    { y: 27, x1: 8,  x2: 23 },
    { y: 28, x1: 8,  x2: 23 },
    { y: 29, x1: 8,  x2: 23 },
    { y: 30, x1: 8,  x2: 23 },
    { y: 31, x1: 8,  x2: 23 }
  ];
  for (let i = 0; i < headRows.length; i++) {
    const row = headRows[i];
    const ry = row.y + duckY;
    if (ry >= GRID) continue;
    for (let x = row.x1; x <= row.x2; x++) {
      const col = (i <= 1 && x <= row.x1 + 3) ? 4 : (x === row.x2 ? 2 : 3);
      setPx(buf, x, ry, col);
    }
  }

  // Tiny paws gripping the taskbar edge when peeking up
  if (duckY <= 3) {
    drawRect(buf, 7, 29 + Math.min(duckY, 1), 3, 2, 3);
    drawRect(buf, 22, 29 + Math.min(duckY, 1), 3, 2, 3);
  }

  applyOutline(buf);

  // Curious peeking eyes when head is raised
  if (duckY <= 3) {
    const ey = 27 + duckY;
    if (isBlink) {
      drawRect(buf, 11, ey + 1, 3, 1, 1);
      drawRect(buf, 18, ey + 1, 3, 1, 1);
    } else {
      drawRect(buf, 11 + lookX, ey, 2, 2, 1);
      setPx(buf, 11 + lookX, ey, 4);
      drawRect(buf, 19 + lookX, ey, 2, 2, 1);
      setPx(buf, 19 + lookX, ey, 4);
    }
    // Shy blush pixel cheeks
    if (ey + 2 < GRID) {
      setPx(buf, 10, ey + 2, 4);
      setPx(buf, 21, ey + 2, 4);
    }
  }

  // Tiny curiosity dot when fully peeking
  if (phase === 3) {
    setPx(buf, 15, 16, 1);
    setPx(buf, 16, 16, 4);
  }

  return buf;
}

/**
 * Render an expressive half-body edge-peeking sprite clinging to the left or right screen border.
 */
function buildEdgePeekBuffer(side, frame, sleepyEdge) {
  const buf = createBuffer();
  const phase = frame % 8;
  // Gentle lean-out breathing motion (only protrudes ~12..14 logical pixels from screen edge!)
  const leanOut = sleepyEdge ? 0 : (phase >= 2 && phase <= 5 ? 2 : 0);
  const blink = sleepyEdge || phase === 6;
  const glanceY = (!sleepyEdge && (phase === 3 || phase === 4)) ? -1 : 0;

  if (side === 'right') {
    const baseX = 20 - leanOut;
    // Rounded half-body anchored flush to right border (x = 31)
    drawRect(buf, baseX + 1, 11, 31 - baseX, 13, 3);
    drawRect(buf, baseX, 13, 2, 9, 3);
    // Highlight sheen on forehead
    drawRect(buf, baseX + 2, 12, 3, 2, 4);
    // Shadow along bottom rim
    drawRect(buf, baseX + 1, 22, 31 - baseX, 2, 2);
    // Twin ears peeking out
    drawRect(buf, baseX + 2, 6, 3, 5, 3);
    setPx(buf, baseX + 3, 7, 4);
    drawRect(buf, Math.min(28, baseX + 7), 7, 3, 4, 3);
    setPx(buf, Math.min(29, baseX + 8), 8, 4);
    // Tiny paws gripping the screen edge
    drawRect(buf, baseX - 2, 18, 3, 2, 3);
    drawRect(buf, baseX - 1, 21, 2, 2, 3);

    applyOutline(buf);

    // Eyes looking left into desktop
    if (blink) {
      drawRect(buf, baseX + 2, 16, 3, 1, 1);
      drawRect(buf, Math.min(28, baseX + 7), 16, 2, 1, 1);
    } else {
      drawRect(buf, baseX + 2, 15 + glanceY, 2, 2, 1);
      setPx(buf, baseX + 2, 15 + glanceY, 4);
      drawRect(buf, Math.min(28, baseX + 7), 15 + glanceY, 2, 2, 1);
      setPx(buf, Math.min(28, baseX + 7), 15 + glanceY, 4);
    }
    setPx(buf, baseX + 1, 17, 4); // cheek
    if (sleepyEdge) {
      const zShift = frame % 2 === 0 ? 0 : -1;
      drawPattern(buf, baseX - 5, 5 + zShift, ['111', '.1.', '111'], { '1': 1 });
    }
  } else {
    const rightX = 11 + leanOut;
    // Rounded half-body anchored flush to left border (x = 0)
    drawRect(buf, 0, 11, rightX, 13, 3);
    drawRect(buf, rightX, 13, 2, 9, 3);
    drawRect(buf, Math.max(1, rightX - 5), 12, 3, 2, 4);
    drawRect(buf, 0, 22, rightX, 2, 2);
    // Twin ears
    drawRect(buf, Math.max(1, rightX - 9), 7, 3, 4, 3);
    setPx(buf, Math.max(2, rightX - 8), 8, 4);
    drawRect(buf, Math.max(4, rightX - 4), 6, 3, 5, 3);
    setPx(buf, Math.max(5, rightX - 3), 7, 4);
    // Tiny paws gripping edge
    drawRect(buf, rightX + 1, 18, 3, 2, 3);
    drawRect(buf, rightX + 1, 21, 2, 2, 3);

    applyOutline(buf);

    // Eyes looking right into desktop
    if (blink) {
      drawRect(buf, Math.max(2, rightX - 8), 16, 2, 1, 1);
      drawRect(buf, Math.max(5, rightX - 4), 16, 3, 1, 1);
    } else {
      drawRect(buf, Math.max(2, rightX - 8), 15 + glanceY, 2, 2, 1);
      setPx(buf, Math.max(3, rightX - 7), 15 + glanceY, 4);
      drawRect(buf, Math.max(6, rightX - 3), 15 + glanceY, 2, 2, 1);
      setPx(buf, Math.max(7, rightX - 2), 15 + glanceY, 4);
    }
    setPx(buf, rightX - 1, 17, 4);
    if (sleepyEdge) {
      const zShift = frame % 2 === 0 ? 0 : -1;
      drawPattern(buf, rightX + 3, 5 + zShift, ['111', '.1.', '111'], { '1': 1 });
    }
  }
  return buf;
}

/**
 * Compose a 32x32 pixel buffer for the given animation state & frame index.
 */
function buildSpriteBuffer(options) {
  const {
    state = 'idle',
    frame = 0,
    isSubagent = false,
    isError = false,
    edgeSide = null,
    sleepyEdge = false,
    facing = 1 // 1 = right/front, -1 = flipped horizontally
  } = options || {};

  if (state === 'edge_peek' && edgeSide) {
    return buildEdgePeekBuffer(edgeSide, frame, sleepyEdge);
  }
  if (state === 'peekaboo') {
    return buildPeekabooBuffer(frame);
  }

  const buf = createBuffer();
  let ox = 0;
  let oy = 0;
  let earStyle = 'normal';
  let armMode = 'rest';
  let footMode = 'stand';
  let faceExpr = 'normal';
  let lookDir = 0;

  if (state === 'nap') {
    oy = frame % 2 === 0 ? 0 : 1;
    drawBodyShape(buf, NAP_BODY_ROWS, 0, oy);
    drawEars(buf, 0, oy + 3, 'droop');
    applyOutline(buf);
    drawFace(buf, 0, oy + 7, 'nap', 0);
    if (isSubagent) drawSubagentVisor(buf, 0, oy + 8);
    drawProps(buf, 'nap', frame, false);
    return buf;
  }

  switch (state) {
    case 'idle': {
      oy = frame % 4 === 2 ? 1 : 0;
      if (frame % 16 === 7) faceExpr = 'blink';
      else if (frame % 24 >= 18 && frame % 24 <= 20) lookDir = 1;
      else if (frame % 24 >= 21 && frame % 24 <= 23) lookDir = -1;
      break;
    }
    case 'listening': {
      oy = frame % 2 === 0 ? 0 : 1;
      ox = -1;
      earStyle = 'perk_left';
      armMode = 'listen';
      faceExpr = 'normal';
      lookDir = -1;
      break;
    }
    case 'thinking': {
      oy = frame % 4 < 2 ? 0 : 1;
      armMode = 'think';
      faceExpr = 'focus';
      lookDir = frame % 4 < 2 ? 1 : 0;
      break;
    }
    case 'reading': {
      oy = frame % 4 === 2 ? 1 : 0;
      faceExpr = 'focus';
      lookDir = frame % 4 < 2 ? -1 : 1;
      break;
    }
    case 'dancing': {
      const f = frame % 4;
      ox = f === 0 ? -1 : f === 2 ? 1 : 0;
      oy = f % 2 === 0 ? -1 : 1;
      earStyle = f < 2 ? 'bounce_left' : 'bounce_right';
      armMode = 'dance';
      footMode = 'dance';
      faceExpr = 'happy';
      break;
    }
    case 'running':
    case 'chase': {
      oy = frame % 2 === 0 ? -1 : 0;
      earStyle = frame % 2 === 0 ? 'bounce_left' : 'bounce_right';
      armMode = 'run';
      footMode = 'run';
      faceExpr = state === 'chase' ? 'eager' : 'focus';
      lookDir = 1;
      break;
    }
    case 'error': {
      ox = frame % 2 === 0 ? -1 : 1;
      oy = 1;
      earStyle = 'droop';
      armMode = 'slump';
      footMode = 'stand';
      faceExpr = 'dizzy_x';
      break;
    }
    case 'needs_input': {
      oy = frame % 2 === 0 ? -1 : 0;
      earStyle = 'perk_left';
      armMode = 'wave_one';
      footMode = 'stand';
      faceExpr = 'eager';
      break;
    }
    case 'canceled': {
      oy = frame % 4 < 2 ? 0 : 1;
      earStyle = 'droop';
      armMode = 'goodbye';
      footMode = 'stand';
      faceExpr = 'sigh';
      break;
    }
    case 'alert': {
      oy = frame % 2 === 0 ? -2 : 0;
      armMode = 'alert';
      footMode = 'jump';
      faceExpr = isError ? 'dizzy_x' : 'eager';
      break;
    }
    case 'celebrate': {
      oy = frame % 2 === 0 ? -3 : 0;
      earStyle = frame % 2 === 0 ? 'bounce_left' : 'bounce_right';
      armMode = 'celebrate';
      footMode = 'jump';
      faceExpr = 'happy';
      break;
    }
    case 'dodge': {
      oy = frame % 2 === 0 ? -1 : 0;
      armMode = 'run';
      footMode = 'dodge';
      faceExpr = 'alert';
      break;
    }
    default:
      break;
  }

  // Layer order: feet -> ears -> arms -> body -> crisp 1px outline -> face -> visor -> props
  drawFeet(buf, ox, oy, footMode, frame);
  drawEars(buf, ox, oy, earStyle);
  drawArms(buf, ox, oy, armMode, frame);
  drawBodyShape(buf, BASE_BODY_ROWS, ox, oy);
  applyOutline(buf);
  if (isSubagent) drawSubagentVisor(buf, ox, oy);
  drawFace(buf, ox, oy, faceExpr, lookDir);
  drawProps(buf, state, frame, isError);

  if (facing < 0) {
    const flipped = createBuffer();
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        flipped[y * GRID + (GRID - 1 - x)] = buf[y * GRID + x];
      }
    }
    return flipped;
  }

  return buf;
}

/**
 * Draw a 32x32 pixel buffer onto a 2D canvas context with sharp integer pixel blocks.
 */
function renderSpriteToContext(ctx, buf, x, y, pixelSize, palette, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha !== undefined ? alpha : 1;
  const map = palette.sprite;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const ps = Math.max(1, pixelSize);

  for (let py = 0; py < GRID; py++) {
    const rowOff = py * GRID;
    for (let px = 0; px < GRID; px++) {
      const idx = buf[rowOff + px];
      if (idx === 0) continue;
      ctx.fillStyle = map[idx] || map[1];
      ctx.fillRect(
        Math.round(rx + px * ps),
        Math.round(ry + py * ps),
        Math.ceil(ps),
        Math.ceil(ps)
      );
    }
  }
  ctx.restore();
}

/**
 * Lightweight retro square-pixel particle emitter (split poof, merge trail, celebration confetti).
 */
class PixelParticleSystem {
  constructor() {
    this.particles = [];
  }

  emitSplit(x, y, count = 12, palette = null) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
      const speed = 45 + Math.random() * 65;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 15,
        size: i % 2 === 0 ? 4 : 3,
        colorKey: i % 3 === 0 ? 4 : i % 3 === 1 ? 3 : 1,
        palette,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.2,
        gravity: 90
      });
    }
  }

  emitCelebrate(x, y, count = 16, palette = null) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = 65 + Math.random() * 90;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: i % 2 === 0 ? 4 : 3,
        colorKey: i % 3 === 0 ? 4 : i % 3 === 1 ? 3 : 1,
        palette,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
        gravity: 180
      });
    }
  }

  emitMergeTrail(fromX, fromY, toX, toY, palette = null) {
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      this.particles.push({
        x: fromX + (toX - fromX) * t + (Math.random() - 0.5) * 8,
        y: fromY + (toY - fromY) * t + (Math.random() - 0.5) * 8,
        vx: (toX - fromX) * 1.8,
        vy: (toY - fromY) * 1.8,
        size: 3,
        colorKey: i % 2 === 0 ? 4 : 3,
        palette,
        life: 0,
        maxLife: 0.32,
        gravity: 0
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  render(ctx, fallbackPalette) {
    if (this.particles.length === 0) return;
    ctx.save();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      const pal = p.palette || fallbackPalette;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pal.sprite[p.colorKey] || pal.sprite[1];
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.restore();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { GRID, buildSpriteBuffer, renderSpriteToContext, PixelParticleSystem };
}
if (typeof window !== 'undefined') {
  window.AgSprites = { GRID, buildSpriteBuffer, renderSpriteToContext, PixelParticleSystem };
}
