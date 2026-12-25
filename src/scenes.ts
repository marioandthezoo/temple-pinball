// The painted scenes. Each adventure has its own illustration, drawn once into
// a cached canvas and used twice: under the playfield lights and, wider, behind
// the cabinet. Coordinates: x = 0 is the centre line, y runs 0 to SCENE_H.
import {
  type Ctx,
  type Pt,
  type Rand,
  canopy,
  cobra,
  crystal,
  facets,
  fern,
  finish,
  glow,
  hgrad,
  idol,
  land,
  lerp,
  masonry,
  mist,
  mix,
  palm,
  poly,
  rays,
  ridge,
  rng,
  shade,
  snake,
  torch,
  treasure,
  vgrad,
} from './paint';

export const SCENE_H = 1100;
const TAU = Math.PI * 2;

/** A light in the painting that flickers while the game runs. */
export interface SceneLight {
  x: number;
  y: number;
  r: number;
  rgb: string;
  kind: 'flame' | 'pulse';
}

export type Dust = 'firefly' | 'ember' | 'mote' | 'spore' | 'glint';

export interface Scene {
  id: string;
  /** "r,g,b" key colour, used for rim light and particles. */
  accent: string;
  dust: Dust;
  lights: SceneLight[];
  paint: (c: Ctx, half: number) => void;
}

const both = (x: number, y: number, r: number, rgb: string, kind: SceneLight['kind']): SceneLight[] => [
  { x: -x, y, r, rgb, kind },
  { x, y, r, rgb, kind },
];
const FLAME = '255,150,50';

// ---------- jungle temple at dusk ----------

function paintHome(c: Ctx, half: number): void {
  const r = rng(11);
  c.fillStyle = vgrad(c, 0, 620, [
    [0, '#0a1230'],
    [0.22, '#26205a'],
    [0.45, '#7a3566'],
    [0.66, '#d8623f'],
    [0.82, '#f7a748'],
    [1, '#ffd78a'],
  ]);
  c.fillRect(-half, 0, half * 2, 640);
  for (let i = 0; i < half * 0.5; i++) {
    const y = r() * 250;
    c.fillStyle = `rgba(255,246,225,${(0.9 - y / 300) * (0.25 + r() * 0.75)})`;
    c.beginPath();
    c.arc(-half + r() * half * 2, y, 0.5 + r() * 1.1, 0, TAU);
    c.fill();
  }
  // Low sun.
  const sunY = 330;
  glow(c, 0, sunY, 420, '255,150,70', 0.55);
  c.fillStyle = vgrad(c, sunY - 128, sunY + 128, [
    [0, '#fff3c4'],
    [0.5, '#ffc861'],
    [1, '#f4743b'],
  ]);
  c.beginPath();
  c.arc(0, sunY, 128, 0, TAU);
  c.fill();
  rays(c, r, 0, sunY, 620, -Math.PI, 0, 15, '255,190,110', 0.2);
  // Cloud streaks, lit from below.
  for (let i = 0; i < half / 16; i++) {
    const y = 130 + r() * 270;
    const x = -half + r() * half * 2;
    const w = 60 + r() * 150;
    c.fillStyle = `rgba(${y < 230 ? '90,50,110' : '255,150,110'},${0.1 + r() * 0.16})`;
    c.beginPath();
    c.ellipse(x, y, w, 3 + r() * 6, 0, 0, TAU);
    c.fill();
    c.fillStyle = 'rgba(255,205,150,0.2)';
    c.beginPath();
    c.ellipse(x + 8, y + 3, w * 0.8, 1.6, 0, 0, TAU);
    c.fill();
  }
  // Mountains fading into haze.
  land(c, ridge(r, -half, half, 455, 150), 700, vgrad(c, 380, 640, [[0, '#6c3c63'], [1, '#c26a52']]), 'rgba(255,190,140,0.35)');
  land(c, ridge(r, -half, half, 505, 90), 700, vgrad(c, 450, 640, [[0, '#4a2b52'], [1, '#93503f']]), 'rgba(255,180,120,0.3)');
  mist(c, half, 470, 640, '255,196,130', 0.42);
  canopy(c, r, -half - 20, half + 20, 590, 34, '#2a2f3a', '#7c6f4a');

  pyramid(c, r, 0, 690, 268, 318);
  canopy(c, r, -half - 20, -205, 664, 44, '#0f2a26', '#6d8a3c');
  canopy(c, r, 205, half + 20, 664, 44, '#0c221f', '#4c6d34');

  // Lagoon that holds the sunset.
  c.fillStyle = vgrad(c, 690, 930, [
    [0, '#f1a45a'],
    [0.25, '#b5553f'],
    [0.6, '#4a2a52'],
    [1, '#0f1833'],
  ]);
  c.fillRect(-half, 690, half * 2, 410);
  for (let i = 0; i < half * 0.75; i++) {
    const t = r() ** 1.4;
    const y = 694 + t * 260;
    c.fillStyle = r() > 0.45 ? `rgba(255,214,150,${0.34 - t * 0.26})` : `rgba(20,14,40,${0.3 - t * 0.1})`;
    c.fillRect(-half + r() * half * 2, y, 14 + r() * 46 * (0.5 + t), 1 + t * 1.8);
  }
  mist(c, half, 660, 740, '255,205,150', 0.3);

  causeway(c, r, 690, 1100, 54, 236, '#c08a55', '#3a2540');
  for (const [x, y, s] of [
    [104, 742, 0.62],
    [150, 838, 0.86],
    [208, 968, 1.15],
  ]) {
    torch(c, -x, y, s, true);
    torch(c, x, y, s, true);
  }
  for (const s of [-1, 1]) {
    for (let x = 330; x < half + 120; x += 190 + r() * 90) palm(c, r, s * x, 800 + r() * 60, 300 + r() * 110, s * (r() * 70 - 50), '#0b1f1c', '#3f6a35');
    palm(c, r, s * 262, 830, 262, s * -18, '#0a1c1a', '#4d7a38');
  }
  canopy(c, r, -half - 20, -300, 850, 60, '#07161a', '#2d5230', 0.7);
  canopy(c, r, 300, half + 20, 850, 60, '#07161a', '#27482c', 0.7);
  c.fillStyle = '#07161a';
  c.fillRect(-half, 890, Math.max(0, half - 300), 210);
  c.fillRect(300, 890, Math.max(0, half - 300), 210);
  for (const s of [-1, 1]) {
    fern(c, r, s * 292, 1100, 230, s < 0 ? -1.75 : -Math.PI + 0.35, s < 0 ? -0.3 : -1.38, 8, '#061614', '#2f6a3a');
    fern(c, r, s * 312, 905, 150, s < 0 ? -1.2 : -Math.PI + 0.1, s < 0 ? 0.3 : -1.9, 6, '#071a17', '#357040');
    for (let x = 420; x < half + 100; x += 170) fern(c, r, s * x, 1100, 240, -2.6, -0.5, 9, '#05110f', '#21512c');
  }
  finish(c, r, half, SCENE_H, 0.55);
}

