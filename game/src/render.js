// Canvas painter for Thornbanner Vale: terrain, vector units, panels, overlays.
// All art is paths drawn at runtime — no images, no fonts, no network.
import { W, H, TERRAIN, SKILLS, terrainAt, turnOrder, key } from './engine.js';

export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 24, y: 96, tile: 64 };
BOARD.w = W * BOARD.tile;
BOARD.h = H * BOARD.tile;
export const PANEL = { x: BOARD.x + BOARD.w + 16, y: 96, w: 1280 - (BOARD.x + BOARD.w + 16) - 24, h: BOARD.h };

const INK = '#f3e9d2';
const MUTED = '#b8ab8d';
const GOLD = '#e8b34b';
const PANEL_BG = '#1c2a24';
const PANEL_EDGE = '#8a6d3b';

export const tileCenter = (x, y) => ({
  px: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  py: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});

function hash(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = PANEL_BG) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 10);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  rr(ctx, x + 4, y + 4, w - 8, h - 8, 7);
  ctx.strokeStyle = 'rgba(232,179,75,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, { size = 14, color = INK, bold = false, align = 'left', font = 'system-ui, sans-serif', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${bold ? '700 ' : ''}${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, opts = {}) {
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    ctx.font = `${opts.bold ? '700 ' : ''}${opts.size ?? 13}px ${opts.font ?? 'system-ui, sans-serif'}`;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, opts);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, opts);
  return cy + lineHeight;
}

