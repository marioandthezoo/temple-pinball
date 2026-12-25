// 128×32 dot-matrix display: a 5×7 font, a tiny idol sprite and the
// glowing-dot presentation drawn through a pre-rendered grille.
import type { Game } from './game';
import { fmt } from './game';

export const DMD_W = 128;
export const DMD_H = 32;

const FONT: Record<string, number[]> = {
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  '3': [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  A: [0x0e, 0x11, 0x11, 0x11, 0x1f, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x11, 0x19, 0x15, 0x13, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0a],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x11, 0x0a, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  ',': [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  '.': [0, 0, 0, 0, 0, 0x0c, 0x0c],
  '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  ':': [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  '-': [0, 0, 0, 0x1f, 0, 0, 0],
  '?': [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  '/': [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  '+': [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
};

// 15×16 golden idol, used on the attract screen.
const IDOL = [
  '.....#####.....',
  '...##+++++##...',
  '..#+++++++++#..',
  '.#++#######++#.',
  '.#+#.......#+#.',
  '#++#.##.##.#++#',
  '#++#.......#++#',
  '#+++#.###.#+++#',
  '.#+++#...#+++#.',
  '..#+++###+++#..',
  '..#++#+++#++#..',
  '...#+#+#+#+#...',
  '....#+++++#....',
  '...#+++++++#...',
  '..#+++++++++#..',
  '..###########..',
];

export class Dmd {
  readonly buf = new Float32Array(DMD_W * DMD_H);
  private img: ImageData;
  private small: HTMLCanvasElement;
  private sctx: CanvasRenderingContext2D;
  private grille: HTMLCanvasElement | null = null;
  private grilleKey = '';

  constructor() {
    this.small = document.createElement('canvas');
    this.small.width = DMD_W;
    this.small.height = DMD_H;
    this.sctx = this.small.getContext('2d')!;
    this.img = this.sctx.createImageData(DMD_W, DMD_H);
  }

  clear(): void {
    this.buf.fill(0);
  }

  set(x: number, y: number, v: number): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= DMD_W || y >= DMD_H) return;
    const i = y * DMD_W + x;
    if (v > this.buf[i]) this.buf[i] = v;
  }

  textWidth(s: string, scale = 1): number {
    return s.length * 6 * scale - scale;
  }

  text(s: string, x: number, y: number, scale = 1, v = 1): void {
    // Dark outline first, so text stays readable over the animations.
    const w = this.textWidth(s, scale);
    for (let yy = Math.max(0, y - 1); yy <= Math.min(DMD_H - 1, y + 7 * scale); yy++) {
      const x0 = Math.max(0, Math.round(x) - 2);
      this.buf.fill(0, yy * DMD_W + x0, yy * DMD_W + Math.max(x0, Math.min(DMD_W, Math.round(x) + w + 2)));
    }
    let cx = x;
    for (const ch of s.toUpperCase()) {
      const g = FONT[ch] ?? FONT['?'];
      for (let row = 0; row < 7; row++) {
        const bits = g[row];
        for (let col = 0; col < 5; col++) {
          if (bits & (0x10 >> col)) {
            for (let sy = 0; sy < scale; sy++)
              for (let sx = 0; sx < scale; sx++) this.set(cx + col * scale + sx, y + row * scale + sy, v);
          }
        }
      }
      cx += 6 * scale;
    }
  }

  center(s: string, y: number, scale = 1, v = 1): void {
    this.text(s, Math.floor((DMD_W - this.textWidth(s, scale)) / 2), y, scale, v);
  }

  /** Largest scale that fits, centred. */
  fit(s: string, y: number, maxScale = 2, v = 1): number {
    const scale = this.textWidth(s, maxScale) <= DMD_W ? maxScale : 1;
    this.center(s, y, scale, v);
    return scale;
  }

  idol(x: number, y: number, v = 1): void {
    IDOL.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        const c = row[rx];
        if (c === '#') this.set(x + rx, y + ry, v);
        else if (c === '+') this.set(x + rx, y + ry, v * 0.45);
      }
    });
  }

  /** Dim moving picture behind the score, one per adventure. */
  private scene(id: string, t: number, v: number): void {
    const line = (x0: number, y0: number, x1: number, y1: number, a = v) => {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, a);
    };
    if (id === 'temple') {
      // Torchlit columns.
      for (let i = 0; i < 8; i++) {
        const x = 3 + i * 17;
        for (const dx of [0, 1, 4, 5]) line(x + dx, 4, x + dx, 31, v * 0.7);
        line(x - 2, 3, x + 7, 3);
        const f = Math.sin(t * 9 + i * 2) > 0 ? 1 : 0;
        if (i < 7) {
          line(x + 11, 10 - f, x + 11, 14, v * 2.4);
          this.set(x + 10, 13, v * 1.8);
          this.set(x + 12, 12 + f, v * 1.8);
          line(x + 11, 15, x + 11, 19, v);
        }
      }
    } else if (id === 'boulder') {
      const x = ((t * 42) % 176) - 24;
      for (let a = 0; a < 48; a++) {
        const an = (a / 48) * Math.PI * 2;
        this.set(x + Math.cos(an) * 13, 17 + Math.sin(an) * 13, v * 2);
      }
      for (let k = 0; k < 5; k++) {
        const an = (x / 13) + (k * Math.PI * 2) / 5;
        line(x + Math.cos(an) * 5, 17 + Math.sin(an) * 5, x + Math.cos(an + 0.5) * 10, 17 + Math.sin(an + 0.5) * 10, v * 1.3);
      }
      line(0, 31, DMD_W - 1, 31);
      for (let k = 0; k < 7; k++) this.set(x - 16 - k * 4, 30 - ((k * 5 + Math.floor(t * 12)) % 6), v);
    } else if (id === 'souls') {
      for (const [y, dir, sp] of [
        [9, 1, 24],
        [23, -1, 31],
      ]) {
        const span = DMD_W + 60;
        const head = (((t * sp) % span) - 10) * dir + (dir < 0 ? DMD_W : 0);
        for (let i = 0; i < 46; i++) {
          const x = head - i * dir;
          const yy = y + Math.sin(x * 0.22 + t * 3 * dir) * 4;
          this.set(x, yy, v * 2 * (1 - i / 60));
          if (i < 40) this.set(x, yy + 1, v * (i % 4 ? 1.4 : 0.4));
          if (i < 4) this.set(x, yy - 1, v * 2.4);
        }
      }
    } else if (id === 'cart') {
      const rail = (x: number) => 25 + Math.sin(x * 0.055 + t * 1.6) * 5;
      for (let x = 0; x < DMD_W; x++) {
        this.set(x, rail(x), v * 1.6);
        if ((x + Math.floor(t * 40)) % 6 === 0) line(x, rail(x) + 1, x, rail(x) + 3, v);
      }
      const cx = 30 + Math.sin(t * 0.9) * 14;
      const cy = rail(cx) - 2;
      for (let y = 0; y < 6; y++) line(cx - 6 + y * 0.3, cy - y, cx + 6 - y * 0.3, cy - y, v * 2.2);
      for (let k = 0; k < 6; k++) this.set(cx - 9 - k * 3, cy + 1 - ((k * 3 + Math.floor(t * 20)) % 5), v * 1.6);
    } else {
      // Turning sunburst: final adventure and multiball.
      for (let k = 0; k < 14; k++) {
        const a = t * 0.7 + (k * Math.PI * 2) / 14;
        line(64 + Math.cos(a) * 12, 16 + Math.sin(a) * 6, 64 + Math.cos(a) * 80, 16 + Math.sin(a) * 40, v * (k % 2 ? 1.5 : 0.8));
      }
    }
  }

  /** Compose the frame for the current game state. */
  compose(g: Game, t: number, still: boolean, touch: boolean): void {
    this.clear();
    const live = g.mode?.def.id ?? (g.multiball ? 'multiball' : '');
    if (live && g.phase === 'play') this.scene(live, still ? 3 : t, 0.2);
    const msg = g.messages[0];
    if (msg) {
      const blink = !still && msg.big && Math.floor(t * 6) % 2 === 0 ? 0.75 : 1;
      if (msg.bottom) {
        const sc = this.textWidth(msg.top, 2) <= DMD_W && msg.big ? 2 : 1;
        this.center(msg.top, sc === 2 ? 3 : 6, sc, blink);
        this.center(msg.bottom, sc === 2 ? 21 : 19, 1, 0.9);
      } else {
        this.fit(msg.top, 9, 2, blink);
      }
      this.border(still ? 0 : t);
      return;
    }
    if (g.phase === 'attract') {
      this.attract(g, t, touch);
      return;
    }
    if (g.phase === 'bonus' && g.bonus) {
      const bn = g.bonus;
      if (bn.i < bn.lines.length) {
        const [name, v] = bn.lines[Math.min(bn.i, bn.lines.length - 1)];
        this.center('BONUS', 2, 1, 0.7);
        this.center(name, 11, 1);
        this.center(fmt(v), 21, 1);
      } else if (bn.i === bn.lines.length) {
        this.center(`X ${g.bonusX}`, 4, 2);
        this.center('MULTIPLIER', 22, 1, 0.8);
      } else {
        this.center('TOTAL BONUS', 3, 1, 0.8);
        this.fit(fmt(bn.total), 14, 2);
      }
      return;
    }
    if (g.phase === 'over') {
      this.center('GAME OVER', 4, 1);
      this.fit(fmt(g.score), 14, 2);
      return;
    }
    // Normal play: score big, status line small.
    const s = fmt(g.score);
    this.fit(s, 2, 2);
    let status = `BALL ${g.ballNum}`;
    if (g.bonusX > 1) status += `  ${g.bonusX}X`;
    if (g.extraBalls) status += '  EB';
    if (g.mode) {
      const left = Math.max(0, Math.ceil(g.mode.time));
      status = `${g.mode.def.name} ${left}`;
      if (this.textWidth(status) > DMD_W) status = `${g.mode.def.name.split(' ').pop()} ${left}`;
    } else if (g.multiball) {
      status = `JACKPOT ${fmt(g.jackpot)}`;
    } else if (g.ballToLaunch() && g.ballNum >= 1) {
      status = Math.floor(t * 2) % 2 ? `BALL ${g.ballNum}` : 'LAUNCH!';
    }
    this.center(status, 23, 1, 0.85);
    if (g.tilted) this.center('TILT', 23, 1, still || Math.floor(t * 4) % 2 ? 1 : 0.3);
  }

  private border(t: number): void {
    const n = 2 * (DMD_W + DMD_H);
    const off = Math.floor(t * 40);
    for (let i = 0; i < n; i += 4) {
      const k = (i + off) % n;
      let x: number;
      let y: number;
      if (k < DMD_W) [x, y] = [k, 0];
      else if (k < DMD_W + DMD_H) [x, y] = [DMD_W - 1, k - DMD_W];
      else if (k < 2 * DMD_W + DMD_H) [x, y] = [DMD_W - 1 - (k - DMD_W - DMD_H), DMD_H - 1];
      else [x, y] = [0, DMD_H - 1 - (k - 2 * DMD_W - DMD_H)];
      this.set(x, y, 0.6);
    }
  }

  private attract(g: Game, t: number, touch: boolean): void {
    const scene = Math.floor(t / 4) % 4;
    if (scene === 0) {
      this.idol(4, 8, 1);
      this.idol(109, 8, 1);
      this.center('TEMPLE OF THE', 4, 1);
      this.center('GOLDEN IDOL', 15, 1);
      this.center('PINBALL', 24, 1, 0.6);
    } else if (scene === 1) {
      const on = Math.floor(t * 2) % 2 ? 1 : 0.35;
      this.center(touch ? 'TAP START' : 'PRESS ENTER', 6, 1, on);
      this.center(touch ? 'TO PLAY' : 'TO START', 18, 1, on);
    } else if (scene === 2) {
      this.center('HIGH SCORES', 1, 1, 0.8);
      g.highScores.slice(0, 3).forEach((s, i) => this.center(`${i + 1}. ${fmt(s)}`, 10 + i * 8, 1));
    } else {
      if (g.lastScore) {
        this.center('LAST GAME', 4, 1, 0.8);
        this.fit(fmt(g.lastScore), 14, 2);
      } else {
        this.center('FORTUNE AND', 6, 1);
        this.center('GLORY AWAITS', 17, 1);
      }
    }
  }

  /** Draw the dot display into a target rectangle (device pixels). */
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    const d = this.img.data;
    for (let i = 0; i < this.buf.length; i++) {
      const v = this.buf[i];
      const o = i * 4;
      // Amber plasma: lit dots hot orange, unlit faint.
      d[o] = 40 + v * 215;
      d[o + 1] = 14 + v * 120;
      d[o + 2] = 6 + v * 24;
      d[o + 3] = 255;
    }
    this.sctx.putImageData(this.img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.small, x, y, w, h);
    ctx.restore();
    ctx.drawImage(this.getGrille(w, h), x, y);
  }

  private getGrille(w: number, h: number): HTMLCanvasElement {
    const key = `${Math.round(w)}x${Math.round(h)}`;
    if (this.grille && this.grilleKey === key) return this.grille;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    const g = c.getContext('2d')!;
    g.fillStyle = '#080402';
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-out';
    const px = c.width / DMD_W;
    const py = c.height / DMD_H;
    const r = Math.min(px, py) * 0.42;
    for (let yy = 0; yy < DMD_H; yy++) {
      for (let xx = 0; xx < DMD_W; xx++) {
        g.beginPath();
        g.arc((xx + 0.5) * px, (yy + 0.5) * py, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    this.grille = c;
    this.grilleKey = key;
    return c;
  }
}
