// Canvas renderer: cached playfield art, dynamic inserts/toys, chrome balls,
// the mine-cart ramp overlay, the DMD panel and the touch flipper buttons.
import type { Game } from './game';
import { MODES } from './game';
import type { Ball, Flipper } from './physics';
import { Dmd } from './dmd';
import {
  ARC,
  BOULDER_Y,
  BUMPERS,
  DROPS,
  LANE_GUIDES,
  PLUNGER,
  RAMP_AXIS,
  ROLLOVERS,
  SCOOP,
  SHOOTER_X,
  SLING_L,
  SLING_R,
  SPINNER,
  STANDUPS,
  TABLE_H,
  TABLE_W,
  TOP_LANES,
  wallPolylines,
} from './table';

export const PANEL_H = 160;
export const LOGICAL_W = TABLE_W;
export const LOGICAL_H = PANEL_H + TABLE_H;

type Ctx = CanvasRenderingContext2D;

const GOLD = '#d9a441';
const SERIF = 'Georgia, "Times New Roman", serif';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface TouchState {
  enabled: boolean;
  left: boolean;
  right: boolean;
}

export class Renderer {
  private ctx: Ctx;
  dpr = 1;
  scale = 1;
  ox = 0;
  oy = 0;
  vw = 0;
  vh = 0;
  private base: HTMLCanvasElement | null = null;
  private overlay: HTMLCanvasElement | null = null;
  private glows = new Map<string, HTMLCanvasElement>();
  private dmd = new Dmd();

