// Small painting toolkit for the scene illustrations: soft light, terrain,
// foliage, masonry, statues. Everything is drawn from code (no image files),
// with a seeded random generator so each scene looks the same every time.

export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];
export type Rand = () => number;

const TAU = Math.PI * 2;

export function rng(seed: number): Rand {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Blend two #rrggbb colours. */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(lerp((pa >> sh) & 255, (pb >> sh) & 255, Math.min(1, Math.max(0, t))));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

export function vgrad(c: Ctx, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
}

export function hgrad(c: Ctx, x0: number, x1: number, stops: [number, string][]): CanvasGradient {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
}

export function poly(c: Ctx, pts: Pt[], close = true): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
}

/** Additive radial light. `rgb` is "r,g,b". */
export function glow(c: Ctx, x: number, y: number, r: number, rgb: string, a: number, sy = 1): void {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(x, y);
  c.scale(1, sy);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.3, `rgba(${rgb},${a * 0.48})`);
  g.addColorStop(0.65, `rgba(${rgb},${a * 0.13})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
}

/** Radial shadow that darkens instead of lighting. */
export function shade(c: Ctx, x: number, y: number, r: number, a: number, sy = 1): void {
  c.save();
  c.translate(x, y);
  c.scale(1, sy);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(0,0,0,${a})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
}

/** Horizontal band of mist that fades out above and below. */
export function mist(c: Ctx, half: number, y0: number, y1: number, rgb: string, a: number): void {
  c.fillStyle = vgrad(c, y0, y1, [
    [0, `rgba(${rgb},0)`],
    [0.5, `rgba(${rgb},${a})`],
    [1, `rgba(${rgb},0)`],
  ]);
  c.fillRect(-half, y0, half * 2, y1 - y0);
}

/** Fan of light shafts from a point. */
export function rays(c: Ctx, r: Rand, x: number, y: number, len: number, from: number, to: number, n: number, rgb: string, a: number): void {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, len);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  for (let i = 0; i < n; i++) {
    const m = lerp(from, to, (i + 0.2 + r() * 0.6) / n);
    const w = ((to - from) / n) * (0.12 + r() * 0.32);
    poly(c, [
      [x, y],
      [x + Math.cos(m - w) * len, y + Math.sin(m - w) * len],
      [x + Math.cos(m + w) * len, y + Math.sin(m + w) * len],
    ]);
    c.fill();
  }
  c.restore();
}

/** Midpoint-displaced ridge line from x0 to x1. */
export function ridge(r: Rand, x0: number, x1: number, y: number, amp: number, step = 7, rough = 0.52): Pt[] {
  const n = 2 ** Math.max(3, Math.ceil(Math.log2((x1 - x0) / step)));
  const h = new Array<number>(n + 1).fill(0);
  h[0] = (r() - 0.5) * amp;
  h[n] = (r() - 0.5) * amp;
  let a = amp;
  for (let s = n; s > 1; s /= 2) {
    for (let i = s / 2; i < n; i += s) h[i] = (h[i - s / 2] + h[i + s / 2]) / 2 + (r() - 0.5) * a;
    a *= rough;
  }
  return h.map((v, i): Pt => [x0 + ((x1 - x0) * i) / n, y + v]);
}

/** Fill the ground below a ridge line, with a thin lit edge. */
export function land(c: Ctx, pts: Pt[], bottom: number, fill: string | CanvasGradient, rim?: string, rimW = 1.5): void {
  poly(c, [...pts, [pts[pts.length - 1][0], bottom], [pts[0][0], bottom]]);
  c.fillStyle = fill;
  c.fill();
  if (rim) {
    c.strokeStyle = rim;
    c.lineWidth = rimW;
    c.lineJoin = 'round';
    poly(c, pts, false);
    c.stroke();
  }
}

/** Leafy tree tops: overlapping clumps of small leaves lit from the upper left. */
export function canopy(c: Ctx, r: Rand, x0: number, x1: number, y: number, size: number, dark: string, light: string, jitter = 0.5): void {
  for (let x = x0; x <= x1; x += size * 0.62) {
    const cx = x + (r() - 0.5) * size * 0.6;
    const cy = y + (r() - 0.5) * size * jitter;
    const R = size * (0.6 + r() * 0.45);
    c.fillStyle = dark;
    c.beginPath();
    c.ellipse(cx, cy + R * 0.2, R * 0.95, R * 0.8, 0, 0, TAU);
    c.fill();
    c.fillRect(cx - R * 0.95, cy + R * 0.2, R * 1.9, R * 1.4);
    const n = 46;
    for (let i = 0; i < n; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r()) * R;
      const lx = Math.cos(a) * d;
      const ly = Math.sin(a) * d * 0.85;
      const lit = 0.5 - (lx * 0.35 + ly * 0.95) / (R * 1.7);
      c.fillStyle = mix(dark, light, lit * lit * 1.25 + (r() - 0.5) * 0.16);
      c.beginPath();
      c.ellipse(cx + lx, cy + ly, R * (0.09 + r() * 0.07), R * 0.055, a + 0.6, 0, TAU);
      c.fill();
    }
  }
}

/** One palm or fern frond: a drooping spine with tapered leaflets. */
export function frond(c: Ctx, x: number, y: number, ang: number, len: number, droop: number, width: number, col: string, rim: string): void {
  const p = (t: number): Pt => [x + Math.cos(ang) * len * t, y + Math.sin(ang) * len * t + droop * t * t];
  const n = Math.max(12, Math.round(len / 7));
  const side = Math.cos(ang) >= 0 ? 1 : -1;
  for (const s of [-1, 1]) {
    c.fillStyle = s * side < 0 ? rim : col;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const [ax, ay] = p(t);
      const [bx, by] = p(Math.min(1, t + 0.02) + (t >= 0.98 ? 0.02 : 0));
      const tan = Math.atan2(by - ay, bx - ax);
      const L = width * Math.sin(Math.PI * (0.16 + 0.8 * t));
      const a = tan + s * lerp(1.15, 0.35, t);
      const ex = ax + Math.cos(a) * L;
      const ey = ay + Math.sin(a) * L + L * 0.22;
      const nx = Math.cos(tan) * width * 0.07;
      const ny = Math.sin(tan) * width * 0.07;
      c.beginPath();
      c.moveTo(ax - nx, ay - ny);
      c.quadraticCurveTo((ax + ex) / 2 - nx, (ay + ey) / 2 - ny - L * 0.08, ex, ey);
      c.quadraticCurveTo((ax + ex) / 2 + nx, (ay + ey) / 2 + ny, ax + nx, ay + ny);
      c.fill();
    }
  }
  c.strokeStyle = rim;
  c.lineWidth = Math.max(1, width * 0.045);
  c.beginPath();
  const m = p(0.5);
  const e = p(1);
  c.moveTo(x, y);
  c.quadraticCurveTo(2 * m[0] - (x + e[0]) / 2, 2 * m[1] - (y + e[1]) / 2, e[0], e[1]);
  c.stroke();
}

export function palm(c: Ctx, r: Rand, x: number, y: number, h: number, lean: number, col: string, rim: string): void {
  const tx = x + lean;
  const ty = y - h;
  const w = h * 0.045;
  c.fillStyle = hgrad(c, Math.min(x, tx) - w, Math.max(x, tx) + w, [
    [0, mix('#2a1a10', '#000000', 0.2)],
    [1, '#120b08'],
  ]);
  c.beginPath();
  c.moveTo(x - w, y);
  c.quadraticCurveTo(x - w * 0.6 + lean * 0.2, y - h * 0.55, tx - w * 0.45, ty);
  c.lineTo(tx + w * 0.45, ty);
  c.quadraticCurveTo(x + w * 0.9 + lean * 0.2, y - h * 0.55, x + w, y);
  c.fill();
  for (let i = 0; i < 11; i++) {
    const a = lerp(-Math.PI - 0.35, 0.35, (i + r() * 0.5) / 10.5);
    const len = h * (0.42 + r() * 0.16);
    frond(c, tx, ty, a, len, len * (0.42 + r() * 0.3), len * 0.2, col, rim);
  }
}

/** Fan of ferns growing from a point, for dark foreground framing. */
export function fern(c: Ctx, r: Rand, x: number, y: number, size: number, from: number, to: number, n: number, col: string, rim: string): void {
  for (let i = 0; i < n; i++) {
    const a = lerp(from, to, (i + r() * 0.7) / n);
    const len = size * (0.7 + r() * 0.45);
    frond(c, x + (r() - 0.5) * size * 0.2, y, a, len, len * (0.2 + r() * 0.3), len * 0.24, col, rim);
  }
}

/** Rows of cut stone inside the current clip: bevelled, varied, a little worn. */
export function masonry(c: Ctx, r: Rand, x: number, y: number, w: number, h: number, row: number, a = 1): void {
  c.save();
  c.globalAlpha *= a;
  for (let yy = y, k = 0; yy < y + h; yy += row, k++) {
    let xx = x - (k % 2) * row * 0.8 - r() * row * 0.3;
    while (xx < x + w) {
      const bw = row * (1.3 + r() * 1.1);
      const v = r();
      c.fillStyle = v > 0.5 ? `rgba(255,230,185,${(v - 0.5) * 0.2})` : `rgba(0,0,0,${(0.5 - v) * 0.36})`;
      c.fillRect(xx, yy, bw - 1, row - 1);
      c.fillStyle = 'rgba(255,235,200,0.13)';
      c.fillRect(xx, yy, bw - 1, Math.max(0.7, row * 0.07));
      c.fillStyle = 'rgba(0,0,0,0.42)';
      c.fillRect(xx, yy + row - Math.max(1, row * 0.09), bw, Math.max(1, row * 0.09));
      c.fillRect(xx + bw - Math.max(1, row * 0.07), yy, Math.max(1, row * 0.07), row);
      if (r() > 0.72) {
        c.strokeStyle = 'rgba(0,0,0,0.3)';
        c.lineWidth = 0.8;
        c.beginPath();
        const sx = xx + r() * bw;
        c.moveTo(sx, yy);
        c.lineTo(sx + (r() - 0.5) * row * 0.7, yy + row * 0.5);
        c.lineTo(sx + (r() - 0.5) * row * 0.9, yy + row * (0.7 + r() * 0.3));
        c.stroke();
      }
      xx += bw;
    }
  }
  c.restore();
}

/** Broken light and dark flakes that give rock its texture. */
export function facets(c: Ctx, r: Rand, n: number, at: (r: Rand) => Pt, size: number, light: string, dark: string, a: number): void {
  for (let i = 0; i < n; i++) {
    const [x, y] = at(r);
    const s = size * (0.35 + r());
    const lit = r() > 0.55;
    c.fillStyle = lit ? light : dark;
    c.globalAlpha = a * (0.3 + r() * 0.7);
    const a0 = r() * TAU;
    c.beginPath();
    for (let k = 0; k < 4; k++) {
      const an = a0 + (k / 4) * TAU + r() * 0.7;
      const d = s * (0.4 + r() * 0.6);
      const px = x + Math.cos(an) * d;
      const py = y + Math.sin(an) * d * 0.6;
      if (k) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.fill();
  }
  c.globalAlpha = 1;
}

/** Wall torch or standing brazier with a painted flame and its light. */
export function torch(c: Ctx, x: number, y: number, s: number, stand = false): void {
  glow(c, x, y - 12 * s, 120 * s, '255,140,40', 0.55);
  c.fillStyle = '#1b110a';
  if (stand) {
    c.fillRect(x - 2.5 * s, y, 5 * s, 46 * s);
    poly(c, [
      [x - 13 * s, y + 52 * s],
      [x - 4 * s, y + 38 * s],
      [x + 4 * s, y + 38 * s],
      [x + 13 * s, y + 52 * s],
    ]);
    c.fill();
  } else {
    c.fillRect(x - 2 * s, y, 4 * s, 24 * s);
  }
  poly(c, [
    [x - 11 * s, y - 4 * s],
    [x + 11 * s, y - 4 * s],
    [x + 6 * s, y + 7 * s],
    [x - 6 * s, y + 7 * s],
  ]);
  c.fillStyle = hgrad(c, x - 11 * s, x + 11 * s, [
    [0, '#c98d3c'],
    [0.5, '#6d431a'],
    [1, '#2a170a'],
  ]);
  c.fill();
  const flame = (w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x - w, y - 5 * s);
    c.bezierCurveTo(x - w * 1.5, y - h * 0.45, x - w * 0.1, y - h * 0.55, x + w * 0.15, y - h);
    c.bezierCurveTo(x + w * 0.3, y - h * 0.6, x + w * 1.6, y - h * 0.4, x + w, y - 5 * s);
    c.closePath();
    c.fill();
  };
  flame(9 * s, 40 * s, 'rgba(255,96,20,0.85)');
  flame(6.5 * s, 30 * s, 'rgba(255,170,50,0.95)');
  flame(3.6 * s, 19 * s, 'rgba(255,244,190,0.98)');
  glow(c, x, y - 14 * s, 34 * s, '255,210,120', 0.7);
}

/** Upright gem crystal with two lit faces and an inner glow. */
export function crystal(c: Ctx, x: number, y: number, h: number, ang: number, base: string, bright: string, rgb: string): void {
  const w = h * 0.17;
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  glow(c, 0, -h * 0.5, h * 0.85, rgb, 0.3);
  const faces: [Pt[], string, string][] = [
    [[[-w, 0], [-w * 0.95, -h * 0.76], [-w * 0.15, -h], [-w * 0.2, 0]], bright, base],
    [[[-w * 0.2, 0], [-w * 0.15, -h], [w * 0.45, -h * 0.82], [w * 0.4, 0]], '#ffffff', bright],
    [[[w * 0.4, 0], [w * 0.45, -h * 0.82], [w, -h * 0.62], [w * 0.9, 0]], base, '#0a0a1e'],
  ];
  for (const [pts, top, bot] of faces) {
    poly(c, pts);
    c.globalAlpha = 0.92;
    c.fillStyle = vgrad(c, -h, 0, [
      [0, top],
      [0.35, mix(base, bright.startsWith('#') ? bright : '#ffffff', 0.45)],
      [1, bot],
    ]);
    c.fill();
  }
  c.globalAlpha = 0.8;
  c.strokeStyle = '#ffffff';
  c.lineWidth = Math.max(0.6, h * 0.008);
  poly(c, [[-w * 0.95, -h * 0.76], [-w * 0.15, -h], [-w * 0.2, -h * 0.1]], false);
  c.stroke();
  c.restore();
}

/** A snake along a wavy line, with scales, a lit back and a head. */
export function snake(c: Ctx, r: Rand, x: number, y: number, len: number, w: number, ang: number, body: string, light: string, belly: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const waves = 1.1 + r() * 0.8;
  const amp = w * (1.5 + r() * 1.1);
  const ph = r() * TAU;
  const at = (t: number): Pt => [len * (t - 0.5), Math.sin(ph + t * waves * TAU) * amp * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.1)))];
  const seg = 64;
  const trace = (dx: number, dy: number, wf: (t: number) => number, col: string) => {
    c.strokeStyle = col;
    c.lineCap = 'round';
    for (let i = 0; i < seg; i++) {
      const t = i / seg;
      const a = at(t);
      const b = at((i + 1) / seg);
      c.lineWidth = wf(t);
      c.beginPath();
      c.moveTo(a[0] + dx, a[1] + dy);
      c.lineTo(b[0] + dx, b[1] + dy);
      c.stroke();
    }
  };
  const wd = (t: number) => w * (0.25 + 0.75 * Math.min(1, t * 2.4));
  trace(w * 0.25, w * 0.5, (t) => wd(t) * 1.1, 'rgba(0,0,0,0.45)');
  trace(0, 0, wd, body);
  trace(-w * 0.05, w * 0.22, (t) => wd(t) * 0.32, belly);
  trace(-w * 0.05, -w * 0.2, (t) => wd(t) * 0.3, light);
  for (let i = 5; i < seg - 3; i += 4) {
    const t = i / seg;
    const p = at(t);
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.beginPath();
    c.ellipse(p[0], p[1], wd(t) * 0.36, wd(t) * 0.24, 0, 0, TAU);
    c.fill();
  }
  const h = at(1);
  const q = at(0.96);
  c.translate(h[0], h[1]);
  c.rotate(Math.atan2(h[1] - q[1], h[0] - q[0]));
  c.fillStyle = body;
  c.beginPath();
  c.ellipse(w * 0.55, 0, w * 1.05, w * 0.68, 0, 0, TAU);
  c.fill();
  c.fillStyle = light;
  c.beginPath();
  c.ellipse(w * 0.45, -w * 0.18, w * 0.7, w * 0.25, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#ffe14a';
  c.beginPath();
  c.arc(w * 0.85, -w * 0.28, w * 0.17, 0, TAU);
  c.arc(w * 0.85, w * 0.28, w * 0.17, 0, TAU);
  c.fill();
  c.strokeStyle = '#c23a2c';
  c.lineWidth = w * 0.12;
  c.beginPath();
  c.moveTo(w * 1.55, 0);
  c.lineTo(w * 2.1, 0);
  c.lineTo(w * 2.4, -w * 0.25);
  c.moveTo(w * 2.1, 0);
  c.lineTo(w * 2.4, w * 0.25);
  c.stroke();
  c.restore();
}

/** Stone cobra guardian with a spread hood, lit from the side `lit` (-1/1). */
export function cobra(c: Ctx, x: number, base: number, h: number, lit: number, bright: string, dark: string, eye: string): void {
  c.save();
  c.translate(x, base);
  c.scale(h / 100, h / 100);
  const stone = hgrad(c, -34 * lit, 34 * lit, [
    [0, bright],
    [0.45, mix(bright, dark, 0.55)],
    [1, dark],
  ]);
  c.fillStyle = stone;
  // Plinth and coils.
  c.fillRect(-30, -10, 60, 10);
  c.fillRect(-26, -16, 52, 7);
  for (const [cy, rx] of [
    [-20, 24],
    [-28, 19],
  ]) {
    c.beginPath();
    c.ellipse(0, cy, rx, 7, 0, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.lineWidth = 1.2;
    c.stroke();
  }
  // Spread hood: narrow neck, wide shoulders, tapering up to the head.
  const hood = () => {
    c.beginPath();
    c.moveTo(-8, -30);
    c.bezierCurveTo(-9, -44, -31, -50, -31, -69);
    c.bezierCurveTo(-31, -84, -17, -90, -8, -97);
    c.lineTo(8, -97);
    c.bezierCurveTo(17, -90, 31, -84, 31, -69);
    c.bezierCurveTo(31, -50, 9, -44, 8, -30);
    c.closePath();
  };
  hood();
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.55)';
  c.lineWidth = 1.2;
  c.stroke();
  c.save();
  hood();
  c.clip();
  // Ribs fanning out from the spine, then the banded throat.
  c.strokeStyle = 'rgba(0,0,0,0.26)';
  c.lineWidth = 1;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const y = -46 - i * 5.2;
      c.beginPath();
      c.moveTo(s * 7, y);
      c.quadraticCurveTo(s * 20, y - 5, s * 33, y + 3);
      c.stroke();
    }
  }
  c.fillStyle = hgrad(c, -9 * lit, 9 * lit, [
    [0, bright],
    [1, mix(bright, dark, 0.7)],
  ]);
  c.beginPath();
  c.moveTo(-6, -28);
  c.quadraticCurveTo(-11, -62, -7, -92);
  c.lineTo(7, -92);
  c.quadraticCurveTo(11, -62, 6, -28);
  c.fill();
  c.fillStyle = 'rgba(0,0,0,0.36)';
  for (let i = 0; i < 13; i++) c.fillRect(-10, -32 - i * 4.4, 20, 1.3);
  shade(c, 0, -82, 20, 0.7, 0.7);
  c.restore();
  // Rim light down the lit edge.
  c.strokeStyle = 'rgba(235,255,245,0.5)';
  c.lineWidth = 1.1;
  c.beginPath();
  c.moveTo(-8 * lit, -31);
  c.bezierCurveTo(-9 * lit, -44, -30.4 * lit, -50, -30.4 * lit, -69);
  c.bezierCurveTo(-30.4 * lit, -84, -17 * lit, -90, -8 * lit, -97);
  c.stroke();
  // Wedge head leaning out over the hood, jaws open.
  c.fillStyle = 'rgba(0,0,0,0.75)';
  c.beginPath();
  c.moveTo(-8, -88);
  c.quadraticCurveTo(0, -72, 8, -88);
  c.fill();
  c.fillStyle = '#f4ffe8';
  poly(c, [[-5.6, -87], [-4.4, -80], [-3.4, -87]]);
  c.fill();
  poly(c, [[5.6, -87], [4.4, -80], [3.4, -87]]);
  c.fill();
  c.fillStyle = hgrad(c, -13 * lit, 13 * lit, [
    [0, mix(bright, '#ffffff', 0.35)],
    [0.5, bright],
    [1, mix(bright, dark, 0.75)],
  ]);
  c.beginPath();
  c.moveTo(-6, -108);
  c.quadraticCurveTo(0, -112, 6, -108);
  c.bezierCurveTo(14, -104, 15, -96, 10, -88);
  c.quadraticCurveTo(0, -83, -10, -88);
  c.bezierCurveTo(-15, -96, -14, -104, -6, -108);
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.6)';
  c.lineWidth = 1.2;
  c.stroke();
  // Brow ridges and nostrils.
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-11, -101);
  c.lineTo(-3.4, -96.4);
  c.moveTo(11, -101);
  c.lineTo(3.4, -96.4);
  c.stroke();
  c.fillStyle = 'rgba(0,0,0,0.6)';
  c.fillRect(-2.8, -90.5, 1.6, 1.6);
  c.fillRect(1.2, -90.5, 1.6, 1.6);
  c.restore();
  for (const s of [-1, 1]) {
    const ex = x + (s * 6.4 * h) / 100;
    const ey = base - (96 * h) / 100;
    glow(c, ex, ey, h * 0.1, eye, 0.9);
    c.fillStyle = `rgba(${eye},1)`;
    c.beginPath();
    c.ellipse(ex, ey, h * 0.024, h * 0.013, s * 0.45, 0, TAU);
    c.fill();
    c.fillStyle = 'rgba(0,20,8,0.9)';
    c.fillRect(ex - h * 0.003, ey - h * 0.012, h * 0.006, h * 0.024);
  }
}

/** Golden idol: a seated figure with a rayed headdress (our own design). */
export function idol(c: Ctx, x: number, base: number, h: number): void {
  c.save();
  c.translate(x, base);
  c.scale(h / 100, h / 100);
  const gold = hgrad(c, -30, 30, [
    [0, '#fff0b0'],
    [0.3, '#f0b840'],
    [0.7, '#a86a18'],
    [1, '#4e2c08'],
  ]);
  c.fillStyle = gold;
  c.strokeStyle = 'rgba(60,30,0,0.75)';
  c.lineWidth = 1.4;
  const part = (fn: () => void) => {
    c.beginPath();
    fn();
    c.fill();
    c.stroke();
  };
  // Rayed headdress.
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI + (Math.PI * i) / 8;
    part(() => {
      c.moveTo(Math.cos(a - 0.16) * 17, -72 + Math.sin(a - 0.16) * 17);
      c.lineTo(Math.cos(a) * 29, -72 + Math.sin(a) * 27);
      c.lineTo(Math.cos(a + 0.16) * 17, -72 + Math.sin(a + 0.16) * 17);
    });
  }
  part(() => c.arc(0, -72, 19, 0, TAU));
  part(() => c.roundRect(-13, -84, 26, 30, 9));
  // Folded legs, body, arms.
  part(() => c.roundRect(-30, -16, 60, 16, 7));
  part(() => c.roundRect(-16, -54, 32, 40, 8));
  part(() => c.ellipse(-18, -33, 6, 16, 0.25, 0, TAU));
  part(() => c.ellipse(18, -33, 6, 16, -0.25, 0, TAU));
  part(() => c.arc(0, -34, 7.5, 0, TAU));
  // Face.
  c.fillStyle = 'rgba(50,22,0,0.85)';
  c.beginPath();
  c.ellipse(-5.5, -71, 3.4, 2, -0.15, 0, TAU);
  c.ellipse(5.5, -71, 3.4, 2, 0.15, 0, TAU);
  c.fill();
  c.fillRect(-1.2, -70, 2.4, 6);
  c.fillRect(-5, -61, 10, 2.2);
  c.fillStyle = '#d32a20';
  c.beginPath();
  c.arc(0, -34, 4, 0, TAU);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.75)';
  c.beginPath();
  c.arc(-1.5, -35.6, 1.3, 0, TAU);
  c.fill();
  c.restore();
}

/** Heap of coins and gems with a rounded top. */
export function treasure(c: Ctx, r: Rand, x: number, y: number, w: number, h: number): void {
  shade(c, x, y, w * 0.75, 0.6, 0.3);
  const n = Math.round(w * 2.6);
  for (let i = 0; i < n; i++) {
    const u = (r() - 0.5) * 2;
    const top = h * Math.max(0, 1 - Math.abs(u) ** 1.7);
    const d = i / n;
    const px = x + (u * w) / 2;
    const py = y - top * (1 - d) * (0.85 + r() * 0.15) + d * 3;
    const s = 3.2 + r() * 1.8;
    c.fillStyle = mix('#6a3c08', '#ffdc6a', 0.25 + r() * 0.75 - (u > 0 ? u * 0.35 : 0));
    c.beginPath();
    c.ellipse(px, py, s, s * (0.35 + r() * 0.45), (r() - 0.5) * 1.2, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(70,36,0,0.55)';
    c.lineWidth = 0.7;
    c.stroke();
  }
  for (let i = 0; i < w / 16; i++) {
    const u = (r() - 0.5) * 1.3;
    const px = x + (u * w) / 2;
    const py = y - h * Math.max(0, 1 - Math.abs(u) ** 1.7) * r() * 0.8;
    const col = ['#e23a3a', '#2fbf7f', '#3f8cff', '#c05aff'][Math.floor(r() * 4)];
    c.fillStyle = col;
    poly(c, [[px - 4, py], [px, py - 5], [px + 4, py], [px, py + 4]]);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)';
    c.fillRect(px - 1.5, py - 2.5, 1.6, 1.6);
  }
  for (let i = 0; i < 5; i++) glow(c, x + (r() - 0.5) * w * 0.8, y - h * r() * 0.8, 9, '255,240,180', 0.9);
}

/** Film-like grain and a soft vignette to pull a painting together. */
export function finish(c: Ctx, r: Rand, half: number, h: number, vignette: number): void {
  for (let i = 0; i < half * 3.2; i++) {
    c.fillStyle = r() > 0.5 ? 'rgba(255,240,210,0.045)' : 'rgba(0,0,0,0.07)';
    const s = 0.8 + r() * 1.8;
    c.fillRect(-half + r() * half * 2, r() * h, s, s);
  }
  const g = c.createRadialGradient(0, h * 0.46, h * 0.22, 0, h * 0.5, Math.max(h * 0.68, half * 1.15));
  g.addColorStop(0, 'rgba(0,0,0,0)');
  // Wide views sit behind dark panels already, so go easier on the corners.
  g.addColorStop(1, `rgba(0,0,0,${half > 420 ? vignette * 0.7 : vignette})`);
  c.fillStyle = g;
  c.fillRect(-half, 0, half * 2, h);
}