function pyramid(c: Ctx, r: Rand, x: number, base: number, hw: number, top: number): void {
  const tiers = 7;
  const th = (base - top) / tiers;
  for (let i = 0; i < tiers; i++) {
    const y1 = base - i * th;
    const y0 = y1 - th;
    const w1 = lerp(hw, hw * 0.24, i / tiers);
    const w0 = w1 - 9;
    c.save();
    poly(c, [[x - w1, y1], [x - w0, y0], [x + w0, y0], [x + w1, y1]]);
    c.fillStyle = hgrad(c, x - w1, x + w1, [
      [0, '#e8a35c'],
      [0.18, '#a8683f'],
      [0.55, '#5c3a3c'],
      [1, '#2a1d30'],
    ]);
    c.fill();
    c.clip();
    masonry(c, r, x - w1, y0, w1 * 2, th, th / 3.2, 0.9);
    c.fillStyle = vgrad(c, y0, y1, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(20,8,24,0.45)']]);
    c.fillRect(x - w1, y0, w1 * 2, th);
    c.restore();
    c.fillStyle = hgrad(c, x - w1, x + w1, [[0, '#ffdca0'], [0.4, '#c08256'], [1, '#5a3f4c']]);
    c.fillRect(x - w0 - 3, y0 - 3, w0 * 2 + 6, 4.5);
    // Moss hanging from the ledges.
    for (let k = 0; k < w1 / 9; k++) {
      const mx = x - w0 + r() * w0 * 2;
      if (Math.abs(mx - x) < 46) continue;
      c.fillStyle = `rgba(${60 + r() * 50},${100 + r() * 40},50,0.7)`;
      c.beginPath();
      c.ellipse(mx, y0 + 3 + r() * 7, 2 + r() * 5, 3 + r() * 8, 0, 0, TAU);
      c.fill();
    }
  }
  // Grand stair.
  c.save();
  poly(c, [[x - 48, base], [x - 27, top], [x + 27, top], [x + 48, base]]);
  c.fillStyle = hgrad(c, x - 48, x + 48, [[0, '#f0b878'], [0.5, '#a26c4c'], [1, '#4c3240']]);
  c.fill();
  c.clip();
  for (let i = 0; i < 52; i++) {
    const y = lerp(top, base, i / 52);
    c.fillStyle = 'rgba(30,10,24,0.5)';
    c.fillRect(x - 50, y, 100, 2.2);
    c.fillStyle = 'rgba(255,224,170,0.3)';
    c.fillRect(x - 50, y + 2.2, 100, 1.2);
  }
  c.restore();
  for (const s of [-1, 1]) {
    poly(c, [[x + s * 48, base], [x + s * 27, top], [x + s * 34, top], [x + s * 59, base]]);
    c.fillStyle = s < 0 ? '#ffcf8e' : '#3a2636';
    c.fill();
  }
  // Shrine on the summit.
  const sy = top;
  c.fillStyle = hgrad(c, x - 62, x + 62, [[0, '#f3b26c'], [0.3, '#9d6244'], [1, '#33213a']]);
  c.fillRect(x - 56, sy - 58, 112, 58);
  c.save();
  c.beginPath();
  c.rect(x - 56, sy - 58, 112, 58);
  c.clip();
  masonry(c, r, x - 56, sy - 58, 112, 58, 12, 0.9);
  c.restore();
  c.fillStyle = hgrad(c, x - 66, x + 66, [[0, '#ffdca0'], [0.5, '#b0744c'], [1, '#4a3040']]);
  c.fillRect(x - 64, sy - 68, 128, 11);
  poly(c, [[x - 50, sy - 68], [x - 34, sy - 104], [x + 34, sy - 104], [x + 50, sy - 68]]);
  c.fill();
  c.fillStyle = 'rgba(30,12,28,0.55)';
  for (let i = 0; i < 5; i++) c.fillRect(x - 32 + i * 15, sy - 98, 7, 22);
  glow(c, x, sy - 22, 120, '255,190,80', 0.75);
  c.fillStyle = vgrad(c, sy - 46, sy, [[0, '#fff6cf'], [1, '#ffb43c']]);
  poly(c, [[x - 15, sy], [x - 12, sy - 44], [x + 12, sy - 44], [x + 15, sy]]);
  c.fill();
  for (const s of [-1, 1]) {
    c.fillStyle = 'rgba(40,16,30,0.8)';
    c.fillRect(x + s * 36 - 6, sy - 42, 12, 30);
    glow(c, x + s * 36, sy - 26, 22, '255,150,60', 0.8);
  }
}

/** Stone path running from the horizon to the player. */
function causeway(c: Ctx, r: Rand, y0: number, y1: number, w0: number, w1: number, light: string, dark: string): void {
  c.save();
  poly(c, [[-w0, y0], [w0, y0], [w1, y1], [-w1, y1]]);
  c.fillStyle = vgrad(c, y0, y1, [[0, light], [0.45, mix(light, dark, 0.55)], [1, dark]]);
  c.fill();
  c.clip();
  const rows = 15;
  const at = (k: number) => y0 + (y1 - y0) * (k / rows) ** 1.75;
  for (let k = 0; k < rows; k++) {
    const a = at(k);
    const b = at(k + 1);
    const wa = lerp(w0, w1, (a - y0) / (y1 - y0));
    const wb = lerp(w0, w1, (b - y0) / (y1 - y0));
    const cols = 5;
    const off = (k % 2) * 0.5;
    for (let j = -1; j <= cols; j++) {
      const u0 = ((j + off) / cols) * 2 - 1;
      const u1 = ((j + 1 + off) / cols) * 2 - 1;
      poly(c, [[u0 * wa, a], [u1 * wa, a], [u1 * wb, b], [u0 * wb, b]]);
      const v = r();
      c.fillStyle = v > 0.5 ? `rgba(255,220,170,${(v - 0.5) * 0.26})` : `rgba(10,0,20,${(0.5 - v) * 0.42})`;
      c.fill();
      c.strokeStyle = 'rgba(14,6,18,0.6)';
      c.lineWidth = 0.7 + k * 0.13;
      c.stroke();
    }
    c.fillStyle = `rgba(255,226,176,${0.24 - k * 0.012})`;
    c.fillRect(-wb, a, wb * 2, 0.7 + k * 0.08);
  }
  c.restore();
  for (const s of [-1, 1]) {
    poly(c, [[s * w0, y0], [s * (w0 + 7), y0], [s * (w1 + 34), y1], [s * w1, y1]]);
    c.fillStyle = vgrad(c, y0, y1, [[0, mix(light, '#ffffff', 0.25)], [1, mix(dark, '#000000', 0.3)]]);
    c.fill();
  }
}

// ---------- inside the temple ----------

function paintTemple(c: Ctx, half: number): void {
  const r = rng(23);
  const vy = 400;
  const f = 300;
  const P = (x: number, y: number, z: number): Pt => [(x / z) * f, vy + (y / z) * f];
  c.fillStyle = vgrad(c, 0, SCENE_H, [
    [0, '#120906'],
    [0.36, '#5a3315'],
    [0.6, '#3a200f'],
    [1, '#140a06'],
  ]);
  c.fillRect(-half, 0, half * 2, SCENE_H);
  const hall = 1.02;
  const floor = 0.86;
  const ceil = -1.5;
  // Floor tiles.
  const zs = [6, 4.7, 3.7, 2.95, 2.35, 1.88, 1.5, 1.2, 0.96, 0.77, 0.62, 0.5, 0.36];
  for (let i = 0; i < zs.length - 1; i++) {
    for (let j = -9; j < 9; j++) {
      const w = 0.255;
      const q = [P(j * w, floor, zs[i]), P((j + 1) * w, floor, zs[i]), P((j + 1) * w, floor, zs[i + 1]), P(j * w, floor, zs[i + 1])];
      poly(c, q);
      const near = i / zs.length;
      const lane = j === -1 || j === 0;
      const base = lane ? mix('#f2b04a', '#7a3d14', near) : mix((i + j) % 2 ? '#a0652c' : '#6d4220', '#1d0f08', near * 0.95 + r() * 0.12);
      c.fillStyle = base;
      c.fill();
      c.strokeStyle = 'rgba(20,8,2,0.65)';
      c.lineWidth = 0.6 + i * 0.16;
      c.stroke();
      if (lane) {
        c.fillStyle = 'rgba(60,22,4,0.4)';
        const [cx, cy] = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2];
        c.beginPath();
        c.ellipse(cx, cy, Math.abs(q[2][0] - q[3][0]) * 0.28, (q[2][1] - q[0][1]) * 0.28, 0, 0, TAU);
        c.fill();
      }
    }
  }
  // Coffered ceiling.
  for (let i = 0; i < zs.length - 1; i++) {
    for (let j = -6; j < 6; j++) {
      const w = 0.42;
      poly(c, [P(j * w, ceil, zs[i]), P((j + 1) * w, ceil, zs[i]), P((j + 1) * w, ceil, zs[i + 1]), P(j * w, ceil, zs[i + 1])]);
      c.fillStyle = mix('#5e371a', '#0c0604', 0.2 + (i / zs.length) * 1.1 + r() * 0.1);
      c.fill();
      c.strokeStyle = 'rgba(8,3,1,0.8)';
      c.lineWidth = 2 + i * 0.6;
      c.stroke();
    }
  }
  // End wall with the golden shrine.
  const [lx, ty] = P(-hall, ceil, 6);
  const [rx, by] = P(hall, floor, 6);
  c.save();
  c.fillStyle = '#8a5426';
  c.fillRect(-half, ty, half * 2, by - ty);
  c.beginPath();
  c.rect(-half, ty, half * 2, by - ty);
  c.clip();
  masonry(c, r, lx - 200, ty, rx - lx + 400, by - ty, 11);
  c.restore();
  glow(c, 0, vy - 6, 330, '255,186,80', 0.85);
  c.fillStyle = '#2a1407';
  c.beginPath();
  c.moveTo(-34, by);
  c.lineTo(-34, vy - 34);
  c.arc(0, vy - 34, 34, Math.PI, 0);
  c.lineTo(34, by);
  c.fill();
  glow(c, 0, vy - 10, 70, '255,214,120', 1);
  // Light shaft on the idol.
  c.save();
  c.globalCompositeOperation = 'lighter';
  poly(c, [[-16, 40], [16, 40], [76, by + 14], [-76, by + 14]]);
  c.fillStyle = vgrad(c, 40, by + 14, [[0, 'rgba(255,220,150,0.02)'], [0.6, 'rgba(255,220,150,0.26)'], [1, 'rgba(255,230,170,0.4)']]);
  c.fill();
  c.restore();
  // Stepped altar.
  for (let i = 0; i < 4; i++) {
    const w = 92 - i * 18;
    const y = by + 16 - i * 10;
    c.fillStyle = hgrad(c, -w, w, [[0, '#ffd98a'], [0.4, '#c27f38'], [1, '#4e2a10']]);
    c.fillRect(-w, y, w * 2, 11);
    c.fillStyle = 'rgba(255,240,200,0.55)';
    c.fillRect(-w, y, w * 2, 1.6);
  }
  idol(c, 0, by - 13, 84);
  glow(c, 0, by - 52, 110, '255,205,110', 0.45);

  // Columns, far to near, with torches between them. Wide views add aisles.
  const cols = [5, 3.9, 3.05, 2.38, 1.86, 1.45, 1.13];
  for (const z of cols) {
    for (let aisle = 3; aisle >= 0; aisle--) {
      for (const s of [-1, 1]) {
        const [x] = P(s * (hall + aisle * 0.62), 0, z);
        if (Math.abs(x) > half + 120) continue;
        column(c, r, x, P(0, ceil, z)[1], P(0, floor, z)[1], (0.115 / z) * f, 1 - (z - 1.1) / 4.4, s, aisle);
      }
    }
    if (z < 4.5 && z > 1.2) {
      for (const s of [-1, 1]) {
        const [x, y] = P(s * (hall - 0.13), -0.18, z);
        torch(c, x, y, 1.5 / z);
      }
    }
  }
  mist(c, half, 520, 760, '255,170,80', 0.12);
  for (const s of [-1, 1]) {
    treasure(c, r, s * 238, 1010, 220, 105);
    treasure(c, r, s * 196, 1076, 260, 66);
    for (let x = 470; x < half + 100; x += 250) treasure(c, r, s * x, 1060, 300, 120);
  }
  rays(c, r, 0, vy - 20, 720, Math.PI * 0.2, Math.PI * 0.8, 9, '255,196,100', 0.13);
  finish(c, r, half, SCENE_H, 0.6);
}