// ---------- terrain ----------
function drawTerrainTile(ctx, battle, x, y, time) {
  const px = BOARD.x + x * BOARD.tile;
  const py = BOARD.y + y * BOARD.tile;
  const t = BOARD.tile;
  const code = battle.level.map[y][x];
  const checker = (x + y) % 2 === 0;
  // base meadow
  const grad = ctx.createLinearGradient(px, py, px, py + t);
  if (code === 'W') { grad.addColorStop(0, '#2e6f8e'); grad.addColorStop(1, '#1d4e68'); }
  else if (code === 'L') { grad.addColorStop(0, '#5a2418'); grad.addColorStop(1, '#3c150e'); }
  else if (code === 'M') { grad.addColorStop(0, '#6d7268'); grad.addColorStop(1, '#4c5148'); }
  else if (checker) { grad.addColorStop(0, '#7fa653'); grad.addColorStop(1, '#6d9447'); }
  else { grad.addColorStop(0, '#759c4b'); grad.addColorStop(1, '#648a3f'); }
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, t, t);

  // grass speckles / flowers
  if (!'WLM'.includes(code)) {
    for (let i = 0; i < 7; i++) {
      const sx = px + 5 + hash(x, y, i) * (t - 10);
      const sy = py + 5 + hash(y, x, i + 20) * (t - 10);
      ctx.strokeStyle = 'rgba(46,84,32,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 2, sy - 5);
      ctx.moveTo(sx + 3, sy);
      ctx.lineTo(sx + 4, sy - 6);
      ctx.stroke();
    }
    if (hash(x, y, 99) > 0.72 && code === '.') {
      const fx = px + 12 + hash(x, y, 7) * 40;
      const fy = py + 12 + hash(x, y, 8) * 40;
      ctx.fillStyle = hash(x, y, 9) > 0.5 ? '#f2d06b' : '#e8e3f5';
      for (let p = 0; p < 5; p++) {
        ctx.beginPath();
        ctx.arc(fx + Math.cos(p * 1.257) * 3, fy + Math.sin(p * 1.257) * 3, 2.2, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = '#c96a2c';
      ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, 7); ctx.fill();
    }
  }

  if (code === 'R' || code === 'B') {
    ctx.fillStyle = code === 'B' ? '#9a8a72' : '#c2a878';
    ctx.fillRect(px + 3, py + 8, t - 6, t - 16);
    ctx.strokeStyle = 'rgba(90,70,45,0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 3 + (i * (t - 6)) / 4, py + 8);
      ctx.lineTo(px + 3 + (i * (t - 6)) / 4, py + t - 8);
      ctx.stroke();
    }
    if (code === 'B') {
      ctx.fillStyle = '#7a6a52';
      ctx.fillRect(px, py + 2, t, 7);
      ctx.fillRect(px, py + t - 9, t, 7);
      ctx.fillStyle = '#5d5040';
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(px + 4 + i * 13, py - 2, 5, 12);
        ctx.fillRect(px + 4 + i * 13, py + t - 10, 5, 12);
      }
    }
  }

  if (code === 'F') {
    const trees = [[18, 40, 1], [42, 34, 0.85], [30, 52, 0.7]];
    for (const [ox, oy, s] of trees) {
      ctx.fillStyle = 'rgba(30,50,25,0.35)';
      ctx.beginPath(); ctx.ellipse(px + ox, py + oy + 4, 13 * s, 5 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5a4028';
      ctx.fillRect(px + ox - 2.5 * s, py + oy - 8 * s, 5 * s, 12 * s);
      for (let layer = 0; layer < 3; layer++) {
        const wHalf = (16 - layer * 4) * s;
        const topY = py + oy - (16 + layer * 11) * s;
        ctx.fillStyle = ['#2e5d33', '#37703c', '#418246'][layer];
        ctx.beginPath();
        ctx.moveTo(px + ox - wHalf, topY + 16 * s);
        ctx.lineTo(px + ox, topY);
        ctx.lineTo(px + ox + wHalf, topY + 16 * s);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  if (code === 'H') {
    ctx.strokeStyle = 'rgba(120,96,55,0.8)';
    ctx.lineWidth = 2.5;
    for (const inset of [8, 17, 26]) {
      ctx.beginPath();
      ctx.ellipse(px + t / 2, py + t / 2 + 4, t / 2 - inset + 6, t / 2 - inset, 0, Math.PI * 0.95, Math.PI * 2.05);
      ctx.stroke();
    }
    ctx.fillStyle = '#a8a294';
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 50); ctx.lineTo(px + 24, py + 36); ctx.lineTo(px + 34, py + 50);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8d887c';
    ctx.beginPath();
    ctx.moveTo(px + 38, py + 54); ctx.lineTo(px + 46, py + 43); ctx.lineTo(px + 54, py + 54);
    ctx.closePath(); ctx.fill();
    // little banner on the high ground
    ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(px + 44, py + 34); ctx.lineTo(px + 44, py + 12); ctx.stroke();
    ctx.fillStyle = '#c9a13b';
    ctx.beginPath();
    ctx.moveTo(px + 44, py + 12); ctx.lineTo(px + 58, py + 16); ctx.lineTo(px + 44, py + 21);
    ctx.closePath(); ctx.fill();
  }

  if (code === 'W') {
    ctx.strokeStyle = 'rgba(190,230,245,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18;
      const off = Math.sin(time * 1.6 + x * 1.3 + i * 2) * 4;
      ctx.beginPath();
      for (let sx = 0; sx <= t; sx += 8) {
        const yy = wy + Math.sin((sx + off * 3) / 9) * 2.4;
        if (sx === 0) ctx.moveTo(px + sx, yy); else ctx.lineTo(px + sx, yy);
      }
      ctx.stroke();
    }
  }

  if (code === 'M') {
    const peak = (ox, base, hgt, wHalf, shade) => {
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(px + ox - wHalf, py + base);
      ctx.lineTo(px + ox, py + base - hgt);
      ctx.lineTo(px + ox + wHalf, py + base);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#eef2f0';
      ctx.beginPath();
      ctx.moveTo(px + ox - wHalf * 0.32, py + base - hgt * 0.72);
      ctx.lineTo(px + ox, py + base - hgt);
      ctx.lineTo(px + ox + wHalf * 0.32, py + base - hgt * 0.72);
      ctx.lineTo(px + ox + wHalf * 0.1, py + base - hgt * 0.8);
      ctx.lineTo(px + ox - wHalf * 0.08, py + base - hgt * 0.66);
      ctx.closePath(); ctx.fill();
    };
    peak(24, 58, 44, 22, '#5d625a');
    peak(44, 60, 34, 18, '#4c5148');
  }

  if (code === 'V') {
    ctx.fillStyle = 'rgba(60,45,25,0.3)';
    ctx.beginPath(); ctx.ellipse(px + 32, py + 54, 22, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8dcc0';
    ctx.fillRect(px + 14, py + 30, 36, 24);
    ctx.fillStyle = '#b8a888';
    ctx.fillRect(px + 14, py + 30, 36, 4);
    ctx.fillStyle = '#a34a2e';
    ctx.beginPath();
    ctx.moveTo(px + 9, py + 32); ctx.lineTo(px + 32, py + 14); ctx.lineTo(px + 55, py + 32);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a3a24';
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 14); ctx.lineTo(px + 55, py + 32); ctx.lineTo(px + 44, py + 32); ctx.lineTo(px + 32, py + 21);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a4028';
    ctx.fillRect(px + 28, py + 40, 9, 14);
    ctx.fillStyle = '#f2c94c';
    ctx.fillRect(px + 18, py + 38, 7, 7);
    ctx.fillRect(px + 40, py + 38, 7, 7);
  }

  if (code === 'K') {
    ctx.fillStyle = '#8d8a80';
    ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
    ctx.strokeStyle = 'rgba(60,58,50,0.6)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(px + 2, py + 2 + (i * (t - 4)) / 3); ctx.lineTo(px + t - 2, py + 2 + (i * (t - 4)) / 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + 2 + (i * (t - 4)) / 3 + (i % 2) * 8, py + 2); ctx.lineTo(px + 2 + (i * (t - 4)) / 3 + (i % 2) * 8, py + t - 2); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(232,179,75,0.25)';
    ctx.fillRect(px + 2, py + 2, t - 4, 5);
  }

  if (code === 'S') {
    ctx.fillStyle = '#cfc4a4';
    ctx.beginPath(); ctx.ellipse(px + 32, py + 46, 24, 11, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#8a7a55'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(px + 32, py + 46, 24, 11, 0, 0, 7); ctx.stroke();
    for (const ox of [14, 50]) {
      ctx.fillStyle = '#a89a78';
      ctx.fillRect(px + ox - 4, py + 16, 8, 32);
      ctx.fillStyle = '#c4b68f';
      ctx.fillRect(px + ox - 6, py + 12, 12, 6);
    }
    ctx.fillStyle = '#a89a78';
    ctx.fillRect(px + 8, py + 6, 48, 7);
    // shrine flame
    const flick = Math.sin(time * 7 + x) * 2;
    const fg = ctx.createRadialGradient(px + 32, py + 38, 2, px + 32, py + 38, 18);
    fg.addColorStop(0, 'rgba(255,214,120,0.95)');
    fg.addColorStop(0.5, 'rgba(240,140,50,0.55)');
    fg.addColorStop(1, 'rgba(240,140,50,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(px + 32, py + 38, 18, 0, 7); ctx.fill();
    ctx.fillStyle = '#f6a83c';
    ctx.beginPath();
    ctx.moveTo(px + 26, py + 44);
    ctx.quadraticCurveTo(px + 28, py + 30 + flick, px + 32, py + 24 + flick);
    ctx.quadraticCurveTo(px + 37, py + 31, px + 38, py + 44);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.moveTo(px + 29, py + 44);
    ctx.quadraticCurveTo(px + 31, py + 34, px + 32, py + 31);
    ctx.quadraticCurveTo(px + 34, py + 35, px + 35, py + 44);
    ctx.closePath(); ctx.fill();
  }

  if (code === 'L') {
    ctx.strokeStyle = 'rgba(255,120,40,0.85)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const y0 = py + 14 + i * 18;
      ctx.beginPath();
      ctx.moveTo(px + 4, y0);
      ctx.lineTo(px + 20, y0 + 6 + Math.sin(time * 2 + i) * 2);
      ctx.lineTo(px + 38, y0 - 3);
      ctx.lineTo(px + t - 5, y0 + 5);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,170,60,0.8)';
    for (let i = 0; i < 4; i++) {
      const bx = px + 8 + hash(x, y, i + 40) * 48;
      const by = py + 8 + ((hash(y, x, i + 50) * 48 + time * 6) % 48);
      ctx.beginPath(); ctx.arc(bx, by, 2, 0, 7); ctx.fill();
    }
  }

  ctx.strokeStyle = 'rgba(28,42,30,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
}

// ---------- units ----------
const SKIN = { Bram: '#e8b48c', Sella: '#f0c8a0', Ivo: '#c98a5e', Kaia: '#8a5a3c', Noor: '#a06a42' };
const HAIR = { Bram: '#4a3421', Sella: '#7a4a22', Ivo: '#2c2c34', Kaia: '#1e1a24', Noor: '#241a14' };

function drawUnitFigure(ctx, unit, cx, cy, scale, time, opts = {}) {
  const player = unit.side === 'player';
  const dir = player ? 1 : -1;
  const bob = Math.sin(time * 2.4 + unit.id * 1.7) * 1.6;
  const flyLift = unit.fly ? -10 + Math.sin(time * 3 + unit.id) * 2.5 : 0;
  const big = unit.tags.includes('boss') ? 1.28 : unit.cls === 'brute' ? 1.16 : 1;
  const s = scale * big;
  ctx.save();
  ctx.translate(cx, cy + bob + flyLift);
  ctx.scale(dir * s, s);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  if (opts.flash) ctx.filter = 'brightness(2.4) saturate(0.3)';

  const main = player ? '#1f7a72' : '#8e2f2f';
  const dark = player ? '#14524c' : '#5e1f24';
  const trim = player ? '#e8b34b' : '#3a3a42';
  const skin = SKIN[unit.name] ?? (player ? '#e8b48c' : '#c9a184');
  const hair = HAIR[unit.name] ?? '#333';

  // cape / cloak behind
  if (['tyrant', 'hexer', 'wraith', 'adept', 'mender'].includes(unit.cls)) {
    ctx.fillStyle = unit.cls === 'wraith' ? 'rgba(90,110,140,0.75)' : dark;
    ctx.beginPath();
    ctx.moveTo(-6, -26);
    ctx.quadraticCurveTo(-20, -6, -15, 20 + Math.sin(time * 3 + unit.id) * 2);
    ctx.lineTo(2, 20);
    ctx.quadraticCurveTo(-2, -4, 4, -24);
    ctx.closePath(); ctx.fill();
  }
  // wings
  if (unit.fly) {
    const flap = Math.sin(time * 6 + unit.id * 2) * 0.35;
    ctx.save();
    ctx.translate(-4, -22);
    ctx.rotate(-0.5 + flap);
    ctx.fillStyle = player ? '#f2f7f2' : '#7d8aa5';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-30, -22, -40, -8);
    ctx.quadraticCurveTo(-28, -2, -35, 5);
    ctx.quadraticCurveTo(-16, 6, 0, 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,70,80,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-2, 1); ctx.lineTo(-28, -6); ctx.stroke();
    ctx.restore();
  }
  // legs / robe
  if (['adept', 'hexer', 'mender', 'wraith'].includes(unit.cls)) {
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(-8, -8); ctx.lineTo(8, -8); ctx.lineTo(12, 21); ctx.lineTo(-12, 21);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim;
    ctx.fillRect(-12, 17, 24, 3.5);
  } else {
    ctx.fillStyle = dark;
    ctx.fillRect(-8, 2, 6.5, 17);
    ctx.fillRect(2, 2, 6.5, 17);
    ctx.fillStyle = '#3a2c1e';
    ctx.fillRect(-9.5, 17, 9, 4.5);
    ctx.fillRect(1, 17, 9, 4.5);
  }
  // torso armour
  ctx.fillStyle = main;
  rr(ctx, -10, -24, 20, 28, 6); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  rr(ctx, -10, -24, 20, 9, 6); ctx.fill();
  ctx.strokeStyle = trim; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(10, -6); ctx.stroke();
  // chest emblem: thorn leaf vs cinder diamond
  ctx.fillStyle = trim;
  ctx.beginPath();
  if (player) { ctx.moveTo(0, -20); ctx.quadraticCurveTo(5, -15, 0, -10); ctx.quadraticCurveTo(-5, -15, 0, -20); }
  else { ctx.moveTo(0, -21); ctx.lineTo(4.5, -15); ctx.lineTo(0, -9); ctx.lineTo(-4.5, -15); }
  ctx.closePath(); ctx.fill();
  // pauldrons
  ctx.fillStyle = unit.cls === 'brute' || unit.cls === 'tyrant' ? '#4a4a55' : trim;
  ctx.beginPath(); ctx.arc(-11, -21, unit.cls === 'brute' ? 8 : 6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(11, -21, unit.cls === 'brute' ? 8 : 6, 0, 7); ctx.fill();
  // head
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -33, 9.5, 0, 7); ctx.fill();
  // eyes
  ctx.fillStyle = '#26221e';
  ctx.beginPath(); ctx.arc(3.4, -33, 1.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(-2.6, -33, 1.5, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,35,0.8)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(0.5, -28.6, 2.6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // hair / headgear per class
  if (unit.cls === 'warden') {
    ctx.fillStyle = '#9aa4ac';
    ctx.beginPath(); ctx.arc(0, -35, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-10.5, -36, 21, 3.5);
    ctx.fillStyle = '#1f7a72';
    ctx.beginPath();
    ctx.moveTo(-2, -46); ctx.quadraticCurveTo(6, -52, 13, -47); ctx.quadraticCurveTo(6, -44, 0, -42);
    ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'ranger' || unit.cls === 'crossbow') {
    ctx.fillStyle = unit.cls === 'ranger' ? '#2e5d33' : '#4a3a30';
    ctx.beginPath();
    ctx.moveTo(-11, -30); ctx.quadraticCurveTo(-10, -46, 0, -46);
    ctx.quadraticCurveTo(11, -46, 10, -29); ctx.quadraticCurveTo(4, -38, -4, -37);
    ctx.quadraticCurveTo(-9, -36, -11, -30);
    ctx.closePath(); ctx.fill();
    if (unit.cls === 'ranger') {
      ctx.fillStyle = hair;
      ctx.beginPath(); ctx.ellipse(-11, -22, 3.5, 9, 0.2, 0, 7); ctx.fill();
    }
  } else if (unit.cls === 'adept' || unit.cls === 'hexer') {
    ctx.fillStyle = unit.cls === 'adept' ? '#7a3a5e' : '#33243e';
    ctx.beginPath();
    ctx.moveTo(-12, -32); ctx.lineTo(2, -56); ctx.quadraticCurveTo(8, -44, 11, -32);
    ctx.quadraticCurveTo(0, -39, -12, -32);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(2, -56, 2.6, 0, 7); ctx.fill();
  } else if (unit.cls === 'lancer') {
    ctx.fillStyle = hair;
    ctx.beginPath(); ctx.arc(0, -36, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-12, -26, 4, 12, 0.35, 0, 7); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, -36, 10, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#e8b34b';
    ctx.beginPath(); ctx.moveTo(0, -49); ctx.lineTo(3, -43); ctx.lineTo(-3, -43); ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'mender') {
    ctx.fillStyle = hair;
    ctx.beginPath(); ctx.arc(0, -36, 10, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-10, -24, 3.6, 10, 0.15, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10, -24, 3.6, 10, -0.15, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,130,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -48, 8, 2.8, 0, 0, 7); ctx.stroke();
  } else if (unit.cls === 'wraith') {
    ctx.fillStyle = 'rgba(70,85,110,0.92)';
    ctx.beginPath();
    ctx.moveTo(-11, -28); ctx.quadraticCurveTo(-12, -47, 0, -47);
    ctx.quadraticCurveTo(12, -47, 11, -28); ctx.quadraticCurveTo(5, -37, -5, -37);
    ctx.quadraticCurveTo(-10, -36, -11, -28);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aef2ff';
    ctx.beginPath(); ctx.arc(3.4, -33, 1.9, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(-2.6, -33, 1.9, 0, 7); ctx.fill();
  } else if (unit.cls === 'tyrant') {
    ctx.fillStyle = '#2c2c34';
    ctx.beginPath(); ctx.arc(0, -36, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#e8b34b';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 5 - 2.2, -44);
      ctx.lineTo(i * 5, -54 - (2 - Math.abs(i)) * 2.5);
      ctx.lineTo(i * 5 + 2.2, -44);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath(); ctx.arc(0, -42, 2.6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(60,50,50,0.9)';
    ctx.beginPath(); ctx.ellipse(0, -26, 6, 4, 0, 0, Math.PI); ctx.fill();
  } else if (unit.cls === 'brute') {
    ctx.fillStyle = '#3a3a42';
    ctx.beginPath(); ctx.arc(0, -35, 10.5, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#c9c2b2'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(-13, -40, 6, Math.PI * 0.4, Math.PI * 1.25); ctx.stroke();
    ctx.beginPath(); ctx.arc(13, -40, 6, Math.PI * 1.75, Math.PI * 0.6, true); ctx.stroke();
  } else {
    ctx.fillStyle = hair;
    ctx.beginPath(); ctx.arc(0, -36, 10, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#6e3b2a';
    ctx.fillRect(-10, -37, 20, 3);
  }

  // weapons (front hand at +x)
  ctx.lineCap = 'round';
  const steel = '#cfd6dc';
  if (unit.weapon === 'spear' || unit.weapon === 'lance') {
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(14, 16); ctx.lineTo(20, -38); ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath(); ctx.moveTo(20, -52); ctx.lineTo(24.5, -37); ctx.lineTo(16.5, -36); ctx.closePath(); ctx.fill();
    ctx.fillStyle = player ? '#1f7a72' : '#8e2f2f';
    ctx.beginPath();
    ctx.moveTo(19, -36); ctx.lineTo(31, -31); ctx.lineTo(19, -26);
    ctx.closePath(); ctx.fill();
    if (unit.weapon === 'spear') {
      // shield on the other arm
      ctx.fillStyle = '#14524c';
      ctx.beginPath();
      ctx.moveTo(-19, -22); ctx.lineTo(-7, -22); ctx.lineTo(-7, -4);
      ctx.quadraticCurveTo(-13, 3, -19, -4);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.moveTo(-13, -18); ctx.quadraticCurveTo(-9, -13, -13, -8); ctx.quadraticCurveTo(-17, -13, -13, -18); ctx.fill();
    }
  } else if (unit.weapon === 'bow') {
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(16, -14, 19, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.2;
    const topX = 16 + Math.cos(-1.25) * 19, topY = -14 + Math.sin(-1.25) * 19;
    const botX = 16 + Math.cos(1.25) * 19, botY = -14 + Math.sin(1.25) * 19;
    ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(13, -14); ctx.lineTo(botX, botY); ctx.stroke();
    ctx.strokeStyle = '#a87f4a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(13, -14); ctx.lineTo(34, -14); ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath(); ctx.moveTo(39, -14); ctx.lineTo(33, -17.5); ctx.lineTo(33, -10.5); ctx.closePath(); ctx.fill();
  } else if (unit.weapon === 'magic' || unit.weapon === 'staff') {
    ctx.strokeStyle = '#6e4f2c'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(15, 18); ctx.lineTo(19, -34); ctx.stroke();
    const orbColor = unit.weapon === 'staff' ? '#ffe9a8' : unit.side === 'player' ? '#ff9a4c' : '#c77dff';
    const glow = ctx.createRadialGradient(19, -40, 1, 19, -40, 13);
    glow.addColorStop(0, orbColor);
    glow.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(19, -40, 13, 0, 7); ctx.fill();
    ctx.fillStyle = orbColor;
    ctx.beginPath(); ctx.arc(19, -40, 5.2, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(17.4, -42, 1.8, 0, 7); ctx.fill();
  } else if (unit.weapon === 'axe') {
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(13, 14); ctx.lineTo(22, -30); ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath();
    ctx.moveTo(22, -38);
    ctx.quadraticCurveTo(38, -34, 36, -18);
    ctx.quadraticCurveTo(28, -24, 21, -22);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8d979f'; ctx.lineWidth = 1.4; ctx.stroke();
  } else if (unit.weapon === 'dagger') {
    ctx.strokeStyle = '#4a4a55'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(12, -4); ctx.lineTo(20, -10); ctx.stroke();
    ctx.fillStyle = '#aef2ff';
    ctx.beginPath(); ctx.moveTo(20, -16); ctx.lineTo(34, -6); ctx.lineTo(21, -4); ctx.closePath(); ctx.fill();
  }
  // front arm
  ctx.strokeStyle = skin; ctx.lineWidth = 5.5;
  ctx.beginPath(); ctx.moveTo(9, -18); ctx.lineTo(15, -8); ctx.stroke();
  ctx.restore();
}

function drawUnit(ctx, unit, view) {
  const anim = view.anims.get(unit.id);
  let { px, py } = tileCenter(unit.x, unit.y);
  let alpha = 1;
  let flash = false;
  if (anim) {
    if (anim.px !== undefined) { px = anim.px; py = anim.py; }
    if (anim.alpha !== undefined) alpha = anim.alpha;
    flash = !!anim.flash;
  }
  const t = BOARD.tile;
  // shadow
  ctx.fillStyle = 'rgba(20,35,22,0.4)';
  ctx.beginPath();
  ctx.ellipse(px, py + t / 2 - 9, unit.fly ? 13 : 17, 5.5, 0, 0, 7);
  ctx.fill();
  // side ring
  const selected = view.selectedId === unit.id || view.actingId === unit.id;
  const targetable = view.targetIds.has(unit.id);
  ctx.save();
  ctx.strokeStyle = unit.side === 'player' ? 'rgba(64,224,208,0.95)' : 'rgba(255,92,72,0.95)';
  ctx.lineWidth = selected ? 3.5 : 2.2;
  if (selected) ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.ellipse(px, py + t / 2 - 9, 21, 8, 0, 0, 7);
  ctx.stroke();
  ctx.restore();
  if (targetable) {
    const pulse = 1 + Math.sin(view.time * 6) * 0.08;
    ctx.save();
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py - 6, 30 * pulse, 0, 7);
    ctx.stroke();
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath();
    ctx.moveTo(px - 7, py - 52); ctx.lineTo(px + 7, py - 52); ctx.lineTo(px, py - 42);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const greyed = unit.side === 'player' && unit.acted && view.battle.phase === 'player' && !anim;
  drawUnitFigure(ctx, unit, px, py + 6, 0.92, view.time, { alpha: greyed ? 0.55 : alpha, flash });
  if (greyed) {
    text(ctx, '✓', px + 20, py - 34, { size: 17, color: '#bfe8d8', bold: true, align: 'center' });
  }
  // HP bar + energy pips
  const barW = 46;
  const bx = px - barW / 2;
  const by = py + t / 2 - 3;
  ctx.fillStyle = 'rgba(16,24,20,0.85)';
  rr(ctx, bx - 1.5, by - 1.5, barW + 3, 9, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57c84d' : frac > 0.28 ? '#e8b34b' : '#e5534b';
  if (frac > 0) { rr(ctx, bx, by, barW * frac, 6, 2.5); ctx.fill(); }
  text(ctx, `${unit.hp}`, px, by + 3.2, { size: 9.5, color: '#ffffff', bold: true, align: 'center' });
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < unit.energy ? '#ffd34d' : 'rgba(20,30,26,0.75)';
    ctx.beginPath(); ctx.arc(px - 12 + i * 12, by + 13, 3.4, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(px - 12 + i * 12, by + 13, 3.4, 0, 7); ctx.stroke();
  }
  if (unit.guard) {
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.moveTo(px - 26, py - 38); ctx.lineTo(px - 17, py - 38); ctx.lineTo(px - 17, py - 29);
    ctx.quadraticCurveTo(px - 21.5, py - 24, px - 26, py - 29);
    ctx.closePath(); ctx.fill();
  }
  if (unit.burn > 0) {
    const fl = Math.sin(view.time * 9 + unit.id) * 2;
    ctx.fillStyle = '#f6782c';
    ctx.beginPath();
    ctx.moveTo(px + 19, py - 26);
    ctx.quadraticCurveTo(px + 21, py - 38 + fl, px + 24, py - 42 + fl);
    ctx.quadraticCurveTo(px + 28, py - 34, px + 27, py - 26);
    ctx.closePath(); ctx.fill();
  }
}

// ---------- buttons (shared layout: render draws, main hit-tests) ----------
export function getButtons(view) {
  const buttons = [];
  const px = PANEL.x;
  if (view.screen === 'title') {
    buttons.push({ id: 'start', label: '⚔  Raise the Thorn Banner', x: 440, y: 512, w: 400, h: 56, enabled: true, big: true });
    buttons.push({ id: 'help', label: 'How to play', x: 540, y: 582, w: 200, h: 40, enabled: true });
    return buttons;
  }
  if (view.screen === 'chapter' || view.screen === 'win' || view.screen === 'lose') {
    buttons.push({ id: 'continue', label: view.screen === 'lose' ? '↻  Try the chapter again' : view.screen === 'win' ? '⚔  Play again' : '⚔  Onward', x: 470, y: 528, w: 340, h: 54, enabled: true, big: true });
    return buttons;
  }
  const sel = view.battle.units.find((u) => u.id === view.selectedId);
  const skill = sel ? SKILLS[sel.skill] : null;
  const skillReady = !!sel && !sel.acted && sel.energy >= (skill?.cost ?? 99) && view.battle.phase === 'player' && !view.busy;
  buttons.push({ id: 'skill', label: sel ? `✦ ${skill.name} (${skill.cost}⚡)` : '✦ Skill', x: px + 14, y: 368, w: 236, h: 44, enabled: skillReady, active: view.skillMode });
  buttons.push({ id: 'wait', label: '⏳ Wait  [W]', x: px + 262, y: 368, w: 110, h: 44, enabled: !!sel && !sel.acted && view.battle.phase === 'player' && !view.busy });
  buttons.push({ id: 'undo', label: '↩ Undo  [U]', x: px + 384, y: 368, w: 114, h: 44, enabled: !!view.canUndo && !view.busy });
  if (view.canSeize) {
    buttons.push({ id: 'seize', label: '🔥 SEIZE THE SHRINE', x: px + 14, y: 420, w: 484, h: 44, enabled: !view.busy, big: true });
  } else {
    buttons.push({ id: 'threat', label: view.threatOn ? '👁 Threat range: ON [T]' : '👁 Threat range [T]', x: px + 14, y: 420, w: 236, h: 44, enabled: true, active: view.threatOn });
    buttons.push({ id: 'confirm', label: view.forecast ? '⚔ Strike!  [Enter]' : '⚔ Strike!', x: px + 262, y: 420, w: 236, h: 44, enabled: !!view.forecast && view.forecastArmed && !view.busy, big: !!view.forecast && view.forecastArmed });
  }
  const allActed = view.battle.units.filter((u) => u.alive && u.side === 'player').every((u) => u.acted);
  buttons.push({ id: 'endturn', label: view.battle.phase === 'player' ? (allActed ? '⏭  All heroes acted — End Turn  [E]' : 'End Turn  ⏭  [E]') : 'Enemy phase…', x: px + 14, y: 472, w: 484, h: 48, enabled: view.battle.phase === 'player' && !view.busy, big: true });
  buttons.push({ id: 'help', label: '?', x: 1196, y: 18, w: 34, h: 34, enabled: true });
  buttons.push({ id: 'mute', label: view.muted ? '🔇' : '🔊', x: 1154, y: 18, w: 34, h: 34, enabled: true });
  return buttons;
}

function drawButton(ctx, b, hoverId) {
  const hover = hoverId === b.id && b.enabled;
  ctx.save();
  if (!b.enabled) ctx.globalAlpha = 0.42;
  const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  if (b.big && b.enabled) { grad.addColorStop(0, '#c94f38'); grad.addColorStop(1, '#9c3524'); }
  else if (b.active) { grad.addColorStop(0, '#2e7d6b'); grad.addColorStop(1, '#1f5c4f'); }
  else { grad.addColorStop(0, hover ? '#35544a' : '#2a423a'); grad.addColorStop(1, '#1e332c'); }
  rr(ctx, b.x, b.y, b.w, b.h, 9);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = hover ? '#ffd34d' : PANEL_EDGE;
  ctx.lineWidth = hover ? 2.2 : 1.4;
  ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: b.h > 50 ? 21 : 16, color: '#fff6e0', bold: true, align: 'center' });
  ctx.restore();
}

// ---------- main draw ----------
export function draw(ctx, view) {
  const { battle, time } = view;
  // backdrop: dusk vale gradient + distant hills
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#16241f');
  bg.addColorStop(0.55, '#1b2f26');
  bg.addColorStop(1, '#101c17');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = 'rgba(46,84,66,0.5)';
  ctx.beginPath();
  ctx.moveTo(0, 96);
  for (let x = 0; x <= VIEW.width; x += 80) ctx.lineTo(x, 62 + Math.sin(x / 170) * 22);
  ctx.lineTo(VIEW.width, 96);
  ctx.closePath(); ctx.fill();

  drawTopBar(ctx, view);
  drawBoard(ctx, view);
  drawTurnOrder(ctx, view);
  drawPanel(ctx, view);
  // bottom help line
  text(ctx, 'Click a teal-ringed hero → blue tiles move, red tiles strike · Arrow keys cursor · Enter confirm · F skill · W wait · U undo · T threat · E end turn · Esc cancel',
    24, 688, { size: 13.5, color: MUTED });
  text(ctx, view.message ?? '', 24, 710, { size: 13.5, color: '#ffd9a0', bold: true });

  for (const b of getButtons(view)) {
    if (view.screen === 'play') drawButton(ctx, b, view.hoverButton);
  }

  if (view.banner && view.banner.alpha > 0) drawBanner(ctx, view);
  if (view.screen === 'title') drawTitle(ctx, view);
  if (view.screen === 'chapter' || view.screen === 'win' || view.screen === 'lose') drawEndOverlay(ctx, view);
  if (view.helpOn) drawHelp(ctx, view);
}

function drawTopBar(ctx, view) {
  const { battle } = view;
  panel(ctx, 24, 10, 1232, 74);
  // thorn banner mark
  ctx.save();
  ctx.translate(58, 47);
  ctx.fillStyle = '#1f7a72';
  ctx.beginPath();
  ctx.moveTo(-14, -26); ctx.lineTo(14, -26); ctx.lineTo(14, 12); ctx.lineTo(0, 26); ctx.lineTo(-14, 12);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(0, -16); ctx.quadraticCurveTo(8, -6, 0, 6); ctx.quadraticCurveTo(-8, -6, 0, -16);
  ctx.fill();
  ctx.restore();
  text(ctx, 'THORNBANNER VALE', 88, 34, { size: 25, color: INK, bold: true, font: 'Georgia, serif' });
  text(ctx, battle.level.name, 88, 62, { size: 14.5, color: MUTED });
  text(ctx, `🎯 ${battle.level.objective}`, 640, 34, { size: 16.5, color: '#ffd9a0', bold: true, align: 'center' });
  const enemiesLeft = battle.units.filter((u) => u.alive && u.side === 'enemy').length;
  const heroesLeft = battle.units.filter((u) => u.alive && u.side === 'player').length;
  text(ctx, `Heroes ${heroesLeft}  ·  Cinder Court ${enemiesLeft}${battle.level.roundLimit ? `  ·  Rounds left ${Math.max(0, battle.level.roundLimit - battle.round + 1)}` : ''}`,
    640, 62, { size: 14.5, color: MUTED, align: 'center' });
  const phaseLabel = battle.phase === 'player' ? 'YOUR MOVE' : 'ENEMY PHASE';
  rr(ctx, 946, 20, 196, 54, 9);
  ctx.fillStyle = battle.phase === 'player' ? '#1f5c4f' : '#6e2424';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, `ROUND ${battle.round}`, 1044, 37, { size: 14, color: MUTED, bold: true, align: 'center' });
  text(ctx, phaseLabel, 1044, 59, { size: 19, color: '#fff6e0', bold: true, align: 'center' });
}

function drawBoard(ctx, view) {
  const { battle, time } = view;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#0e1a15';
  ctx.fillRect(BOARD.x - 5, BOARD.y - 5, BOARD.w + 10, BOARD.h + 10);
  ctx.restore();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.strokeRect(BOARD.x - 5, BOARD.y - 5, BOARD.w + 10, BOARD.h + 10);

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTerrainTile(ctx, battle, x, y, time);

  const tileRect = (x, y) => [BOARD.x + x * BOARD.tile, BOARD.y + y * BOARD.tile, BOARD.tile, BOARD.tile];
  if (view.threatOn && view.threatSet) {
    for (const k of view.threatSet) {
      const [x, y] = k.split(',').map(Number);
      const [px, py, t] = tileRect(x, y);
      ctx.fillStyle = 'rgba(229,83,75,0.16)';
      ctx.fillRect(px, py, t, t);
      ctx.fillStyle = 'rgba(229,83,75,0.5)';
      ctx.beginPath(); ctx.arc(px + t - 9, py + 9, 2.6, 0, 7); ctx.fill();
    }
  }
  if (view.moveTiles) {
    for (const node of view.moveTiles.values()) {
      const [px, py, t] = tileRect(node.x, node.y);
      ctx.fillStyle = 'rgba(64,160,255,0.30)';
      ctx.fillRect(px + 1, py + 1, t - 2, t - 2);
      ctx.strokeStyle = 'rgba(140,205,255,0.9)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2, py + 2, t - 4, t - 4);
    }
  }
  if (view.attackTiles) {
    for (const k of view.attackTiles) {
      const [x, y] = k.split(',').map(Number);
      const [px, py, t] = tileRect(x, y);
      ctx.fillStyle = 'rgba(255,84,60,0.30)';
      ctx.fillRect(px + 1, py + 1, t - 2, t - 2);
      ctx.strokeStyle = 'rgba(255,150,110,0.95)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2, py + 2, t - 4, t - 4);
    }
  }
  if (view.pathPreview && view.pathPreview.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([2, 8]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    view.pathPreview.forEach(([x, y], i) => {
      const { px, py } = tileCenter(x, y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  }
  if (view.hover && view.screen === 'play') {
    const [px, py, t] = tileRect(view.hover.x, view.hover.y);
    ctx.strokeStyle = 'rgba(255,246,224,0.95)';
    ctx.lineWidth = 2.4;
    const c = 13;
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + t, py, -1, 1], [px, py + t, 1, -1], [px + t, py + t, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * c, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * c);
      ctx.stroke();
    }
  }

  const units = battle.units.filter((u) => u.alive || view.anims.has(u.id))
    .sort((a, b) => (view.anims.get(a.id)?.py ?? a.y) - (view.anims.get(b.id)?.py ?? b.y));
  for (const unit of units) drawUnit(ctx, unit, view);

  // projectiles
  for (const p of view.projectiles) {
    ctx.save();
    ctx.translate(p.px, p.py);
    ctx.rotate(p.angle);
    if (p.kind === 'arrow') {
      ctx.strokeStyle = '#e8d9b0'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#cfd6dc';
      ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(9, -3.6); ctx.lineTo(9, 3.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c94f38';
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-19, -4.5); ctx.lineTo(-17, 0); ctx.lineTo(-19, 4.5); ctx.closePath(); ctx.fill();
    } else {
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 15);
      g.addColorStop(0, '#fff3c4');
      g.addColorStop(0.45, p.kind === 'heal' ? 'rgba(140,255,190,0.85)' : 'rgba(255,140,50,0.9)');
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  // particles
  for (const p of view.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.px, p.py, p.size, 0, 7); ctx.fill();
    ctx.restore();
  }
  // floating combat text
  for (const f of view.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.life / 0.35);
    ctx.font = `800 ${f.size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(18,24,20,0.9)';
    ctx.strokeText(f.str, f.px, f.py);
    ctx.fillStyle = f.color;
    ctx.fillText(f.str, f.px, f.py);
    ctx.restore();
  }
}

function drawTurnOrder(ctx, view) {
  const { battle } = view;
  const x = BOARD.x, y = BOARD.y + BOARD.h + 12, w = BOARD.w, h = 50;
  panel(ctx, x, y, w, h, 'rgba(24,38,32,0.96)');
  text(ctx, 'TURN ORDER', x + 14, y + h / 2, { size: 12.5, color: MUTED, bold: true });
  text(ctx, '▶', x + 102, y + h / 2, { size: 13, color: GOLD, bold: true });
  const order = turnOrder(battle);
  const slotW = Math.min(52, (w - 128) / Math.max(1, order.length));
  order.forEach((unit, i) => {
    const cx = x + 128 + slotW * i + slotW / 2;
    const cy = y + h / 2;
    const active = (battle.phase === 'player' && unit.side === 'player' && !unit.acted && view.selectedId === unit.id)
      || (battle.phase === 'enemy' && view.actingId === unit.id);
    ctx.save();
    if (unit.side === 'player' && unit.acted && battle.phase === 'player') ctx.globalAlpha = 0.45;
    rr(ctx, cx - slotW / 2 + 2, cy - 20, slotW - 4, 40, 7);
    ctx.fillStyle = unit.side === 'player' ? 'rgba(31,122,114,0.4)' : 'rgba(142,47,47,0.4)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd34d' : unit.side === 'player' ? 'rgba(64,224,208,0.7)' : 'rgba(255,92,72,0.7)';
    ctx.lineWidth = active ? 2.6 : 1.3;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    rr(ctx, cx - slotW / 2 + 2, cy - 20, slotW - 4, 40, 7);
    ctx.clip();
    if (unit.side === 'player' && unit.acted && battle.phase === 'player') ctx.globalAlpha = 0.5;
    drawUnitFigure(ctx, unit, cx, cy + 18, 0.5, view.time, {});
    ctx.restore();
    // mini hp
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(10,16,13,0.85)';
    ctx.fillRect(cx - slotW / 2 + 5, cy + 15, slotW - 10, 4);
    ctx.fillStyle = frac > 0.5 ? '#57c84d' : frac > 0.28 ? '#e8b34b' : '#e5534b';
    ctx.fillRect(cx - slotW / 2 + 5, cy + 15, (slotW - 10) * frac, 4);
  });
}

function statChip(ctx, x, y, label, value) {
  rr(ctx, x, y, 72, 34, 6);
  ctx.fillStyle = 'rgba(255,246,224,0.07)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, label, x + 36, y + 10, { size: 10.5, color: MUTED, bold: true, align: 'center' });
  text(ctx, String(value), x + 36, y + 25, { size: 15.5, color: INK, bold: true, align: 'center' });
}

function drawPanel(ctx, view) {
  const { battle } = view;
  const px = PANEL.x, pw = PANEL.w;
  panel(ctx, px, PANEL.y, pw, PANEL.h);
  const sel = battle.units.find((u) => u.id === view.selectedId)
    ?? battle.units.find((u) => u.id === view.inspectId)
    ?? battle.units.find((u) => u.alive && u.side === 'player' && !u.acted)
    ?? battle.units.find((u) => u.alive && u.side === 'player');

  if (sel) {
    // portrait disc
    ctx.save();
    ctx.beginPath(); ctx.arc(px + 58, PANEL.y + 58, 44, 0, 7);
    const pg = ctx.createRadialGradient(px + 58, PANEL.y + 44, 6, px + 58, PANEL.y + 58, 46);
    pg.addColorStop(0, sel.side === 'player' ? '#2e6b5e' : '#6e3535');
    pg.addColorStop(1, '#16241f');
    ctx.fillStyle = pg; ctx.fill();
    ctx.clip();
    drawUnitFigure(ctx, sel, px + 58, PANEL.y + 84, 1.05, view.time, {});
    ctx.restore();
    ctx.strokeStyle = sel.side === 'player' ? '#40e0d0' : '#ff5c48';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(px + 58, PANEL.y + 58, 44, 0, 7); ctx.stroke();

    text(ctx, `${sel.name}`, px + 118, PANEL.y + 28, { size: 24, color: INK, bold: true, font: 'Georgia, serif' });
    const standing = terrainAt(battle, sel.x, sel.y);
    text(ctx, `${sel.title} · Lv ${sel.lvl}${sel.side === 'enemy' ? ' · Cinder Court' : ''} · on ${standing.name}`, px + 118, PANEL.y + 52, { size: 14.5, color: MUTED });
    // hp / xp / energy
    const barX = px + 118, barW = pw - 140;
    ctx.fillStyle = 'rgba(10,16,13,0.85)';
    rr(ctx, barX, PANEL.y + 64, barW, 16, 4); ctx.fill();
    const frac = Math.max(0, sel.hp / sel.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#57c84d' : frac > 0.28 ? '#e8b34b' : '#e5534b';
    if (frac > 0) { rr(ctx, barX, PANEL.y + 64, barW * frac, 16, 4); ctx.fill(); }
    text(ctx, `HP ${sel.hp} / ${sel.maxHp}`, barX + barW / 2, PANEL.y + 72.5, { size: 13, color: '#fff', bold: true, align: 'center' });
    let status = '';
    if (sel.guard) status += '🛡 Guard  ';
    if (sel.burn > 0) status += `🔥 Burning (${sel.burn})  `;
    if (sel.acted && sel.side === 'player') status += '✓ acted';
    text(ctx, `⚡ ${'●'.repeat(sel.energy)}${'○'.repeat(3 - sel.energy)}   XP ${sel.xp}/100   ${status}`, barX, PANEL.y + 96, { size: 13.5, color: '#ffd9a0' });
    const chips = [['ATK', sel.atk], ['DEF', sel.def], ['SPD', sel.spd], ['MOVE', sel.move], ['RANGE', sel.range[0] === sel.range[1] ? sel.range[0] : `${sel.range[0]}–${sel.range[1]}`], ['WEAPON', sel.weapon]];
    chips.forEach(([label, value], i) => statChip(ctx, px + 14 + i * 81, PANEL.y + 112, label, value));
    const skill = SKILLS[sel.skill];
    text(ctx, `✦ ${skill.name} (${skill.cost}⚡) — ${skill.desc}`, px + 14, PANEL.y + 160, { size: 12.5, color: '#cfe8d8' });
  }

  // forecast / intel box
  const fy = PANEL.y + 172;
  rr(ctx, px + 14, fy, pw - 28, 92, 9);
  ctx.fillStyle = view.forecast ? 'rgba(110,36,36,0.35)' : 'rgba(255,246,224,0.05)';
  ctx.fill();
  ctx.strokeStyle = view.forecast ? 'rgba(255,140,110,0.7)' : 'rgba(232,179,75,0.25)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (view.forecast) {
    const { attacker, defender, fc, skill } = view.forecast;
    text(ctx, skill ? `✦ ${SKILLS[attacker.skill].name}` : '⚔ Combat forecast', px + 28, fy + 20, { size: 16, color: '#ffd9a0', bold: true });
    text(ctx, `${attacker.name} → ${defender.name}`, px + 28, fy + 42, { size: 18, color: INK, bold: true });
    const healMode = attacker.cls === 'mender' && defender.side === attacker.side;
    if (healMode) {
      text(ctx, `Restores ${skill ? 16 : 10} HP${skill ? ' and cleanses Burning' : ''}`, px + 28, fy + 66, { size: 15, color: '#9fe8b8' });
      text(ctx, `${defender.name}: ${defender.hp} → ${Math.min(defender.maxHp, defender.hp + (skill ? 16 : 10))} HP`, px + 28, fy + 84, { size: 13.5, color: MUTED });
    } else {
      const kill = fc.lethal ? '  ☠ LETHAL' : '';
      text(ctx, `Damage ${fc.dmg}${kill}`, px + 28, fy + 64, { size: 17, color: fc.lethal ? '#ff9a7a' : INK, bold: true });
      text(ctx, `Hit ${fc.hit}%${fc.crit ? ` · Crit ${fc.crit}%` : ''}${fc.counterLabel ? ` · ${fc.counterLabel}` : ''}`, px + 252, fy + 64, { size: 14, color: MUTED });
      text(ctx, `${defender.name}: ${defender.hp} → ${Math.max(0, defender.hp - fc.dmg)} HP`, px + 28, fy + 84, { size: 13.5, color: MUTED });
      text(ctx, fc.counter ? `Counter: ${fc.counter.dmg} dmg · ${fc.counter.hit}% hit` : 'No counterattack', px + 252, fy + 84, { size: 13.5, color: fc.counter ? '#ffb59a' : '#9fe8b8' });
    }
    text(ctx, 'click again to confirm', px + pw - 28, fy + 20, { size: 12, color: MUTED, align: 'right' });
  } else if (view.hoverInfo) {
    text(ctx, view.hoverInfo.title, px + 28, fy + 20, { size: 16, color: '#ffd9a0', bold: true });
    wrapText(ctx, view.hoverInfo.body, px + 28, fy + 46, pw - 56, 20, { size: 14, color: INK });
  } else {
    text(ctx, '📜 Field notes', px + 28, fy + 20, { size: 16, color: '#ffd9a0', bold: true });
    const notes = [
      '🗡 Spears & bows: +5 vs flyers · 🔮 Magic: +5 vs heavy armour',
      '🌲 Thornwood +2 DEF, 15% evade · ⛰ High ground: +1 range, +10 hit',
      '🏠 Villages heal · ⚡ Skills cost 2 · 👁 T = threat range',
    ];
    notes.forEach((note, i) => text(ctx, note, px + 28, fy + 46 + i * 21, { size: 14, color: INK }));
  }

  // battle log
  const ly = PANEL.y + 434;
  text(ctx, 'Battle log', px + 14, ly, { size: 13, color: MUTED, bold: true });
  view.log.slice(-4).forEach((line, i) => {
    text(ctx, line, px + 14, ly + 19 + i * 17, { size: 13, color: i === view.log.slice(-4).length - 1 ? INK : MUTED });
  });
}

function drawBanner(ctx, view) {
  const { banner } = view;
  ctx.save();
  ctx.globalAlpha = Math.min(1, banner.alpha);
  const y = 300;
  const grad = ctx.createLinearGradient(0, y - 52, 0, y + 52);
  grad.addColorStop(0, 'rgba(18,30,25,0)');
  grad.addColorStop(0.25, 'rgba(18,30,25,0.92)');
  grad.addColorStop(0.75, 'rgba(18,30,25,0.92)');
  grad.addColorStop(1, 'rgba(18,30,25,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y - 52, VIEW.width, 104);
  ctx.fillStyle = GOLD;
  ctx.fillRect(240, y - 40, 800, 2);
  ctx.fillRect(240, y + 38, 800, 2);
  text(ctx, banner.title, 640, y - 12, { size: 38, color: '#fff6e0', bold: true, align: 'center', font: 'Georgia, serif' });
  if (banner.sub) text(ctx, banner.sub, 640, y + 22, { size: 17, color: '#ffd9a0', align: 'center' });
  ctx.restore();
}

function drawTitle(ctx, view) {
  ctx.fillStyle = 'rgba(10,18,15,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // banner cloth
  ctx.save();
  ctx.translate(640, 0);
  const cloth = ctx.createLinearGradient(0, 0, 0, 430);
  cloth.addColorStop(0, '#17554e');
  cloth.addColorStop(1, '#0f3a35');
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-330, 0); ctx.lineTo(330, 0); ctx.lineTo(330, 330); ctx.lineTo(0, 425); ctx.lineTo(-330, 330);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(232,179,75,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-312, 6); ctx.lineTo(312, 6); ctx.lineTo(312, 322); ctx.lineTo(0, 406); ctx.lineTo(-312, 322);
  ctx.closePath(); ctx.stroke();
  // thorn leaf emblem
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(0, 58);
  ctx.quadraticCurveTo(34, 92, 0, 140);
  ctx.quadraticCurveTo(-34, 92, 0, 58);
  ctx.fill();
  ctx.strokeStyle = '#0f3a35'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 66); ctx.lineTo(0, 132); ctx.stroke();
  ctx.restore();
  text(ctx, 'THORNBANNER', 640, 196, { size: 64, color: '#fff6e0', bold: true, align: 'center', font: 'Georgia, serif' });
  text(ctx, 'V A L E', 640, 252, { size: 40, color: GOLD, bold: true, align: 'center', font: 'Georgia, serif' });
  text(ctx, 'A turn-based tactics campaign in three chapters', 640, 306, { size: 19, color: '#e8dcc0', align: 'center' });
  text(ctx, 'Five heroes. One ford, one shrine, one Cinder Tyrant. Every tile matters.', 640, 336, { size: 16, color: MUTED, align: 'center' });
  // hero lineup
  const heroes = view.battle.units.filter((u) => u.side === 'player');
  heroes.forEach((hero, i) => {
    const cx = 640 + (i - 2) * 118;
    ctx.fillStyle = 'rgba(16,28,23,0.85)';
    ctx.beginPath(); ctx.ellipse(cx, 478, 34, 9, 0, 0, 7); ctx.fill();
    drawUnitFigure(ctx, hero, cx, 448, 1.05, view.time, {});
    text(ctx, hero.name, cx, 492, { size: 14.5, color: INK, bold: true, align: 'center' });
  });
  for (const b of getButtons(view)) drawButton(ctx, b, view.hoverButton);
  text(ctx, 'Mouse or keyboard · sound on first click · ?seed= replays the same dice', 640, 660, { size: 13.5, color: MUTED, align: 'center' });
}

function drawEndOverlay(ctx, view) {
  ctx.fillStyle = 'rgba(10,18,15,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 340, 150, 600, 440);
  const win = view.screen !== 'lose';
  text(ctx, view.screen === 'win' ? '🏆 THE VALE IS FREE' : view.screen === 'lose' ? '🌑 THE BANNER FALLS' : '⚔ CHAPTER WON',
    640, 212, { size: 40, color: win ? '#ffd34d' : '#ff9a7a', bold: true, align: 'center', font: 'Georgia, serif' });
  wrapText(ctx, view.endText ?? '', 400, 262, 480, 24, { size: 16.5, color: INK });
  const heroes = view.battle.units.filter((u) => u.side === 'player');
  heroes.forEach((hero, i) => {
    const cx = 640 + (i - 2) * 104;
    ctx.save();
    if (!hero.alive) ctx.globalAlpha = 0.35;
    drawUnitFigure(ctx, hero, cx, 408, 0.95, view.time, {});
    ctx.restore();
    text(ctx, hero.alive ? `${hero.name} · Lv ${hero.lvl}` : `${hero.name} ✝`, cx, 452, { size: 14, color: hero.alive ? INK : MUTED, bold: true, align: 'center' });
    text(ctx, hero.alive ? `HP ${hero.hp}/${hero.maxHp}` : 'fallen', cx, 472, { size: 12.5, color: MUTED, align: 'center' });
  });
  if (view.screen === 'chapter') {
    text(ctx, 'The wounded mend on the march (+10 HP). Levels and XP carry on.', 640, 500, { size: 14, color: MUTED, align: 'center' });
  }
  for (const b of getButtons(view)) drawButton(ctx, b, view.hoverButton);
}

function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(8,14,12,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 290, 70, 700, 580);
  text(ctx, 'How to play', 640, 112, { size: 32, color: '#fff6e0', bold: true, align: 'center', font: 'Georgia, serif' });
  const lines = [
    ['Your phase', 'Each hero may move once (blue tiles) and act once: strike, use a skill, heal, seize, or wait.'],
    ['Forecast', 'Click a red-ringed enemy to see damage, hit, crit and the counterattack — click again to strike.'],
    ['Counters', 'Spears & bows +5 vs flyers. Magic +5 vs heavy armour. Axes split Bram\'s shieldwall.'],
    ['Terrain', 'Thornwood +2 DEF / 15% evade (costs 2). High ground +1 range & +10 hit for ranged heroes.'],
    ['Rivers & crags', 'Ground units cannot enter; Kaia and wraiths fly over but cannot land there.'],
    ['Energy ⚡', 'Attacking or being hit builds energy (max 3). Skills cost 2.'],
    ['Threat 👁', 'Press T: every tile the Cinder Court could strike next phase glows red.'],
    ['Undo', 'Moved somewhere silly? U returns the hero — until they act.'],
    ['Keyboard', 'Arrow keys move the cursor, Enter/Space select & confirm, Tab next hero, F skill, W wait, E end turn, M mute, H help.'],
    ['Campaign', 'Three chapters: rout the ford, seize the shrine in 12 rounds, defeat Malachar. XP and levels carry over.'],
  ];
  let y = 152;
  for (const [head, body] of lines) {
    text(ctx, head, 330, y, { size: 15.5, color: '#ffd9a0', bold: true });
    y = wrapText(ctx, body, 470, y, 480, 20, { size: 14.5, color: INK }) + 8;
  }
  text(ctx, 'Click anywhere or press H / Esc to close', 640, 622, { size: 14, color: MUTED, align: 'center' });
}