  constructor(
    private canvas: HTMLCanvasElement,
    private game: Game,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  resize(): void {
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(this.vw * this.dpr);
    this.canvas.height = Math.round(this.vh * this.dpr);
    this.canvas.style.width = `${this.vw}px`;
    this.canvas.style.height = `${this.vh}px`;
    this.scale = Math.min(this.vw / LOGICAL_W, this.vh / LOGICAL_H);
    this.ox = (this.vw - LOGICAL_W * this.scale) / 2;
    this.oy = Math.max(0, (this.vh - LOGICAL_H * this.scale) / 2);
    this.base = this.layer((c) => this.drawBase(c));
    this.overlay = this.layer((c) => this.drawOverlay(c));
  }

  /** Map a screen point to table coordinates. */
  toTable(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.ox) / this.scale, y: (y - this.oy) / this.scale - PANEL_H };
  }

  private layer(fn: (c: Ctx) => void): HTMLCanvasElement {
    const c = document.createElement('canvas');
    const k = this.scale * this.dpr;
    c.width = Math.ceil(TABLE_W * k);
    c.height = Math.ceil(TABLE_H * k);
    const g = c.getContext('2d')!;
    g.setTransform(k, 0, 0, k, 0, 0);
    fn(g);
    return c;
  }

  // ---------- static art ----------

  private playfieldPath(c: Ctx): void {
    c.beginPath();
    c.moveTo(20, TABLE_H);
    c.lineTo(20, ARC.cy);
    c.arc(ARC.cx, ARC.cy, ARC.r, Math.PI, Math.PI * 2);
    c.lineTo(580, TABLE_H);
    c.closePath();
  }

  private drawBase(c: Ctx): void {
    // Cabinet wood around the playfield.
    const wood = c.createLinearGradient(0, 0, TABLE_W, 0);
    wood.addColorStop(0, '#24140a');
    wood.addColorStop(0.5, '#3b2414');
    wood.addColorStop(1, '#24140a');
    c.fillStyle = wood;
    c.fillRect(0, 0, TABLE_W, TABLE_H);

    c.save();
    this.playfieldPath(c);
    c.clip();
    const bg = c.createLinearGradient(0, 0, 0, TABLE_H);
    bg.addColorStop(0, '#3d2c17');
    bg.addColorStop(0.5, '#4a3519');
    bg.addColorStop(1, '#2a1d0e');
    c.fillStyle = bg;
    c.fillRect(0, 0, TABLE_W, TABLE_H);

    // Temple stone blocks.
    const r = rng(7);
    for (let y = 0; y < TABLE_H; y += 36) {
      let x = (Math.floor(y / 36) % 2) * -35;
      while (x < TABLE_W) {
        const w = 55 + r() * 45;
        const shade = r();
        c.fillStyle = `rgba(${shade > 0.5 ? '255,225,170' : '20,10,0'},${0.03 + r() * 0.06})`;
        c.fillRect(x + 1.5, y + 1.5, w - 3, 33);
        c.strokeStyle = 'rgba(0,0,0,0.28)';
        c.lineWidth = 1.5;
        c.strokeRect(x + 1.5, y + 1.5, w - 3, 33);
        // Weathering specks.
        for (let k = 0; k < 4; k++) {
          c.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.1})`;
          c.fillRect(x + r() * w, y + r() * 34, 1 + r() * 3, 1 + r() * 2);
        }
        x += w;
      }
    }

    // Carved glyph border just inside the arc.
    c.save();
    c.strokeStyle = 'rgba(217,164,65,0.22)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(ARC.cx, ARC.cy, ARC.r - 16, Math.PI, Math.PI * 2);
    c.stroke();
    for (let i = 0; i <= 30; i++) {
      const a = Math.PI + (Math.PI * i) / 30;
      const x0 = ARC.cx + Math.cos(a) * (ARC.r - 16);
      const y0 = ARC.cy + Math.sin(a) * (ARC.r - 16);
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(ARC.cx + Math.cos(a) * (ARC.r - 26), ARC.cy + Math.sin(a) * (ARC.r - 26));
      c.stroke();
    }
    c.restore();

    this.drawMap(c);
    this.drawSunStone(c);
    this.drawVines(c);

    // Shooter lane floor.
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.fillRect(SHOOTER_X, 340, 40, TABLE_H);

    // Lane markings for in/outlanes.
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.fillRect(24, 800, 30, 300);
    c.fillRect(506, 800, 30, 300);

    // Labels.
    this.label(c, 'SNAKE PIT', 280, 590, 11, 0);
    this.label(c, 'H · A · T', 112, 742, 10, -0.75);
    this.label(c, 'IDOL', SCOOP.x, SCOOP.y + 32, 11, 0);
    this.label(c, 'MINE CART', 436, 610, 11, Math.atan2(RAMP_AXIS.dy, RAMP_AXIS.dx) + Math.PI);
    this.label(c, 'LEFT ORBIT', 41, 470, 9, -Math.PI / 2);
    this.label(c, 'RIGHT ORBIT', 519, 470, 9, Math.PI / 2);
    this.label(c, 'KICKBACK', 39, 990, 8, -Math.PI / 2);
    c.restore();

    // Walls: carved stone with a lit top edge.
    for (const line of wallPolylines()) {
      this.stroke(c, line, 'rgba(0,0,0,0.5)', 12, 3, 4);
      this.stroke(c, line, '#6f5a3e', 9);
      this.stroke(c, line, '#a58a5f', 3, -1, -1);
    }
    // Arc rail highlight (steel wireform look).
    c.strokeStyle = 'rgba(220,220,220,0.35)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(ARC.cx, ARC.cy, ARC.r - 3, Math.PI, Math.PI * 2);
    c.stroke();
  }

  private stroke(c: Ctx, pts: [number, number][], color: string, width: number, dx = 0, dy = 0): void {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x + dx, y + dy) : c.moveTo(x + dx, y + dy)));
    c.stroke();
  }

  private label(c: Ctx, text: string, x: number, y: number, size: number, angle: number): void {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.font = `bold ${size}px ${SERIF}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillText(text, 1, 1);
    c.fillStyle = 'rgba(232,196,120,0.85)';
    c.fillText(text, 0, 0);
    c.restore();
  }

  /** Parchment explorer's map under the pop bumpers. */
  private drawMap(c: Ctx): void {
    c.save();
    c.translate(270, 312);
    c.rotate(-0.04);
    const g = c.createRadialGradient(0, 0, 20, 0, 0, 170);
    g.addColorStop(0, 'rgba(226,196,138,0.30)');
    g.addColorStop(1, 'rgba(226,196,138,0.06)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-140, -95);
    for (let i = 0; i <= 10; i++) c.lineTo(-140 + i * 28, -95 + (i % 2 ? 4 : -3));
    c.lineTo(140, 95);
    for (let i = 10; i >= 0; i--) c.lineTo(-140 + i * 28, 95 + (i % 2 ? -4 : 3));
    c.closePath();
    c.fill();
    // Coastlines.
    c.strokeStyle = 'rgba(90,60,25,0.45)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-130, -40);
    c.bezierCurveTo(-90, -70, -40, -20, -20, -60);
    c.bezierCurveTo(10, -90, 60, -50, 120, -70);
    c.moveTo(-120, 60);
    c.bezierCurveTo(-60, 30, -20, 80, 30, 50);
    c.bezierCurveTo(70, 30, 100, 70, 130, 40);
    c.stroke();
    // Red travel route.
    c.strokeStyle = 'rgba(190,30,25,0.8)';
    c.lineWidth = 3;
    c.setLineDash([7, 6]);
    c.beginPath();
    c.moveTo(-115, 70);
    c.bezierCurveTo(-60, -10, 10, 60, 40, -10);
    c.bezierCurveTo(60, -50, 95, -30, 112, -75);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = 'rgba(190,30,25,0.9)';
    c.beginPath();
    c.arc(-115, 70, 4, 0, Math.PI * 2);
    c.fill();
    c.font = `bold 18px ${SERIF}`;
    c.fillText('✕', 104, -68);
    // Compass rose.
    c.translate(-100, -60);
    c.strokeStyle = 'rgba(90,60,25,0.6)';
    c.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      const len = i % 2 ? 9 : 16;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      c.stroke();
    }
    c.restore();
  }

  /** Golden sun-stone medallion with the idol's face between the slings. */
  private drawSunStone(c: Ctx): void {
    const cx = 280;
    const cy = 765;
    c.save();
    c.translate(cx, cy);
    const g = c.createRadialGradient(-20, -30, 10, 0, 0, 110);
    g.addColorStop(0, 'rgba(240,190,80,0.55)');
    g.addColorStop(0.7, 'rgba(160,105,30,0.45)');
    g.addColorStop(1, 'rgba(90,55,15,0.2)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 105, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(60,35,10,0.6)';
    for (const rr of [104, 86, 58]) {
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, rr, 0, Math.PI * 2);
      c.stroke();
    }
    // Glyph ring.
    for (let i = 0; i < 20; i++) {
      c.save();
      c.rotate((Math.PI * 2 * i) / 20);
      c.fillStyle = 'rgba(60,35,10,0.55)';
      c.fillRect(-4, -84, 8, 10);
      c.fillRect(-1.5, -98, 3, 9);
      c.restore();
    }
    // Rays.
    for (let i = 0; i < 8; i++) {
      c.save();
      c.rotate((Math.PI * 2 * i) / 8 + Math.PI / 8);
      c.fillStyle = 'rgba(250,210,110,0.35)';
      c.beginPath();
      c.moveTo(-10, -58);
      c.lineTo(0, -74);
      c.lineTo(10, -58);
      c.fill();
      c.restore();
    }
    // Idol face.
    c.fillStyle = 'rgba(70,40,10,0.65)';
    c.beginPath();
    c.ellipse(-20, -10, 11, 6, -0.2, 0, Math.PI * 2);
    c.ellipse(20, -10, 11, 6, 0.2, 0, Math.PI * 2);
    c.fill();
    c.fillRect(-4, -6, 8, 22);
    c.fillRect(-18, 24, 36, 7);
    c.restore();
  }

  private drawVines(c: Ctx): void {
    const r = rng(42);
    const leaf = (x: number, y: number, a: number, s: number) => {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      const g = c.createLinearGradient(0, -s, 0, s);
      g.addColorStop(0, 'rgba(70,130,50,0.75)');
      g.addColorStop(1, 'rgba(25,70,25,0.75)');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(0, 0, s, s * 0.38, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(15,40,10,0.6)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-s, 0);
      c.lineTo(s, 0);
      c.stroke();
      c.restore();
    };
    for (const [sx, dir] of [
      [72, 1],
      [488, -1],
    ] as const) {
      c.strokeStyle = 'rgba(40,80,30,0.8)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(sx, 650);
      c.bezierCurveTo(sx + dir * 30, 690, sx - dir * 6, 740, sx + dir * 20, 790);
      c.stroke();
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        leaf(sx + dir * (10 + r() * 16), 655 + t * 130, dir * (0.6 + r()), 9 + r() * 6);
      }
    }
  }

  private drawOverlay(c: Ctx): void {
    // Mine-cart ramp: shadow, sleepers, steel rails.
    const pts = this.game.rampPath.pts;
    const off = (d: number) =>
      pts.map(([x, y], i): [number, number] => {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l = Math.hypot(dx, dy) || 1;
        return [x + (-dy / l) * d, y + (dx / l) * d];
      });
    this.stroke(c, pts, 'rgba(0,0,0,0.35)', 44, 10, 14);
    this.stroke(c, pts, 'rgba(120,80,40,0.35)', 40);
    for (let i = 2; i < pts.length - 1; i += 5) {
      const [x, y] = pts[i];
      const [nx, ny] = pts[i + 1];
      const a = Math.atan2(ny - y, nx - x);
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.fillStyle = '#5b3a1d';
      c.fillRect(-3, -21, 6, 42);
      c.fillStyle = 'rgba(255,220,160,0.15)';
      c.fillRect(-3, -21, 2, 42);
      c.restore();
    }
    for (const d of [-14, 14]) {
      const rail = off(d);
      this.stroke(c, rail, '#3d3d3d', 5);
      this.stroke(c, rail, '#d8d8d8', 2.5, -0.6, -0.6);
    }
    // Ramp mouth plate.
    c.save();
    c.translate(RAMP_AXIS.mx + RAMP_AXIS.dx * 96, RAMP_AXIS.my + RAMP_AXIS.dy * 96);
    c.rotate(Math.atan2(RAMP_AXIS.dy, RAMP_AXIS.dx) + Math.PI / 2);
    c.fillStyle = '#8a8f96';
    c.fillRect(-24, -6, 48, 12);
    c.fillStyle = '#c9ced4';
    c.fillRect(-24, -6, 48, 3);
    c.restore();

    // Apron.
    const apron = (pts2: [number, number][], text: string, tx: number) => {
      c.beginPath();
      pts2.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      const g = c.createLinearGradient(0, 1020, 0, TABLE_H);
      g.addColorStop(0, '#2a241e');
      g.addColorStop(1, '#14100c');
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = GOLD;
      c.lineWidth = 2;
      c.stroke();
      c.font = `bold 13px ${SERIF}`;
      c.fillStyle = GOLD;
      c.textAlign = 'center';
      c.fillText(text, tx, 1078);
    };
    apron(
      [
        [16, 1030],
        [150, 1030],
        [232, 1076],
        [232, 1100],
        [16, 1100],
      ],
      'TEMPLE OF THE',
      110,
    );
    apron(
      [
        [544, 1030],
        [410, 1030],
        [328, 1076],
        [328, 1100],
        [544, 1100],
      ],
      'GOLDEN IDOL',
      450,
    );
    // Plunger housing.
    c.fillStyle = '#16110c';
    c.fillRect(SHOOTER_X + 2, PLUNGER.top + 12, 36, TABLE_H - PLUNGER.top);
  }

  // ---------- dynamic ----------

  private glow(color: string): HTMLCanvasElement {
    let g = this.glows.get(color);
    if (g) return g;
    g = document.createElement('canvas');
    g.width = g.height = 64;
    const c = g.getContext('2d')!;
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, color.replace(/[\d.]+\)$/, '0.45)'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
    this.glows.set(color, g);
    return g;
  }

  private drawGlow(c: Ctx, x: number, y: number, r: number, color: string, a: number): void {
    if (a <= 0.01) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, a);
    c.drawImage(this.glow(color), x - r, y - r, r * 2, r * 2);
    c.restore();
  }

  /** Round insert light. `on` is 0..1. */
  private insert(c: Ctx, x: number, y: number, r: number, rgb: string, on: number, text?: string): void {
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    const lit = 0.18 + 0.82 * on;
    g.addColorStop(0, `rgba(${rgb},${0.35 + lit * 0.65})`);
    g.addColorStop(1, `rgba(${rgb},${0.15 + lit * 0.5})`);
    c.fillStyle = on > 0.05 ? g : `rgba(${rgb},0.22)`;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.5)';
    c.lineWidth = 1.5;
    c.stroke();
    if (on > 0.05) {
      c.fillStyle = `rgba(255,255,255,${0.5 * on})`;
      c.beginPath();
      c.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, Math.PI * 2);
      c.fill();
      this.drawGlow(c, x, y, r * 3.2, `rgba(${rgb},0.9)`, on * 0.8);
    }
    if (text) {
      c.font = `bold ${Math.round(r * 1.1)}px ${SERIF}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = on > 0.05 ? 'rgba(40,20,0,0.9)' : 'rgba(255,230,180,0.5)';
      c.fillText(text, x, y + 1);
    }
  }

  private arrow(c: Ctx, x: number, y: number, angle: number, rgb: string, on: number): void {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.beginPath();
    c.moveTo(18, 0);
    c.lineTo(-10, -12);
    c.lineTo(-4, 0);
    c.lineTo(-10, 12);
    c.closePath();
    c.fillStyle = on > 0.05 ? `rgba(${rgb},${0.4 + on * 0.6})` : `rgba(${rgb},0.2)`;
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.55)';
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
    if (on > 0.05) this.drawGlow(c, x, y, 40, `rgba(${rgb},0.9)`, on * 0.75);
  }

  draw(t: number, touch: TouchState): void {
    const c = this.ctx;
    const g = this.game;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#0b0705';
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.base || !this.overlay) return;

    const k = this.scale * this.dpr;
    const tx = this.ox * this.dpr;
    const ty = (this.oy + PANEL_H * this.scale) * this.dpr;

    // Nudge shake.
    const shake = g.flashAmt('nudge') * 30;
    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    const sy = shake ? (Math.random() - 0.5) * shake : 0;

    c.drawImage(this.base, tx + sx, ty + sy);
    c.setTransform(k, 0, 0, k, tx + sx, ty + sy);

    const blink = (hz: number) => (Math.floor(t * hz) % 2 === 0 ? 1 : 0.15);
    this.drawInserts(c, blink);
    this.drawToys(c);
    for (const f of g.world.flippers) this.drawFlipper(c, f);
    this.drawBoulder(c);
    const riding = new Set(g.riders.map((r) => r.ball));
    for (const b of g.world.balls) if (!riding.has(b)) this.drawBall(c, b, b.held ? 0.6 : 1);

    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.overlay, tx + sx, ty + sy);
    c.setTransform(k, 0, 0, k, tx + sx, ty + sy);
    this.drawPlunger(c);
    for (const r of g.riders) this.drawCart(c, r.ball, r.s);

    // Flash lamps for big moments.
    const big = Math.max(g.flashAmt('jackpot'), g.flashAmt('arkLanes') * 0.6, g.flashAmt('modeShot') * 0.5);
    if (big > 0) {
      c.fillStyle = `rgba(255,220,140,${big * 0.18 * blink(10)})`;
      c.fillRect(0, 0, TABLE_W, TABLE_H);
    }
    if (g.tilted) {
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.fillRect(0, 0, TABLE_W, TABLE_H);
    }

    // DMD panel.
    c.setTransform(this.scale * this.dpr, 0, 0, this.scale * this.dpr, this.ox * this.dpr, this.oy * this.dpr);
    this.drawPanel(c, t);

    if (touch.enabled) this.drawTouchButtons(c, touch, t);
  }

  private drawPanel(c: Ctx, t: number): void {
    const bez = c.createLinearGradient(0, 0, 0, PANEL_H);
    bez.addColorStop(0, '#2c2620');
    bez.addColorStop(1, '#120e0a');
    c.fillStyle = bez;
    c.fillRect(0, 0, LOGICAL_W, PANEL_H);
    c.strokeStyle = GOLD;
    c.lineWidth = 2;
    c.strokeRect(6, 6, LOGICAL_W - 12, PANEL_H - 12);
    this.dmd.compose(this.game, t);
    const m = c.getTransform();
    const x0 = 16;
    const y0 = 12;
    const w = LOGICAL_W - 32;
    const h = w / 4;
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.dmd.draw(c, m.a * x0 + m.e, m.d * y0 + m.f, m.a * w, m.d * h);
    c.setTransform(m);
    // Faint glass glare.
    c.fillStyle = 'rgba(255,255,255,0.025)';
    c.fillRect(x0, y0, w, h / 2);
  }

  private drawInserts(c: Ctx, blink: (hz: number) => number): void {
    const g = this.game;
    const m = g.mode;
    const shots = m?.def.shots ?? [];
    const plunging = g.ballOnPlunger() !== null;

    // A-R-K top lanes.
    TOP_LANES.forEach((ln, i) => {
      let on = g.lanes[i] ? 1 : 0;
      if (g.skillLane === i && plunging) on = blink(4);
      on = Math.max(on, g.flashAmt(`lane${i}`) * 2);
      this.insert(c, ln.x, 126, 10, '255,190,70', on, 'ARK'[i]);
    });

    // Bonus multiplier row.
    for (let i = 0; i < 5; i++) {
      const on = g.bonusX >= i + 2 ? 1 : 0;
      this.insert(c, 220 + i * 30, 900, 9, '255,120,40', on, `${i + 2}`);
    }
    this.label(c, 'BONUS X', 280, 920, 9, 0);

    // Shoot again / ball save.
    const save = g.ballSave > 0 && g.phase === 'play' && !g.tilted;
    this.insert(c, 280, 958, 10, '255,60,50', g.extraBalls > 0 ? 1 : save ? blink(save && g.ballSave < 3 ? 8 : 3) : 0);
    this.label(c, 'SHOOT AGAIN', 280, 978, 8, 0);

    // Adventure lights around the sun stone.
    MODES.forEach((md, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / MODES.length + Math.PI / 4;
      const x = 280 + Math.cos(a) * 72;
      const y = 765 + Math.sin(a) * 72;
      const done = g.modesDone.has(md.id);
      const active = m?.def.id === md.id;
      this.insert(c, x, y, 11, '120,220,255', active ? blink(5) : done ? 1 : 0, md.name.split(' ').pop()![0]);
    });
    // Idol eyes: grail ready/active.
    const grail = m?.def.id === 'grail' ? blink(6) : g.modesDone.size >= MODES.length ? blink(2) : 0;
    this.drawGlow(c, 260, 755, 26, 'rgba(255,40,30,0.9)', grail);
    this.drawGlow(c, 300, 755, 26, 'rgba(255,40,30,0.9)', grail);

    // Shot arrows.
    const rampAng = Math.atan2(RAMP_AXIS.dy, RAMP_AXIS.dx);
    let rampOn = 0;
    let rampRgb = '255,230,120';
    if (g.multiball) {
      rampOn = blink(6);
      rampRgb = '255,50,40';
    } else if (shots.includes('ramp')) rampOn = blink(4);
    rampOn = Math.max(rampOn, g.flashAmt('ramp'));
    this.arrow(c, RAMP_AXIS.mx - RAMP_AXIS.dx * 40, RAMP_AXIS.my - RAMP_AXIS.dy * 40, rampAng, rampRgb, rampOn);

    const orbitOn = shots.includes('orbit') ? blink(4) : 0;
    this.arrow(c, 96, 668, -2.2, '255,230,120', Math.max(orbitOn, g.flashAmt('orbitL')));
    this.arrow(c, 466, 676, -0.95, '255,230,120', Math.max(orbitOn, g.flashAmt('orbitR')));

    let scoopOn = 0;
    let scoopRgb = '255,255,255';
    if (g.superLit) {
      scoopOn = blink(8);
      scoopRgb = '255,50,40';
    } else if (g.extraLit) {
      scoopOn = blink(3);
      scoopRgb = '255,150,40';
    } else if (g.lockLit && !g.multiball) {
      scoopOn = blink(3);
      scoopRgb = '80,170,255';
    } else if (!m && !g.multiball && g.phase === 'play') {
      scoopOn = 0.25 + 0.75 * blink(1.5);
      scoopRgb = '120,220,255';
    } else if (shots.includes('scoop')) scoopOn = blink(4);
    this.arrow(c, 158, 530, -2.1, scoopRgb, Math.max(scoopOn, g.flashAmt('scoop')));

    // Idol lock lights.
    for (let i = 0; i < 3; i++) this.insert(c, 142 + i * 22, 438, 7, '80,170,255', g.locked > i || g.multiball ? 1 : 0);

    const dropOn = shots.includes('drop') ? blink(4) : g.lockLit ? 0 : 0;
    this.arrow(c, 280, 620, -Math.PI / 2, '120,255,120', dropOn);

    // HAT standup lights.
    STANDUPS.forEach((s, i) => {
      const mx = (s.ax + s.bx) / 2 + 16;
      const my = (s.ay + s.by) / 2 + 17;
      this.insert(c, mx, my, 7, '255,210,60', g.hat[i] ? 1 : g.flashAmt(`stand${i}`) * 2, 'HAT'[i]);
    });

    // Kickback and lane rollovers.
    this.insert(c, 39, 950, 8, '255,70,50', g.kickback ? (g.flashAmt('kickback') ? blink(10) : 1) : 0);
    for (const [key, ro] of Object.entries(ROLLOVERS)) {
      this.insert(c, ro.x, ro.y + 24, 6, '255,240,200', g.flashAmt(key) * 2);
      // Rollover wire.
      c.strokeStyle = '#bfbfbf';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(ro.x, ro.y - 8);
      c.lineTo(ro.x, ro.y + 8);
      c.stroke();
    }
    for (const ln of TOP_LANES) {
      c.strokeStyle = '#bfbfbf';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(ln.x, ln.y - 9);
      c.lineTo(ln.x, ln.y + 9);
      c.stroke();
    }
  }

  private drawToys(c: Ctx): void {
    const g = this.game;
    const parts = g.parts;

    // Top lane guides.
    for (const x of LANE_GUIDES) {
      this.stroke(c, [[x, 108], [x, 182]], 'rgba(0,0,0,0.45)', 12, 2, 3);
      this.stroke(c, [[x, 108], [x, 182]], '#b9b2a4', 10);
      this.stroke(c, [[x, 108], [x, 182]], '#e8e2d4', 3, -2, 0);
    }

    // Rubber posts.
    for (const p of parts.world.circs) {
      if (p.id === 'post' || (!p.id && p.r === 7)) {
        c.fillStyle = 'rgba(0,0,0,0.4)';
        c.beginPath();
        c.arc(p.x + 2, p.y + 3, p.r, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#1a1a1a';
        c.beginPath();
        c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#d4c9a8';
        c.beginPath();
        c.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Slingshots.
    for (const [sling, id] of [
      [SLING_L, 'slingL'],
      [SLING_R, 'slingR'],
    ] as const) {
      const [a, b, tip] = sling;
      const fl = g.flashAmt(id) / 0.15;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.lineTo(tip[0], tip[1]);
      c.closePath();
      const grad = c.createLinearGradient(a[0], a[1], tip[0], tip[1]);
      grad.addColorStop(0, '#f1e6c8');
      grad.addColorStop(1, '#bfa77a');
      c.fillStyle = grad;
      c.fill();
      c.strokeStyle = '#1a1a1a';
      c.lineWidth = 7;
      c.lineJoin = 'round';
      c.stroke();
      // Kicker rubber bulges on hit.
      const mx = (a[0] + tip[0]) / 2;
      const my = (a[1] + tip[1]) / 2;
      const nx = id === 'slingL' ? 0.9 : -0.9;
      const bulge = fl * 8;
      c.strokeStyle = fl > 0 ? '#ff5a3a' : '#a8261c';
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.quadraticCurveTo(mx + nx * bulge, my - 0.45 * bulge, tip[0], tip[1]);
      c.stroke();
      if (fl > 0) this.drawGlow(c, mx, my, 50, 'rgba(255,120,60,0.9)', fl);
      // Snake head art.
      c.fillStyle = 'rgba(40,90,30,0.9)';
      c.beginPath();
      c.ellipse((a[0] + b[0] + tip[0]) / 3, (a[1] + b[1] + tip[1]) / 3 + 6, 9, 5, id === 'slingL' ? 0.6 : -0.6, 0, Math.PI * 2);
      c.fill();
    }

    // Pop bumpers.
    BUMPERS.forEach((bp, i) => {
      const fl = g.flashAmt(`bumper${i}`) / 0.18;
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.beginPath();
      c.arc(bp.x + 4, bp.y + 6, bp.r + 2, 0, Math.PI * 2);
      c.fill();
      // Skirt.
      c.fillStyle = '#2b2b2b';
      c.beginPath();
      c.arc(bp.x, bp.y, bp.r + 1, 0, Math.PI * 2);
      c.fill();
      // Body ring.
      c.fillStyle = fl > 0 ? '#fff1c0' : '#b83224';
      c.beginPath();
      c.arc(bp.x, bp.y, bp.r - 3, 0, Math.PI * 2);
      c.fill();
      // Golden cap with idol face.
      const cap = c.createRadialGradient(bp.x - 6, bp.y - 8, 2, bp.x, bp.y, bp.r - 6);
      cap.addColorStop(0, fl > 0 ? '#ffffff' : '#ffe9a6');
      cap.addColorStop(0.5, '#e0a93c');
      cap.addColorStop(1, '#7b5214');
      c.fillStyle = cap;
      c.beginPath();
      c.arc(bp.x, bp.y - fl * 2, bp.r - 7, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(70,40,5,0.8)';
      c.fillRect(bp.x - 8, bp.y - 5 - fl * 2, 5, 3);
      c.fillRect(bp.x + 3, bp.y - 5 - fl * 2, 5, 3);
      c.fillRect(bp.x - 5, bp.y + 5 - fl * 2, 10, 2);
      this.drawGlow(c, bp.x, bp.y, 70, 'rgba(255,200,90,0.9)', 0.25 + fl * 0.9);
    });

    // Drop targets (snakes).
    DROPS.forEach((d, i) => {
      const up = parts.drops[i].enabled;
      if (up) {
        c.fillStyle = 'rgba(0,0,0,0.4)';
        c.fillRect(d.x - 14 + 2, d.y - 7 + 4, 28, 14);
        const grad = c.createLinearGradient(0, d.y - 7, 0, d.y + 7);
        grad.addColorStop(0, '#f2ead2');
        grad.addColorStop(1, '#a89a76');
        c.fillStyle = grad;
        c.fillRect(d.x - 14, d.y - 7, 28, 14);
        c.strokeStyle = '#2f6a26';
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(d.x - 10, d.y + 2);
        c.bezierCurveTo(d.x - 4, d.y - 6, d.x, d.y + 7, d.x + 6, d.y - 2);
        c.stroke();
        c.fillStyle = '#2f6a26';
        c.beginPath();
        c.arc(d.x + 8, d.y - 3, 2.5, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = '#0d0a07';
        c.fillRect(d.x - 14, d.y - 3, 28, 6);
      }
      this.drawGlow(c, d.x, d.y, 30, 'rgba(120,255,120,0.9)', g.flashAmt(`drop${i}`) * 2);
    });

    // HAT standups.
    STANDUPS.forEach((s, i) => {
      this.stroke(c, [[s.ax, s.ay], [s.bx, s.by]], 'rgba(0,0,0,0.5)', 12, 2, 3);
      this.stroke(c, [[s.ax, s.ay], [s.bx, s.by]], g.flashAmt(`stand${i}`) ? '#fff6b0' : '#e8b62c', 10);
    });

    // Idol scoop.
    c.fillStyle = '#050302';
    c.beginPath();
    c.arc(SCOOP.x, SCOOP.y, SCOOP.r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = GOLD;
    c.lineWidth = 3;
    c.stroke();
    const sf = g.flashAmt('scoop');
    if (sf) this.drawGlow(c, SCOOP.x, SCOOP.y, 50, 'rgba(255,210,90,0.9)', sf);

    // Spinner.
    const sy = SPINNER.y;
    c.strokeStyle = '#999';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(SPINNER.x0 + 2, sy);
    c.lineTo(SPINNER.x1 - 2, sy);
    c.stroke();
    const h = Math.cos(g.spinnerAngle) * 9;
    c.fillStyle = h > 0 ? '#e0c060' : '#8a7030';
    c.fillRect(SPINNER.x0 + 5, sy - Math.abs(h) / 2, SPINNER.x1 - SPINNER.x0 - 10, Math.max(1.5, Math.abs(h)));

    // Shooter-lane gate flap.
    c.strokeStyle = '#c8c8c8';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(580, 315);
    c.lineTo(SHOOTER_X, 345);
    c.stroke();
  }

  private drawBoulder(c: Ctx): void {
    const bo = this.game.parts.boulder;
    if (!bo.enabled) return;
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.beginPath();
    c.arc(bo.x + 6, BOULDER_Y + 9, bo.r, 0, Math.PI * 2);
    c.fill();
    const grad = c.createRadialGradient(bo.x - 8, bo.y - 10, 3, bo.x, bo.y, bo.r);
    grad.addColorStop(0, '#b3a58c');
    grad.addColorStop(0.6, '#6e6150');
    grad.addColorStop(1, '#3a3128');
    c.fillStyle = grad;
    c.beginPath();
    c.arc(bo.x, bo.y, bo.r, 0, Math.PI * 2);
    c.fill();
    c.translate(bo.x, bo.y);
    c.rotate(bo.x / bo.r);
    c.strokeStyle = 'rgba(30,20,10,0.6)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-14, -6);
    c.lineTo(-2, 2);
    c.lineTo(10, -4);
    c.moveTo(-2, 2);
    c.lineTo(2, 14);
    c.moveTo(6, -16);
    c.lineTo(10, -8);
    c.stroke();
    c.restore();
  }

  private drawFlipper(c: Ctx, f: Flipper): void {
    const path = (dx: number, dy: number, grow: number) => {
      const a = f.angle;
      const tx = f.tipX + dx;
      const ty = f.tipY + dy;
      const px = f.px + dx;
      const py = f.py + dy;
      c.beginPath();
      c.arc(px, py, f.r0 + grow, a + Math.PI / 2, a + (Math.PI * 3) / 2);
      c.lineTo(tx + Math.sin(a) * (f.r1 + grow), ty - Math.cos(a) * (f.r1 + grow));
      c.arc(tx, ty, f.r1 + grow, a - Math.PI / 2, a + Math.PI / 2);
      c.closePath();
    };
    path(3, 5, 0);
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.fill();
    path(0, 0, 0);
    c.fillStyle = '#b3241d';
    c.fill();
    path(0, 0, -3);
    const grad = c.createLinearGradient(f.px, f.py - 12, f.px, f.py + 12);
    grad.addColorStop(0, '#fffdf5');
    grad.addColorStop(1, '#d8d0bc');
    c.fillStyle = grad;
    c.fill();
    c.fillStyle = GOLD;
    c.beginPath();
    c.arc(f.px, f.py, 4, 0, Math.PI * 2);
    c.fill();
  }

  private drawBall(c: Ctx, b: Ball, alpha = 1): void {
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.beginPath();
    c.ellipse(b.x + 4, b.y + 6, b.r, b.r * 0.9, 0, 0, Math.PI * 2);
    c.fill();
    const g = c.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, '#e4e8ec');
    g.addColorStop(0.7, '#8a9198');
    g.addColorStop(1, '#3a3f44');
    c.fillStyle = g;
    c.beginPath();
    c.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    c.fill();
    // Warm playfield reflection on the lower half.
    c.fillStyle = 'rgba(200,140,60,0.25)';
    c.beginPath();
    c.ellipse(b.x + 1, b.y + b.r * 0.45, b.r * 0.75, b.r * 0.35, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.beginPath();
    c.arc(b.x - b.r * 0.38, b.y - b.r * 0.42, b.r * 0.18, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  private drawCart(c: Ctx, b: Ball, s: number): void {
    const pts = this.game.rampPath.pts;
    const len = this.game.rampPath.length;
    const i = Math.min(pts.length - 2, Math.floor((s / len) * (pts.length - 1)));
    const a = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
    c.save();
    c.translate(b.x, b.y);
    c.rotate(a);
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.fillRect(-15 + 6, -13 + 9, 30, 26);
    c.fillStyle = '#222';
    for (const wx of [-10, 10])
      for (const wy of [-13, 13]) {
        c.beginPath();
        c.arc(wx, wy, 4, 0, Math.PI * 2);
        c.fill();
      }
    c.fillStyle = '#6b3f1f';
    c.fillRect(-16, -12, 32, 24);
    c.strokeStyle = '#3a2210';
    c.lineWidth = 2;
    c.strokeRect(-16, -12, 32, 24);
    c.strokeStyle = '#9a9a9a';
    c.beginPath();
    c.moveTo(-16, 0);
    c.lineTo(16, 0);
    c.stroke();
    c.restore();
    this.drawBall(c, { ...b, y: b.y - 2 });
  }

  private drawPlunger(c: Ctx): void {
    const p = this.game.plungerPower;
    const top = PLUNGER.top + 2 + p * 34;
    c.fillStyle = '#888';
    c.fillRect(PLUNGER.x - 3, top, 6, TABLE_H - top);
    // Spring.
    c.strokeStyle = '#c9c9c9';
    c.lineWidth = 1.5;
    c.beginPath();
    const coils = 9;
    const sTop = top + 10;
    const sh = TABLE_H - 4 - sTop;
    for (let i = 0; i <= coils * 2; i++) {
      const y = sTop + (sh * i) / (coils * 2);
      const x = PLUNGER.x + (i % 2 ? 9 : -9);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    c.fillStyle = '#d33';
    c.fillRect(PLUNGER.x - 12, top, 24, 8);
    if (this.game.plungerCharging) {
      c.fillStyle = `rgba(255,${200 - p * 160},40,0.9)`;
      c.fillRect(SHOOTER_X + 4, PLUNGER.top - 70, 6, -p * 120);
    }
  }

  private drawTouchButtons(c: Ctx, touch: TouchState, t: number): void {
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const r = Math.min(54, this.vw * 0.12);
    const y = this.vh - r - 14;
    const btn = (x: number, pressed: boolean, label: string) => {
      c.fillStyle = pressed ? 'rgba(255,200,90,0.55)' : 'rgba(255,255,255,0.12)';
      c.strokeStyle = pressed ? 'rgba(255,230,160,0.95)' : 'rgba(255,230,180,0.5)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = 'rgba(255,240,210,0.85)';
      c.font = `bold ${Math.round(r * 0.5)}px ${SERIF}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, x, y + 1);
    };
    btn(r + 14, touch.left, '◀');
    btn(this.vw - r - 14, touch.right, '▶');
    if (this.game.ballOnPlunger() && this.game.phase === 'play' && Math.floor(t * 2) % 2 === 0) {
      c.font = `bold 13px ${SERIF}`;
      c.fillStyle = 'rgba(255,230,170,0.9)';
      c.textAlign = 'right';
      c.fillText('HOLD ▶ TO LAUNCH', this.vw - 14, y - r - 14);
    }
  }
}