function column(c: Ctx, r: Rand, x: number, y0: number, y1: number, w: number, near: number, side: number, aisle: number): void {
  const dim = 0.12 + near * 0.32 + aisle * 0.18;
  const inner = -side;
  const tone = (col: string) => mix(col, '#0a0503', dim);
  shade(c, x, y1, w * 3, 0.55, 0.22);
  c.fillStyle = hgrad(c, x + inner * w, x - inner * w, [
    [0, tone('#ffca7a')],
    [0.25, tone('#c07c3a')],
    [0.6, tone('#6a3d1c')],
    [1, tone('#1c0e07')],
  ]);
  c.fillRect(x - w, y0, w * 2, y1 - y0);
  const g = c.fillStyle;
  const h = y1 - y0;
  // Capital, base and carved bands.
  for (const [yy, ww, hh] of [
    [y0, 1.5, 0.05],
    [y0 + h * 0.05, 1.28, 0.035],
    [y1 - h * 0.045, 1.5, 0.045],
    [y1 - h * 0.08, 1.25, 0.035],
    [y0 + h * 0.3, 1.1, 0.02],
    [y0 + h * 0.56, 1.1, 0.02],
  ]) {
    c.fillStyle = g;
    c.fillRect(x - w * ww, yy, w * ww * 2, h * hh);
    c.fillStyle = 'rgba(255,225,170,0.22)';
    c.fillRect(x - w * ww, yy, w * ww * 2, Math.max(0.6, h * 0.004));
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.fillRect(x - w * ww, yy + h * hh - Math.max(0.7, h * 0.006), w * ww * 2, Math.max(0.7, h * 0.006));
  }
  // Glyph panels.
  c.fillStyle = `rgba(20,8,2,${0.55 - aisle * 0.1})`;
  const step = h * 0.046;
  for (let y = y0 + h * 0.34; y < y0 + h * 0.54; y += step) glyph(c, r, x - w * 0.45, y, w * 0.9, step * 0.72);
  c.strokeStyle = 'rgba(0,0,0,0.28)';
  c.lineWidth = Math.max(0.5, w * 0.03);
  for (const u of [-0.5, 0, 0.5]) {
    c.beginPath();
    c.moveTo(x + u * w, y0 + h * 0.59);
    c.lineTo(x + u * w, y1 - h * 0.09);
    c.stroke();
  }
}

/** Invented carved symbols: circles, steps, waves and bars. */
function glyph(c: Ctx, r: Rand, x: number, y: number, w: number, h: number): void {
  const k = Math.floor(r() * 4);
  if (k === 0) {
    c.fillRect(x, y, w, h * 0.22);
    c.fillRect(x, y + h * 0.6, w * 0.6, h * 0.22);
  } else if (k === 1) {
    c.beginPath();
    c.arc(x + w * 0.5, y + h * 0.45, h * 0.4, 0, TAU);
    c.arc(x + w * 0.5, y + h * 0.45, h * 0.18, 0, TAU, true);
    c.fill();
  } else if (k === 2) {
    for (let i = 0; i < 3; i++) c.fillRect(x + (w * i) / 3, y + h * (0.55 - i * 0.22), w / 3.4, h * (0.3 + i * 0.22));
  } else {
    c.fillRect(x, y, w * 0.2, h * 0.85);
    c.fillRect(x + w * 0.4, y, w * 0.2, h * 0.85);
    c.fillRect(x + w * 0.8, y, w * 0.2, h * 0.85);
  }
}

// ---------- caves (boulder run, mine) ----------

/** Nested jagged rock openings, far to near, each with a lit inner edge. */
function cave(c: Ctx, r: Rand, half: number, cx: number, cy: number, rings: { rx: number; ry: number; fill: string; rim: string; w: number; light: string }[]): void {
  for (const g of rings) {
    const n = 54;
    const hole: Pt[] = [];
    let j = 0;
    for (let i = 0; i < n; i++) {
      j = j * 0.55 + (r() - 0.5) * 0.17;
      const a = (i / n) * TAU;
      const k = 1 + j + Math.sin(a * 5 + g.rx) * 0.03;
      hole.push([cx + Math.cos(a) * g.rx * k, cy + Math.sin(a) * g.ry * k]);
    }
    c.save();
    c.beginPath();
    c.rect(-half - 5, -5, half * 2 + 10, SCENE_H + 10);
    hole.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = g.fill;
    c.fill('evenodd');
    c.clip('evenodd');
    // Rock face: flakes that are brighter close to the opening.
    facets(
      c,
      r,
      Math.round(150 + half * 0.35),
      (q) => {
        const a = q() * TAU;
        const d = 1.02 + q() ** 1.6 * 1.1;
        return [cx + Math.cos(a) * g.rx * d, cy + Math.sin(a) * g.ry * d];
      },
      g.rx * 0.13 + 12,
      g.light,
      '#000000',
      0.3,
    );
    c.restore();
    c.strokeStyle = g.rim;
    c.lineWidth = g.w;
    c.lineJoin = 'round';
    poly(c, hole);
    c.stroke();
  }
}

function paintBoulder(c: Ctx, half: number): void {
  const r = rng(37);
  const cy = 330;
  c.fillStyle = '#ffe9b0';
  c.fillRect(-half, 0, half * 2, SCENE_H);
  c.fillStyle = vgrad(c, 120, 560, [[0, '#ffd47c'], [0.5, '#fff7dc'], [1, '#ffb35a']]);
  c.fillRect(-half, 0, half * 2, SCENE_H);
  // Jungle outside the exit.
  canopy(c, r, -200, 200, 420, 26, '#a8763a', '#ffe09a');
  const wide = Math.max(1, half / 420);
  cave(c, r, half, 0, cy, [
    { rx: 172, ry: 176, fill: '#a8602c', rim: 'rgba(255,240,190,0.95)', w: 5, light: '#ffd08a' },
    { rx: 206, ry: 226, fill: '#7c421f', rim: 'rgba(255,196,110,0.5)', w: 3, light: '#f0a860' },
    { rx: 246 * wide ** 0.5, ry: 300, fill: '#532a17', rim: 'rgba(240,150,75,0.3)', w: 2.5, light: '#c97a40' },
    { rx: 312 * wide ** 0.8, ry: 410, fill: '#331a12', rim: 'rgba(210,115,60,0.2)', w: 2, light: '#93502c' },
    { rx: 420 * wide, ry: 560, fill: '#1c0e0c', rim: 'rgba(150,80,45,0.16)', w: 2, light: '#5c3020' },
  ]);
  rays(c, r, 0, cy, 760, 0.1, Math.PI - 0.1, 13, '255,214,140', 0.32);
  rays(c, r, 0, cy, 460, -Math.PI, 0, 9, '255,214,140', 0.18);
  // Sloping floor of worn slabs.
  causeway(c, r, 500, 1100, 120, 330, '#e09a52', '#2c1510');
  // Wheel ruts and rubble.
  for (let i = 0; i < 70; i++) {
    const t = r() ** 0.7;
    const y = 530 + t * 570;
    const x = (r() - 0.5) * 2 * lerp(140, Math.max(360, half), t);
    const s = 3 + t * 15 * r();
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.beginPath();
    c.ellipse(x + s * 0.3, y + s * 0.4, s * 1.1, s * 0.5, 0, 0, TAU);
    c.fill();
    poly(c, [[x - s, y + s * 0.3], [x - s * 0.6, y - s * 0.6], [x + s * 0.3, y - s * 0.8], [x + s, y], [x + s * 0.6, y + s * 0.5]]);
    c.fillStyle = mix('#c98046', '#3a1c12', t * 0.8 + r() * 0.2);
    c.fill();
    poly(c, [[x - s * 0.6, y - s * 0.6], [x + s * 0.3, y - s * 0.8], [x, y - s * 0.2]]);
    c.fillStyle = 'rgba(255,214,150,0.4)';
    c.fill();
  }
  // The boulder, back-lit, filling the passage.
  const bx = 0;
  const by = 398;
  const br = 142;
  shade(c, bx, by + br + 4, 210, 0.75, 0.3);
  glow(c, bx, by - 20, 250, '255,210,130', 0.6);
  c.save();
  c.beginPath();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * TAU;
    const k = br * (1 + Math.sin(a * 7) * 0.008 + (r() - 0.5) * 0.018);
    if (i) c.lineTo(bx + Math.cos(a) * k, by + Math.sin(a) * k);
    else c.moveTo(bx + k, by);
  }
  c.closePath();
  const g = c.createRadialGradient(bx - 34, by - 60, 12, bx, by, br * 1.05);
  g.addColorStop(0, '#d79a62');
  g.addColorStop(0.45, '#8a5533');
  g.addColorStop(0.85, '#3f2318');
  g.addColorStop(1, '#8a5a34');
  c.fillStyle = g;
  c.fill();
  c.clip();
  facets(c, r, 190, (q) => [bx + (q() - 0.5) * br * 2, by + (q() - 0.5) * br * 2], 26, '#ffcf95', '#180a06', 0.24);
  c.strokeStyle = 'rgba(24,8,4,0.6)';
  for (let i = 0; i < 9; i++) {
    c.lineWidth = 1 + r() * 2.4;
    let x = bx + (r() - 0.5) * br * 1.7;
    let y = by + (r() - 0.5) * br * 1.7;
    let a = r() * TAU;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 7; k++) {
      a += (r() - 0.5) * 1.1;
      x += Math.cos(a) * 17;
      y += Math.sin(a) * 17;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  c.restore();
  c.strokeStyle = 'rgba(255,236,180,0.85)';
  c.lineWidth = 4;
  c.beginPath();
  c.arc(bx, by, br - 1, -Math.PI * 0.93, -Math.PI * 0.07);
  c.stroke();
  // Dust thrown up as it rolls.
  for (let i = 0; i < 34; i++) {
    const s = r() > 0.5 ? 1 : -1;
    glow(c, s * (70 + r() * 150), 520 + r() * 60, 34 + r() * 50, '255,190,120', 0.13, 0.6);
  }
  // Stalactites.
  for (let x = -half; x < half; x += 26 + r() * 46) {
    const h = (40 + r() * 120) * (0.5 + Math.min(1, Math.abs(x) / 260) * 0.7);
    const w = 8 + r() * 13;
    poly(c, [[x - w, -4], [x + w, -4], [x + w * 0.2, h * 0.7], [x + (r() - 0.5) * 5, h]]);
    c.fillStyle = hgrad(c, x - w, x + w, [[0, '#160a09'], [0.6, '#3a1d13'], [1, x < 0 ? '#a05c30' : '#160a09']]);
    c.fill();
  }
  finish(c, r, half, SCENE_H, 0.6);
}

function paintCart(c: Ctx, half: number): void {
  const r = rng(53);
  const cy = 330;
  c.fillStyle = vgrad(c, 0, SCENE_H, [
    [0, '#0b1030'],
    [0.3, '#27408c'],
    [0.45, '#3a5fc0'],
    [0.62, '#7a2f4c'],
    [0.8, '#ff7a2a'],
    [1, '#ffb347'],
  ]);
  c.fillRect(-half, 0, half * 2, SCENE_H);
  glow(c, 40, cy, 260, '120,190,255', 0.6);
  const wide = Math.max(1, half / 420);
  cave(c, r, half, 20, cy + 40, [
    { rx: 150, ry: 190, fill: '#2a3a80', rim: 'rgba(160,215,255,0.8)', w: 3, light: '#86b8ff' },
    { rx: 214, ry: 290, fill: '#1c2560', rim: 'rgba(120,170,255,0.32)', w: 2.5, light: '#5a7fe0' },
    { rx: 290 * wide ** 0.7, ry: 430, fill: '#12163e', rim: 'rgba(110,130,240,0.2)', w: 2, light: '#4450a8' },
    { rx: 390 * wide, ry: 640, fill: '#0a0b24', rim: 'rgba(90,90,190,0.16)', w: 2, light: '#2f3478' },
  ]);
  // Lava river at the bottom of the shaft.
  const lava = ridge(r, -half, half, 800, 34, 14);
  land(c, lava, SCENE_H, vgrad(c, 780, 1100, [[0, '#ffd45a'], [0.25, '#ff7a1e'], [0.7, '#b8260e'], [1, '#4a0a0a']]), 'rgba(255,240,170,0.9)', 3);
  for (let i = 0; i < half * 0.5; i++) {
    const t = r();
    const y = 825 + t * 270;
    c.fillStyle = r() > 0.6 ? 'rgba(255,226,120,0.55)' : 'rgba(70,8,8,0.5)';
    c.beginPath();
    c.ellipse(-half + r() * half * 2, y, 10 + r() * 36, 1.5 + r() * 5, (r() - 0.5) * 0.2, 0, TAU);
    c.fill();
  }
  mist(c, half, 640, 880, '255,120,50', 0.32);
  // Crystal clusters on the walls.
  const cluster = (x: number, y: number, s: number, dir: number, hue: number) => {
    const [b, l, g] = (
      [
        ['#1f6fe0', '#9fe8ff', '90,200,255'],
        ['#8a2fd0', '#f0b0ff', '210,110,255'],
        ['#12907a', '#a0ffe0', '80,240,200'],
      ] as const
    )[hue % 3];
    glow(c, x, y - s * 40, s * 130, g, 0.45);
    for (let i = 0; i < 6; i++) crystal(c, x + (i - 2.5) * s * 13, y + r() * 8, s * (48 + r() * 62), dir * 0.25 + (i - 2.5) * 0.2, b, l, g);
  };
  cluster(-232, 470, 1.15, 1, 0);
  cluster(236, 560, 1.25, -1, 1);
  cluster(-226, 742, 0.95, 1, 1);
  cluster(214, 326, 0.75, -1, 2);
  for (const s of [-1, 1]) {
    for (let x = 420, k = 0; x < half + 60; x += 170, k++) cluster(s * x, 430 + ((k * 197) % 330), 1.2 + r() * 0.5, -s, k + (s > 0 ? 1 : 0));
  }
  // Timber gantries carrying the track over the lava.
  const path = (t: number): [number, number, number] => {
    const y = lerp(1120, 392, t ** 0.62);
    const w = lerp(118, 9, t ** 0.62);
    return [Math.sin(t * 5.6 + 0.35) * lerp(24, 74, Math.sin(Math.PI * t)) * (1 - t * 0.35) + 14 * t, y, w];
  };
  const N = 46;
  for (let i = N; i >= 0; i--) {
    const [x, y, w] = path(i / N);
    if (i % 4 === 0 && y < 1060 && i < N * 0.72) {
      const foot = Math.min(1080, y + w * 4.2 + 60);
      for (const s of [-1, 1]) {
        c.strokeStyle = s < 0 ? '#8a5228' : '#3b2012';
        c.lineWidth = Math.max(1.5, w * 0.13);
        c.beginPath();
        c.moveTo(x + s * w * 0.72, y);
        c.lineTo(x + s * w * 1.05, foot);
        c.stroke();
      }
      c.strokeStyle = '#5a3218';
      c.lineWidth = Math.max(1, w * 0.08);
      c.beginPath();
      c.moveTo(x - w * 0.8, y + w * 0.7);
      c.lineTo(x + w * 0.9, y + w * 1.7);
      c.moveTo(x + w * 0.8, y + w * 0.7);
      c.lineTo(x - w * 0.9, y + w * 1.7);
      c.stroke();
    }
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.fillRect(x - w, y + w * 0.07, w * 2, Math.max(1.4, w * 0.17));
    c.fillStyle = hgrad(c, x - w, x + w, [[0, '#c98a4c'], [0.5, '#87522a'], [1, '#4a2914']]);
    c.fillRect(x - w, y - w * 0.07, w * 2, Math.max(1.4, w * 0.17));
  }
  for (const s of [-1, 1]) {
    for (const [col, k, dy] of [
      ['#10131e', 0.13, 1.5],
      ['#93a5c4', 0.085, 0],
      ['#f2f7ff', 0.03, -0.6],
    ] as const) {
      c.strokeStyle = col;
      c.lineCap = 'round';
      for (let i = 0; i < N * 2; i++) {
        const [xa, ya, wa] = path(i / (N * 2));
        const [xb, yb, wb] = path((i + 1) / (N * 2));
        c.lineWidth = Math.max(0.8, wa * k);
        c.beginPath();
        c.moveTo(xa + s * wa * 0.62, ya - wa * 0.1 + dy);
        c.lineTo(xb + s * wb * 0.62, yb - wb * 0.1 + dy);
        c.stroke();
      }
    }
  }
  // Tunnel mouth lamp and hanging lanterns.
  const [tx, tyy] = path(1);
  glow(c, tx, tyy - 14, 70, '255,240,190', 1);
  for (const [x, len, s] of [
    [-128, 150, 1],
    [150, 104, 0.85],
    [-330, 210, 1.2],
    [352, 180, 1.2],
    [-620, 170, 1.3],
    [650, 230, 1.3],
  ]) {
    if (Math.abs(x) > half) continue;
    c.strokeStyle = '#05060f';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, len);
    c.stroke();
    glow(c, x, len + 14 * s, 100 * s, '255,180,80', 0.75);
    c.fillStyle = '#2a190d';
    c.fillRect(x - 9 * s, len, 18 * s, 5 * s);
    c.fillRect(x - 9 * s, len + 25 * s, 18 * s, 5 * s);
    c.fillStyle = '#ffe9ae';
    c.fillRect(x - 6.5 * s, len + 5 * s, 13 * s, 20 * s);
    c.fillStyle = '#2a190d';
    c.fillRect(x - 0.8, len + 5 * s, 1.6, 20 * s);
  }
  finish(c, r, half, SCENE_H, 0.58);
}

// ---------- serpent crypt ----------

function paintSouls(c: Ctx, half: number): void {
  const r = rng(71);
  c.fillStyle = vgrad(c, 0, SCENE_H, [
    [0, '#04100f'],
    [0.3, '#0e3a36'],
    [0.55, '#14544a'],
    [0.75, '#0a2c2a'],
    [1, '#030b0c'],
  ]);
  c.fillRect(-half, 0, half * 2, SCENE_H);
  // Carved back wall.
  c.save();
  c.beginPath();
  c.rect(-half, 60, half * 2, 560);
  c.clip();
  masonry(c, r, -half, 60, half * 2, 560, 40, 0.85);
  c.fillStyle = 'rgba(2,14,13,0.5)';
  for (let y = 250; y < 560; y += 46) for (let x = -half + 10; x < half; x += 40) if (r() > 0.35 && Math.abs(x) > 80) glyph(c, r, x, y, 20, 24);
  c.restore();
  // Arch and moonlit opening.
  glow(c, 0, 40, 380, '150,255,220', 0.5);
  c.fillStyle = '#d8fff0';
  c.beginPath();
  c.ellipse(0, 18, 86, 34, 0, 0, TAU);
  c.fill();
  c.save();
  c.globalCompositeOperation = 'lighter';
  poly(c, [[-80, 22], [80, 22], [205, 720], [-205, 720]]);
  c.fillStyle = vgrad(c, 20, 720, [[0, 'rgba(190,255,230,0.5)'], [0.5, 'rgba(130,240,200,0.17)'], [1, 'rgba(120,240,190,0.06)']]);
  c.fill();
  c.restore();
  rays(c, r, 0, -30, 800, Math.PI * 0.36, Math.PI * 0.64, 7, '200,255,230', 0.24);
  // Ragged ceiling around the opening.
  for (const s of [-1, 1]) {
    const e = ridge(r, 0, half, 0, 60, 12);
    poly(c, [[s * 78, -5], ...e.filter(([x]) => x > 78).map(([x, y]): Pt => [s * x, 34 + y * 0.8 + Math.min(80, (x - 78) * 0.45)]), [s * half, -5]]);
    c.fillStyle = '#030c0c';
    c.fill();
    c.strokeStyle = 'rgba(140,255,215,0.35)';
    c.lineWidth = 2;
    c.stroke();
  }
  // Hanging roots.
  for (let i = 0; i < half / 10; i++) {
    const x = (r() - 0.5) * half * 2;
    if (Math.abs(x) < 70) continue;
    const L = 70 + r() * 190;
    c.strokeStyle = `rgba(4,18,16,${0.5 + r() * 0.4})`;
    c.lineWidth = 1 + r() * 2.4;
    c.beginPath();
    c.moveTo(x, 20);
    c.bezierCurveTo(x + (r() - 0.5) * 30, L * 0.4, x + (r() - 0.5) * 40, L * 0.7, x + (r() - 0.5) * 34, L);
    c.stroke();
  }
  mist(c, half, 430, 680, '110,240,190', 0.22);
  // Guardians.
  for (const s of [-1, 1]) {
    for (let x = 430; x < half + 140; x += 250) cobra(c, s * x, 700, 430, -s, '#5fae98', '#04110f', '90,255,150');
    cobra(c, s * 196, 676, 372, -s, '#8ed8bc', '#071a17', '110,255,150');
  }
  // Sealed stone chest on a dais.
  for (let i = 0; i < 3; i++) {
    const w = 112 - i * 14;
    c.fillStyle = hgrad(c, -w, w, [[0, '#4f9a86'], [0.5, '#2a6256'], [1, '#0b2a26']]);
    c.fillRect(-w, 640 - i * 14, w * 2, 15);
    c.fillStyle = 'rgba(200,255,235,0.4)';
    c.fillRect(-w, 640 - i * 14, w * 2, 1.6);
  }
  glow(c, 0, 560, 190, '120,255,170', 0.6);
  c.fillStyle = hgrad(c, -66, 66, [[0, '#9fe6c8'], [0.4, '#4b9a80'], [1, '#12403a']]);
  c.fillRect(-64, 556, 128, 57);
  poly(c, [[-72, 558], [-58, 530], [58, 530], [72, 558]]);
  c.fill();
  c.strokeStyle = 'rgba(2,20,16,0.7)';
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = 'rgba(2,24,20,0.6)';
  for (let i = 0; i < 5; i++) glyph(c, r, -52 + i * 22, 572, 14, 26);
  c.fillStyle = '#e8ffd0';
  c.fillRect(-70, 556, 140, 2.6);
  glow(c, 0, 557, 120, '180,255,170', 0.8, 0.25);
  // Pit floor and its residents.
  land(c, ridge(r, -half, half, 672, 14, 12), SCENE_H, vgrad(c, 660, 1100, [[0, '#1c6353'], [0.4, '#0e3732'], [1, '#04100f']]), 'rgba(150,255,210,0.35)');
  facets(c, r, Math.round(half * 0.5), (q) => [-half + q() * half * 2, 690 + q() * 410], 24, '#7be0b8', '#000000', 0.12);
  const skins: [string, string, string][] = [
    ['#3f7d2c', '#a8e05a', '#d8d68a'],
    ['#7a5a1e', '#e8bc58', '#f0dca0'],
    ['#20504a', '#6fd8b4', '#b8e8d0'],
    ['#6b2a20', '#e07a50', '#f0c090'],
  ];
  const count = Math.round(26 * Math.max(1, half / 340));
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const y = 700 + t ** 1.15 * 395;
    const x = (r() - 0.5) * 2 * Math.max(300, half);
    // Keep the middle clear so the medallion stays readable.
    const px = Math.abs(x) < 120 && y < 900 ? x + Math.sign(x || 1) * 130 : x;
    const s = skins[Math.floor(r() * skins.length)];
    snake(c, r, px, y, 95 + t * 170 + r() * 50, 5.5 + t * 8.5, (r() - 0.5) * 1.6 + (r() > 0.5 ? Math.PI : 0), s[0], s[1], s[2]);
  }
  mist(c, half, 640, 820, '120,255,190', 0.2);
  finish(c, r, half, SCENE_H, 0.6);
}

// ---------- canyon at sunrise ----------

function paintGrail(c: Ctx, half: number): void {
  const r = rng(97);
  c.fillStyle = vgrad(c, 0, 620, [
    [0, '#2b6fb0'],
    [0.35, '#8fc4dc'],
    [0.62, '#ffe7b0'],
    [1, '#ffc46a'],
  ]);
  c.fillRect(-half, 0, half * 2, 700);
  glow(c, 0, 190, 420, '255,240,190', 0.95);
  rays(c, r, 0, 190, 900, -Math.PI, Math.PI, 26, '255,236,180', 0.22);
  // Canyon walls in three depths, with strata.
  const wall = (s: number, inner: number, topIn: number, a: string, b: string, line: string, seed: number) => {
    const q = rng(seed);
    const edge = ridge(q, 0, SCENE_H, 0, 74, 12, 0.56);
    const pts: Pt[] = edge.map(([y, dx]) => [s * (lerp(topIn, inner, Math.min(1, y / 640)) + dx), y]);
    c.save();
    poly(c, [...pts, [s * (half + 10), SCENE_H], [s * (half + 10), 0]]);
    c.fillStyle = hgrad(c, s * inner, s * (inner + 330), [[0, a], [0.5, mix(a, b, 0.6)], [1, b]]);
    c.fill();
    c.clip();
    for (let y = -20; y < SCENE_H; y += 9 + q() * 20) {
      c.strokeStyle = q() > 0.5 ? line : 'rgba(80,24,10,0.3)';
      c.lineWidth = 1 + q() * 5;
      c.beginPath();
      let yy = y;
      c.moveTo(s * (inner - 90), yy);
      for (let x = inner - 60; x < half + 60; x += 40) {
        yy += (q() - 0.5) * 9;
        c.lineTo(s * x, yy);
      }
      c.stroke();
    }
    facets(c, q, 120, (p) => [s * (inner - 40 + p() * (half - inner + 80)), p() * SCENE_H], 34, '#ffd9a0', '#5a1a10', 0.16);
    c.restore();
    c.strokeStyle = 'rgba(255,236,190,0.75)';
    c.lineWidth = 3;
    poly(c, pts, false);
    c.stroke();
  };
  // Wide view: the canyon opens onto distant buttes and a desert floor.
  const open = Math.max(0, half - 420);
  if (open) {
    glow(c, 0, 430, half, '255,214,150', 0.5, 0.35);
    for (const [y, amp, a, b, seed] of [
      [500, 34, '#c98a7a', '#e8b48a', 31],
      [560, 24, '#a8604e', '#cf8a5e', 32],
    ] as const) {
      const q = rng(seed);
      land(c, ridge(q, -half, half, y, amp, 10), 760, vgrad(c, y - 60, 760, [[0, a], [1, b]]), 'rgba(255,232,190,0.6)');
      for (const s of [-1, 1]) {
        for (let x = 330 + q() * 60; x < half; x += 190 + q() * 150) butte(c, q, s * x, y + 12, 70 + q() * 90, 90 + q() * 150, a, b);
      }
    }
    c.fillStyle = vgrad(c, 640, SCENE_H, [[0, '#d99560'], [0.5, '#9c5638'], [1, '#4a2020']]);
    c.fillRect(-half, 640, half * 2, SCENE_H - 640);
    for (let i = 0; i < half * 0.4; i++) {
      const t = r();
      c.fillStyle = r() > 0.5 ? 'rgba(255,214,160,0.2)' : 'rgba(70,24,14,0.22)';
      c.beginPath();
      c.ellipse(-half + r() * half * 2, 655 + t * 440, 20 + r() * 80 * (0.4 + t), 1.5 + t * 6, 0, 0, TAU);
      c.fill();
    }
  }
  wall(-1, 150 + open * 0.72, 118 + open * 0.6, '#f0a868', '#b45a38', 'rgba(255,214,160,0.35)', 5);
  wall(1, 150 + open * 0.72, 104 + open * 0.6, '#d98a54', '#8f4030', 'rgba(255,206,150,0.28)', 6);

  // Carved front: our own design, a sun gate between two towers.
  const W = 158;
  const top = 250;
  const base = 690;
  c.save();
  c.beginPath();
  c.rect(-W, top, W * 2, base - top);
  c.fillStyle = hgrad(c, -W, W, [[0, '#ffd9a0'], [0.4, '#e8a066'], [1, '#a0553a']]);
  c.fill();
  c.clip();
  masonry(c, r, -W, top, W * 2, base - top, 24, 0.55);
  c.restore();
  const slab = (x: number, y: number, w: number, h: number) => {
    c.fillStyle = hgrad(c, x, x + w, [[0, '#fff0c8'], [0.35, '#f0b478'], [1, '#9a5038']]);
    c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(255,255,235,0.7)';
    c.fillRect(x, y, w, 2);
    c.fillStyle = 'rgba(90,30,16,0.5)';
    c.fillRect(x, y + h - 3, w, 3);
  };
  slab(-W - 12, base - 12, W * 2 + 24, 16);
  slab(-W - 10, 372, W * 2 + 20, 20);
  slab(-W - 4, top - 6, W * 2 + 8, 16);
  // Stepped crest with the sun disc.
  for (let i = 0; i < 4; i++) slab(-104 + i * 24, top - 24 - i * 20, 208 - i * 48, 20);
  glow(c, 0, 318, 90, '255,226,140', 0.8);
  c.fillStyle = '#ffe7a6';
  for (let i = 0; i < 24; i++) {
    c.save();
    c.translate(0, 318);
    c.rotate((i / 24) * TAU);
    poly(c, [[-4, -30], [0, i % 2 ? -44 : -52], [4, -30]]);
    c.fill();
    c.restore();
  }
  c.fillStyle = vgrad(c, 288, 348, [[0, '#fff8dc'], [1, '#f0a83c']]);
  c.beginPath();
  c.arc(0, 318, 27, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgba(140,70,20,0.7)';
  c.lineWidth = 2;
  c.stroke();
  // Six engaged columns.
  for (const x of [-138, -98, -62, 62, 98, 138]) {
    c.fillStyle = hgrad(c, x - 11, x + 11, [[0, '#fff2cc'], [0.4, '#eaa56a'], [1, '#7c3a2a']]);
    c.fillRect(x - 11, 392, 22, base - 404);
    slab(x - 16, 392, 32, 12);
    slab(x - 15, base - 26, 30, 14);
  }
  // Doorway and radiant cup.
  c.fillStyle = '#4a1c12';
  c.beginPath();
  c.moveTo(-44, base - 12);
  c.lineTo(-40, 470);
  c.arc(0, 470, 40, Math.PI, 0);
  c.lineTo(44, base - 12);
  c.fill();
  glow(c, 0, 566, 150, '255,214,120', 0.75);
  rays(c, r, 0, 560, 190, -Math.PI, Math.PI, 16, '255,232,170', 0.26);
  slab(-26, 632, 52, 46);
  chalice(c, 0, 634, 84);

  // Sunlit steps down to the player.
  causeway(c, r, base, 1100, 92, 262, '#ffd28e', '#7a3526');
  wall(-1, 292 + open * 0.92, 330 + open * 0.8, '#8a3f2c', '#3a1518', 'rgba(255,170,110,0.2)', 8);
  wall(1, 286 + open * 0.92, 320 + open * 0.8, '#6e2f28', '#2c1016', 'rgba(255,160,100,0.18)', 9);
  for (const s of [-1, 1]) {
    torch(c, s * 122, 742, 0.75, true);
    torch(c, s * 196, 900, 1.15, true);
  }
  mist(c, half, 640, 800, '255,226,170', 0.2);
  finish(c, r, half, SCENE_H, 0.5);
}

/** Flat-topped desert rock with a lit side and a rubble skirt. */
function butte(c: Ctx, r: Rand, x: number, base: number, w: number, h: number, dark: string, light: string): void {
  const top = ridge(r, x - w * 0.4, x + w * 0.4, base - h, h * 0.08, 8);
  poly(c, [[x - w * 0.95, base + 8], [x - w * 0.5, base - h * 0.42], ...top, [x + w * 0.5, base - h * 0.42], [x + w * 0.95, base + 8]]);
  c.fillStyle = hgrad(c, x - w, x + w, x < 0 ? [[0, dark], [1, '#ffd2a0']] : [[0, '#ffd2a0'], [1, dark]]);
  c.fill();
  c.save();
  c.clip();
  for (let y = base - h; y < base; y += 7 + r() * 9) {
    c.fillStyle = r() > 0.5 ? 'rgba(255,240,205,0.22)' : 'rgba(90,34,22,0.18)';
    c.fillRect(x - w, y, w * 2, 1.5 + r() * 3);
  }
  c.fillStyle = vgrad(c, base - h * 0.4, base + 8, [[0, 'rgba(0,0,0,0)'], [1, light]]);
  c.fillRect(x - w, base - h * 0.4, w * 2, h * 0.4 + 8);
  c.restore();
}

function chalice(c: Ctx, x: number, base: number, h: number): void {
  c.save();
  c.translate(x, base);
  c.scale(h / 100, h / 100);
  c.fillStyle = hgrad(c, -34, 34, [[0, '#fffbe0'], [0.35, '#ffd257'], [0.75, '#b8761c'], [1, '#6a3a0a']]);
  c.beginPath();
  c.moveTo(-24, 0);
  c.quadraticCurveTo(-20, -9, -6, -12);
  c.lineTo(-4, -36);
  c.bezierCurveTo(-30, -42, -34, -70, -32, -98);
  c.lineTo(32, -98);
  c.bezierCurveTo(34, -70, 30, -42, 4, -36);
  c.lineTo(6, -12);
  c.quadraticCurveTo(20, -9, 24, 0);
  c.closePath();
  c.fill();
  c.strokeStyle = 'rgba(110,56,8,0.8)';
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = '#7a4210';
  c.beginPath();
  c.ellipse(0, -98, 32, 6, 0, 0, TAU);
  c.fill();
  for (let i = -1; i <= 1; i++) {
    c.fillStyle = i ? '#2f9adf' : '#e03a34';
    c.beginPath();
    c.arc(i * 15, -70 + Math.abs(i) * 2, 4.4, 0, TAU);
    c.fill();
  }
  c.restore();
}

export const SCENES: Record<string, Scene> = {
  home: {
    id: 'home',
    accent: '255,190,110',
    dust: 'firefly',
    lights: [...both(104, 734, 90, FLAME, 'flame'), ...both(150, 826, 120, FLAME, 'flame'), ...both(208, 952, 150, FLAME, 'flame'), { x: 0, y: 296, r: 110, rgb: '255,200,100', kind: 'pulse' }],
    paint: paintHome,
  },
  temple: {
    id: 'temple',
    accent: '255,186,84',
    dust: 'mote',
    lights: [...both(224, 360, 130, FLAME, 'flame'), ...both(143, 377, 90, FLAME, 'flame'), { x: 0, y: 390, r: 150, rgb: '255,205,110', kind: 'pulse' }],
    paint: paintTemple,
  },
  boulder: {
    id: 'boulder',
    accent: '255,176,96',
    dust: 'mote',
    lights: [{ x: 0, y: 300, r: 240, rgb: '255,214,140', kind: 'pulse' }],
    paint: paintBoulder,
  },
  souls: {
    id: 'souls',
    accent: '120,255,180',
    dust: 'spore',
    lights: [{ x: 0, y: 556, r: 150, rgb: '150,255,170', kind: 'pulse' }, ...both(196, 350, 70, '110,255,150', 'pulse')],
    paint: paintSouls,
  },
  cart: {
    id: 'cart',
    accent: '120,190,255',
    dust: 'ember',
    lights: [
      { x: -232, y: 430, r: 130, rgb: '90,200,255', kind: 'pulse' },
      { x: 236, y: 510, r: 140, rgb: '210,110,255', kind: 'pulse' },
      { x: -128, y: 164, r: 100, rgb: FLAME, kind: 'flame' },
      { x: 150, y: 116, r: 90, rgb: FLAME, kind: 'flame' },
      { x: 0, y: 960, r: 260, rgb: '255,110,40', kind: 'pulse' },
    ],
    paint: paintCart,
  },
  grail: {
    id: 'grail',
    accent: '255,226,150',
    dust: 'glint',
    lights: [{ x: 0, y: 566, r: 200, rgb: '255,230,150', kind: 'pulse' }, ...both(122, 732, 90, FLAME, 'flame'), ...both(196, 884, 130, FLAME, 'flame')],
    paint: paintGrail,
  },
};

/** Order the attract screen shows them in. */
export const SCENE_ORDER = ['home', 'temple', 'boulder', 'souls', 'cart', 'grail'];
