// Canvas renderer. Back to front: the painted scene behind the cabinet, the
// painted playfield scene, moving light and dust, fixed playfield parts, lit
// inserts and toys, balls, the mine-cart ramp and the dot-matrix panel.
import type { Game } from './game';
import { MODES } from './game';
import type { Ball, Flipper } from './physics';
import { Dmd } from './dmd';
import { type Ctx, facets, hgrad, mix, poly, rng, shade, vgrad } from './paint';
import { type Dust, SCENES, SCENE_H, SCENE_ORDER, type Scene } from './scenes';
import type { Layout, Mark, Pt } from './layouts';
import {
  type TableParts,
  ARC,
  FRAME_POSTS,
  GATES,
  LANE_Y,
  PLUNGER,
  ROLLOVERS,
  SCOOP_R,
  SHOOTER_X,
  SLING_L,
  SLING_R,
  SPINNER,
  TABLE_H,
  TABLE_W,
  frameWalls,
  laneGuides,
  layoutPosts,
  layoutWalls,
  standups,
} from './table';

export const PANEL_H = 160;
export const LOGICAL_W = TABLE_W;
export const LOGICAL_H = PANEL_H + TABLE_H;

const TAU = Math.PI * 2;
const GOLD = '#e0ab4a';
const SERIF = 'Georgia, "Times New Roman", serif';
/** Centre line of the playfield proper (the shooter lane is to its right). */
const CX = 280;
const SUN = { x: CX, y: 765 };
const FADE_SECS = 0.9;
const ATTRACT_SCENE_SECS = 8;
/** How long the table takes to change shape for a new ball. */
const MORPH_SECS = 1.1;

/** How much each painting is darkened under the lights, and toward which
 *  shadow colour, so the inserts stay readable without greying the art. */
const DIM: Record<string, [number, string]> = {
  home: [0.3, '#1a0c20'],
  temple: [0.22, '#1c0a04'],
  boulder: [0.36, '#3a1206'],
  souls: [0.24, '#04140f'],
  cart: [0.24, '#0c0a26'],
  grail: [0.46, '#4a1a08'],
};

const DUST: Record<Dust, { rgb: string; n: number }> = {
  firefly: { rgb: '220,255,130', n: 22 },
  mote: { rgb: '255,214,150', n: 26 },
  ember: { rgb: '255,140,50', n: 30 },
  spore: { rgb: '140,255,190', n: 24 },
  glint: { rgb: '255,240,190', n: 26 },
};

interface Layer {
  img: HTMLCanvasElement;
  /** Pixels per logical unit. */
  k: number;
  /** Top left corner, in table units. */
  x: number;
  y: number;
}

/** The painted parts of one layout. */
interface LayoutArt {
  table: TableParts;
  /** On the playfield: walls, posts, lane guides and signs. */
  pieces: Layer;
  /** Above the ball: the mine-cart ramp. */
  ramp: Layer;
}

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export class Renderer {
  private ctx: Ctx;
  private dpr = 1;
  private scale = 1;
  private ox = 0;
  private oy = 0;
  private vw = 0;
  private vh = 0;
  private touch = false;
  /** Cabinet and fixed parts: the same for every layout. */
  private parts: Layer | null = null;
  private apron: Layer | null = null;
  private art: LayoutArt | null = null;
  private oldArt: LayoutArt | null = null;
  /** 0..1 while the table changes from the old layout to the new one. */
  private morph = 1;
  private field = new Map<string, Layer>();
  private wide = new Map<string, Layer>();
  /** Scenes painted for an earlier window size: shown stretched until repainted. */
  private stale = new Set<string>();
  private sprites = new Map<string, HTMLCanvasElement>();
  private glows = new Map<string, HTMLCanvasElement>();
  private dmd = new Dmd();
  private scene = 'home';
  private prevScene = 'home';
  private fade = 1;
  private lastT = 0;
  private rebuildAt = 0;
  private warmTick = 0;
  /** Honour the system "reduce motion" setting: no shake, flicker or drifting dust. */
  private calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    private canvas: HTMLCanvasElement,
    private game: Game,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  /** Fit the window. `touch`: name the on-screen buttons instead of keys.
   *  `top` and `strip`: heights in CSS pixels to leave free at the top, for a
   *  camera hole, and at the bottom, for the buttons. */
  resize(touch: boolean, top: number, strip: number): void {
    this.touch = touch;
    this.vw = Math.max(1, window.innerWidth);
    this.vh = Math.max(1, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(this.vw * this.dpr);
    this.canvas.height = Math.round(this.vh * this.dpr);
    this.canvas.style.width = `${this.vw}px`;
    this.canvas.style.height = `${this.vh}px`;
    const room = this.vh - top - strip;
    this.scale = Math.min(this.vw / LOGICAL_W, room / LOGICAL_H);
    this.ox = (this.vw - LOGICAL_W * this.scale) / 2;
    this.oy = top + Math.max(0, (room - LOGICAL_H * this.scale) / 2);
    // While the window is being dragged keep stretching the old layers, and
    // repaint once it settles.
    if (this.parts) this.rebuildAt = performance.now() + 140;
    else this.rebuild();
  }

  private rebuild(): void {
    this.rebuildAt = 0;
    for (const id of this.field.keys()) this.stale.add(id);
    this.sprites.clear();
    const k = this.scale * this.dpr;
    this.parts = this.tableLayer(k, (c) => this.drawFixedParts(c));
    this.apron = this.tableLayer(k, (c) => this.drawApron(c), 0, 1020);
    this.art = this.paintLayout(this.game.parts);
    this.oldArt = null;
    this.morph = 1;
    this.paintScene(this.scene);
    // An adventure can end with the ball in play: have home ready for it.
    this.paintScene('home');
  }

  /** A cached picture of the table, or of the part of it inside the given box. */
  private tableLayer(k: number, fn: (c: Ctx) => void, x0 = 0, y0 = 0, x1 = TABLE_W, y1 = TABLE_H): Layer {
    // Whole pixels, so the picture lands exactly where it was painted.
    const px = Math.floor(x0 * k);
    const py = Math.floor(y0 * k);
    const img = document.createElement('canvas');
    img.width = Math.ceil(x1 * k) - px;
    img.height = Math.ceil(y1 * k) - py;
    const g = img.getContext('2d')!;
    g.setTransform(k, 0, 0, k, -px, -py);
    fn(g);
    return { img, k, x: px / k, y: py / k };
  }

  private paintLayout(table: TableParts): LayoutArt {
    const k = this.scale * this.dpr;
    const l = table.layout;
    return {
      table,
      pieces: this.tableLayer(k, (c) => this.drawPieces(c, l), 50, 90, 510, 720),
      ramp: this.tableLayer(k, (c) => this.drawRamp(c, l), 30, 170, 530, 820),
    };
  }

  /** Follow the game to the next layout: the old parts sink, the new ones rise. */
  private updateLayout(dt: number): void {
    if (this.art && this.art.table !== this.game.parts) {
      this.oldArt = this.art;
      this.art = this.paintLayout(this.game.parts);
      this.morph = 0;
    }
    this.morph = Math.min(1, this.morph + dt / MORPH_SECS);
    if (this.morph >= 1) this.oldArt = null;
  }

  /** Paint a scene's two versions, unless they are cached at this size. */
  private paintScene(id: string): void {
    if (this.field.has(id) && !this.stale.delete(id)) return;
    const sc = SCENES[id];
    this.field.set(
      id,
      this.tableLayer(Math.min(1.6, this.scale * this.dpr), (c) => {
        c.save();
        c.translate(CX, 0);
        sc.paint(c, TABLE_W - CX);
        c.restore();
        // Multiply keeps the colours rich where a black wash would grey them.
        const [d, shadow] = DIM[id];
        const tone = (k: number) => mix('#ffffff', shadow, k);
        c.globalCompositeOperation = 'multiply';
        c.fillStyle = vgrad(c, 0, TABLE_H, [
          [0, tone(d * 0.7)],
          [0.45, tone(d)],
          [0.8, tone(d + 0.12)],
          [1, tone(d + 0.42)],
        ]);
        c.fillRect(0, 0, TABLE_W, TABLE_H);
        c.globalCompositeOperation = 'source-over';
      }),
    );
    // Behind the cabinet: soft, so about one pixel per CSS pixel is plenty.
    const q = Math.min(1, Math.sqrt(2.4e6 / (this.vw * this.vh)));
    const img = document.createElement('canvas');
    img.width = Math.ceil(this.vw * q);
    img.height = Math.ceil(this.vh * q);
    const c = img.getContext('2d')!;
    const k = (this.vh * q) / SCENE_H;
    c.setTransform(k, 0, 0, k, (this.vw * q) / 2, 0);
    sc.paint(c, this.vw / 2 / (this.vh / SCENE_H));
    // Cabinet shadow falling on the scene.
    c.setTransform(q, 0, 0, q, 0, 0);
    const w = LOGICAL_W * this.scale;
    const reach = 90;
    c.fillStyle = hgrad(c, this.ox - reach, this.ox, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.75)']]);
    c.fillRect(this.ox - reach, 0, reach, this.vh);
    c.fillStyle = hgrad(c, this.ox + w, this.ox + w + reach, [[0, 'rgba(0,0,0,0.75)'], [1, 'rgba(0,0,0,0)']]);
    c.fillRect(this.ox + w, 0, reach, this.vh);
    // On a phone only thin bars show above and below: keep them quiet.
    c.fillStyle = this.ox < 60 ? 'rgba(6,3,10,0.6)' : 'rgba(6,3,10,0.14)';
    c.fillRect(0, 0, this.vw, this.vh);
    this.wide.set(id, { img, k: q, x: 0, y: 0 });
  }

  /** The scene that fits what is happening on the table. */
  private wantedScene(t: number): string {
    const g = this.game;
    if (g.mode) return SCENES[g.mode.def.id] ? g.mode.def.id : 'home';
    if (g.phase === 'attract') return SCENE_ORDER[Math.floor(t / ATTRACT_SCENE_SECS) % SCENE_ORDER.length];
    return 'home';
  }

  private updateScene(t: number, dt: number): void {
    const want = this.wantedScene(t);
    if (want !== this.scene) {
      this.paintScene(want);
      this.prevScene = this.scene;
      this.scene = want;
      this.fade = 0;
    }
    this.fade = Math.min(1, this.fade + dt / FADE_SECS);
    // Paint the remaining scenes ahead of time, one at a time, in quiet
    // moments, so an adventure never starts with a hitch.
    const g = this.game;
    const waiting = g.world.balls.length === 1 && g.ballToLaunch() !== null && !g.plungerCharging;
    const quiet = g.phase !== 'play' || waiting;
    if (quiet && this.fade >= 1 && ++this.warmTick % 20 === 0) {
      const next = SCENE_ORDER.find((id) => !this.field.has(id) || this.stale.has(id));
      if (next) this.paintScene(next);
    }
  }

  // ---------- fixed parts ----------

  private playfieldPath(c: Ctx): void {
    c.moveTo(20, TABLE_H + 10);
    c.lineTo(20, ARC.cy);
    c.arc(ARC.cx, ARC.cy, ARC.r, Math.PI, TAU);
    c.lineTo(580, TABLE_H + 10);
    c.closePath();
  }

  private drawFixedParts(c: Ctx): void {
    // Lane floors.
    c.fillStyle = 'rgba(8,4,12,0.55)';
    c.fillRect(SHOOTER_X, 330, 40, TABLE_H);
    c.fillRect(24, 800, 30, 300);
    c.fillRect(506, 800, 30, 300);
    c.strokeStyle = 'rgba(224,171,74,0.35)';
    c.lineWidth = 1;
    c.beginPath();
    for (const x of [551, 569]) {
      c.moveTo(x, 360);
      c.lineTo(x, 1040);
    }
    c.stroke();

    // Carved ring inside the arch.
    c.strokeStyle = 'rgba(8,4,12,0.45)';
    c.lineWidth = 15;
    c.beginPath();
    c.arc(ARC.cx, ARC.cy, ARC.r - 13, Math.PI, TAU);
    c.stroke();
    c.strokeStyle = 'rgba(240,190,95,0.55)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(ARC.cx, ARC.cy, ARC.r - 21, Math.PI, TAU);
    c.stroke();
    for (let i = 0; i <= 48; i++) {
      const a = Math.PI + (Math.PI * i) / 48;
      const len = i % 4 ? 5 : 11;
      c.beginPath();
      c.moveTo(ARC.cx + Math.cos(a) * (ARC.r - 8), ARC.cy + Math.sin(a) * (ARC.r - 8));
      c.lineTo(ARC.cx + Math.cos(a) * (ARC.r - 8 - len), ARC.cy + Math.sin(a) * (ARC.r - 8 - len));
      c.stroke();
    }

    this.drawMedallion(c);

    // Panels that lift the insert groups off the painting.
    this.panel(c, 205, 884, 150, 46, 10);
    this.panel(c, 224, 943, 112, 44, 10);
    this.label(c, 'BONUS X', CX, 921, 9);
    this.label(c, 'SHOOT AGAIN', CX, 979, 8);
    this.plaque(c, 'ORBIT', 41, 520, 8, -Math.PI / 2);
    this.plaque(c, 'ORBIT', 519, 520, 8, Math.PI / 2);
    this.plaque(c, 'KICKBACK', 39, 994, 7, -Math.PI / 2);

    for (const o of Object.values(ROLLOVERS)) this.wire(c, o.x, o.y);

    // Cabinet around the playfield.
    c.save();
    c.beginPath();
    c.rect(0, 0, TABLE_W, TABLE_H);
    this.playfieldPath(c);
    c.fillStyle = hgrad(c, 0, TABLE_W, [
      [0, '#4a2412'],
      [0.035, '#2a120a'],
      [0.5, '#3c1d10'],
      [0.965, '#2a120a'],
      [1, '#4a2412'],
    ]);
    c.fill('evenodd');
    c.clip('evenodd');
    const r = rng(5);
    for (let i = 0; i < 130; i++) {
      c.strokeStyle = r() > 0.5 ? 'rgba(255,170,90,0.07)' : 'rgba(0,0,0,0.18)';
      c.lineWidth = 0.6 + r() * 1.6;
      const x = r() * TABLE_W;
      c.beginPath();
      c.moveTo(x, 0);
      c.bezierCurveTo(x + (r() - 0.5) * 16, 300, x + (r() - 0.5) * 16, 700, x + (r() - 0.5) * 8, TABLE_H);
      c.stroke();
    }
    // Brass corner fans.
    for (const s of [0, 1]) {
      c.save();
      c.translate(s ? TABLE_W : 0, 0);
      c.scale(s ? -1 : 1, 1);
      for (let i = 0; i < 7; i++) {
        const a = 0.12 + (i / 6) * 1.33;
        poly(c, [
          [Math.cos(a - 0.05) * 14, Math.sin(a - 0.05) * 14],
          [Math.cos(a) * (i % 2 ? 66 : 86), Math.sin(a) * (i % 2 ? 66 : 86)],
          [Math.cos(a + 0.05) * 14, Math.sin(a + 0.05) * 14],
        ]);
        c.fillStyle = i % 2 ? '#8a5a22' : '#e6b45a';
        c.fill();
      }
      c.fillStyle = '#c23a2c';
      c.beginPath();
      c.arc(10, 10, 8, 0, TAU);
      c.fill();
      c.strokeStyle = GOLD;
      c.lineWidth = 2;
      c.stroke();
      c.restore();
    }
    // Side rails.
    for (const x of [0, TABLE_W - 7]) {
      c.fillStyle = hgrad(c, x, x + 7, [[0, '#6b4718'], [0.35, '#ffe2a0'], [0.6, '#c78f3a'], [1, '#4a2e0e']]);
      c.fillRect(x, 0, 7, TABLE_H);
    }
    c.restore();

    // The outer arch is polished steel, the other rails brass.
    frameWalls().forEach((line, i) => this.rail(c, line, i === 0));
    for (const [x, y] of FRAME_POSTS) this.post(c, x, y);

    for (const sling of [SLING_L, SLING_R]) this.drawSlingPlastic(c, sling);

    // One-way flaps.
    for (const { a, b } of GATES) {
      this.stroke(c, [a, b], 'rgba(0,0,0,0.5)', 5, 2, 4);
      this.stroke(c, [a, b], '#8f98a8', 4);
      this.stroke(c, [a, b], '#ffffff', 1.2, 0, -1);
    }
  }

  /** The parts that move from layout to layout, up to the height of the ball. */
  private drawPieces(c: Ctx, l: Layout): void {
    const { signs } = l;
    const sign = (text: string, m: Mark, size: number) => this.plaque(c, text, m.x, m.y, size, m.angle);
    const [lx, ly] = signs.locks;
    this.panel(c, lx - 36, ly - 13, 72, 26, 9);
    this.plaque(c, 'IDOL LOCK', lx, ly - 21, 8, 0);
    sign('SNAKE PIT', signs.drops, 10);
    sign('IDOL', signs.scoop, 9);
    sign('MINE CART', signs.ramp, 9);
    for (const x of l.lanes) this.wire(c, x, LANE_Y);

    // Lane guides at the top.
    for (const x of laneGuides(l)) {
      const g: Pt[] = [[x, 108], [x, 182]];
      this.stroke(c, g, 'rgba(0,0,0,0.55)', 13, 2, 4);
      this.stroke(c, g, '#6a430f', 11);
      this.stroke(c, g, '#e0ab4a', 8);
      this.stroke(c, g, '#fff0c0', 2, -2, 0);
      for (const y of [112, 178]) {
        c.fillStyle = '#3a2208';
        c.beginPath();
        c.arc(x, y, 1.8, 0, TAU);
        c.fill();
      }
    }

    for (const line of layoutWalls(l)) this.rail(c, line, false);
    for (const [x, y] of layoutPosts(l)) this.post(c, x, y);
  }

  /** Rollover wire. */
  private wire(c: Ctx, x: number, y: number): void {
    this.stroke(c, [[x, y - 9], [x, y + 9]], 'rgba(0,0,0,0.7)', 5);
    this.stroke(c, [[x, y - 9], [x, y + 9]], '#e8ecf2', 2.2);
  }

  private rail(c: Ctx, line: Pt[], steel: boolean): void {
    this.stroke(c, line, 'rgba(0,0,0,0.5)', 12, 4, 6);
    this.stroke(c, line, steel ? '#23262e' : '#3a2008', 10);
    this.stroke(c, line, steel ? '#8c95a6' : '#a8712a', 7);
    this.stroke(c, line, steel ? '#cdd5e2' : '#e6b356', 3.6, -0.8, -0.8);
    this.stroke(c, line, steel ? '#ffffff' : '#fff1c4', 1.3, -1.6, -1.6);
  }

  /** Rubber post with a steel cap. */
  private post(c: Ctx, x: number, y: number): void {
    const r = 7;
    shade(c, x + 3, y + 5, r + 6, 0.6);
    c.fillStyle = '#7a1710';
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    c.strokeStyle = '#ff7a5c';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x, y, r - 1, Math.PI * 0.9, Math.PI * 1.7);
    c.stroke();
    this.cap(c, x, y, r * 0.55);
  }

  /** Domed steel cap. */
  private cap(c: Ctx, x: number, y: number, r: number): void {
    const g = c.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#c4cad6');
    g.addColorStop(1, '#565e6c');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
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

  private panel(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = 'rgba(12,6,14,0.62)';
    c.fill();
    c.strokeStyle = 'rgba(224,171,74,0.7)';
    c.lineWidth = 1.2;
    c.stroke();
  }

  private label(c: Ctx, text: string, x: number, y: number, size: number): void {
    c.font = `bold ${size}px ${SERIF}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffdf9c';
    c.fillText(text, x, y);
  }

  /** Small engraved sign. */
  private plaque(c: Ctx, text: string, x: number, y: number, size: number, angle: number): void {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.font = `bold ${size}px ${SERIF}`;
    const w = c.measureText(text).width + size * 1.3;
    const h = size * 1.55;
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.beginPath();
    c.roundRect(-w / 2 + 1.5, -h / 2 + 2.5, w, h, 3);
    c.fill();
    c.fillStyle = vgrad(c, -h / 2, h / 2, [[0, '#ffe3a0'], [0.5, '#d79c3e'], [1, '#8a5a1c']]);
    c.beginPath();
    c.roundRect(-w / 2, -h / 2, w, h, 3);
    c.fill();
    c.strokeStyle = '#4a2a08';
    c.lineWidth = 1;
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(255,245,210,0.7)';
    c.fillText(text, 0, 1.3);
    c.fillStyle = '#3a1c04';
    c.fillText(text, 0, 0.6);
    c.restore();
  }

  /** Bronze sun stone between the slings; the adventure lights sit on it. */
  private drawMedallion(c: Ctx): void {
    c.save();
    c.translate(SUN.x, SUN.y);
    shade(c, 5, 10, 132, 0.8);
    const metal = (r0: number, a: string, b: string, d: string) => {
      const g = c.createLinearGradient(-r0 * 0.7, -r0 * 0.7, r0 * 0.7, r0 * 0.7);
      g.addColorStop(0, a);
      g.addColorStop(0.5, b);
      g.addColorStop(1, d);
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r0, 0, TAU);
      c.fill();
    };
    metal(107, '#fff0c0', '#c98f38', '#5a3410');
    metal(102, '#3a1d0c', '#5c3214', '#8a5a24');
    metal(100, '#7a4a1c', '#5a3214', '#341a0a');
    // Embossed marks around the rim.
    for (let i = 0; i < 24; i++) {
      c.save();
      c.rotate((TAU * i) / 24);
      const wide = i % 3 === 0;
      for (const [o, col] of [
        [1, 'rgba(0,0,0,0.6)'],
        [0, '#e8b65c'],
      ] as const) {
        c.fillStyle = col;
        if (wide) {
          poly(c, [[-6 + o, -89 + o], [o, -98 + o], [6 + o, -89 + o]]);
          c.fill();
        } else {
          c.fillRect(-4 + o, -97 + o, 8, 2.4);
          c.fillRect(-2.5 + o, -92.5 + o, 5, 2.4);
        }
      }
      c.restore();
    }
    metal(87, '#ffe6a8', '#b87e30', '#4e2c0c');
    metal(84, '#5c1c14', '#3c1010', '#200808');
    // Sun rays.
    for (let i = 0; i < 16; i++) {
      c.save();
      c.rotate((TAU * i) / 16);
      const big = i % 2 === 0;
      poly(c, [[-8, -50], [0, big ? -81 : -64], [8, -50]]);
      c.fillStyle = hgrad(c, -8, 8, [[0, '#ffe08a'], [0.5, '#e6a63c'], [0.51, '#9a601c'], [1, '#6a3c10']]);
      c.fill();
      c.restore();
    }
    metal(54, '#fff2c8', '#a9702a', '#4a290c');
    metal(50, '#f6c866', '#c68a34', '#7a4a18');
    // Face: heavy brow, almond eyes, broad nose, bared teeth.
    const face = (dx: number, dy: number, col: string) => {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(-20 + dx, -10 + dy, 11, 6.5, -0.12, 0, TAU);
      c.ellipse(20 + dx, -10 + dy, 11, 6.5, 0.12, 0, TAU);
      c.fill();
      poly(c, [[-36 + dx, -22 + dy], [-8 + dx, -17 + dy], [-8 + dx, -21 + dy], [-34 + dx, -29 + dy]]);
      c.fill();
      poly(c, [[36 + dx, -22 + dy], [8 + dx, -17 + dy], [8 + dx, -21 + dy], [34 + dx, -29 + dy]]);
      c.fill();
      poly(c, [[-4 + dx, -14 + dy], [4 + dx, -14 + dy], [9 + dx, 11 + dy], [-9 + dx, 11 + dy]]);
      c.fill();
      c.beginPath();
      c.roundRect(-20 + dx, 19 + dy, 40, 14, 5);
      c.fill();
    };
    face(1.2, 1.4, 'rgba(255,240,190,0.75)');
    face(0, 0, '#3a1806');
    c.fillStyle = '#f2c566';
    for (let i = 0; i < 5; i++) c.fillRect(-17 + i * 7, 21.5, 5.6, 9);
    c.fillStyle = '#c98b36';
    poly(c, [[-2.4, -12], [2.4, -12], [5.6, 8], [-5.6, 8]]);
    c.fill();
    c.restore();
  }

  private drawSlingPlastic(c: Ctx, sling: [number, number][]): void {
    const [a, b, tip] = sling;
    const dir = tip[0] > a[0] ? 1 : -1;
    const tri: [number, number][] = [a, b, tip];
    c.save();
    c.translate(4, 7);
    poly(c, tri);
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.fill();
    c.restore();
    poly(c, tri);
    c.fillStyle = vgrad(c, a[1], tip[1], [[0, '#1f7a5c'], [0.55, '#0f4a3c'], [1, '#07231f']]);
    c.fill();
    c.save();
    c.clip();
    // Coiled serpent on the plastic.
    const cx = (a[0] + b[0] + tip[0]) / 3;
    const cy = (a[1] + b[1] + tip[1]) / 3 + 3;
    c.translate(cx, cy);
    c.scale(dir, 1);
    c.lineCap = 'round';
    for (const [w, col] of [
      [8, 'rgba(0,0,0,0.55)'],
      [6, '#d8b23c'],
      [2, '#fff0a8'],
    ] as const) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(-14, -34);
      c.bezierCurveTo(6, -24, -18, -12, -2, -4);
      c.bezierCurveTo(12, 4, -14, 12, 4, 17);
      c.stroke();
    }
    c.fillStyle = '#d8b23c';
    c.beginPath();
    c.ellipse(10, 20, 8, 5, 0.45, 0, TAU);
    c.fill();
    c.fillStyle = '#c21f16';
    c.beginPath();
    c.arc(12, 18.5, 1.5, 0, TAU);
    c.fill();
    c.restore();
    c.strokeStyle = '#ffe2a0';
    c.lineWidth = 2;
    c.lineJoin = 'round';
    poly(c, tri);
    c.stroke();
    for (const [x, y] of tri) {
      c.fillStyle = '#5c120c';
      c.beginPath();
      c.arc(x, y, 7, 0, TAU);
      c.fill();
      this.cap(c, x, y, 4);
    }
  }

  // ---------- ramp and apron ----------

  private drawRamp(c: Ctx, l: Layout): void {
    const { axis } = l;
    const { pts } = l.track;
    const off = (d: number) =>
      pts.map(([x, y], i): [number, number] => {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l = Math.hypot(dx, dy) || 1;
        return [x + (-dy / l) * d, y + (dx / l) * d];
      });
    // Cast shadow, then open sleepers so the table shows through.
    this.stroke(c, off(-14), 'rgba(0,0,0,0.38)', 5, 11, 15);
    this.stroke(c, off(14), 'rgba(0,0,0,0.38)', 5, 11, 15);
    for (let i = 2; i < pts.length - 1; i += 7) {
      const [x, y] = pts[i];
      const [nx, ny] = pts[i + 1];
      c.save();
      c.translate(x, y);
      c.rotate(Math.atan2(ny - y, nx - x));
      c.fillStyle = 'rgba(0,0,0,0.28)';
      c.fillRect(-3, -19, 7, 42);
      c.fillStyle = hgrad(c, -4, 4, [[0, '#d19a5a'], [0.4, '#8f5c2e'], [1, '#4c2c12']]);
      c.fillRect(-3.6, -21, 7.2, 42);
      c.fillStyle = 'rgba(40,20,6,0.8)';
      for (const d of [-14, 14]) {
        c.beginPath();
        c.arc(0, d + (d < 0 ? -4.4 : 4.4), 1.1, 0, TAU);
        c.fill();
      }
      c.restore();
    }
    for (const d of [-14, 14]) {
      const rail = off(d);
      this.stroke(c, rail, '#15181f', 6.5);
      this.stroke(c, rail, '#7f8a9e', 4.4);
      this.stroke(c, rail, '#eef3fb', 1.6, -0.8, -0.8);
    }
    // Entrance flap with chevrons.
    c.save();
    c.translate(axis.mx + axis.dx * (axis.len - 26), axis.my + axis.dy * (axis.len - 26));
    c.rotate(Math.atan2(axis.dy, axis.dx) + Math.PI / 2);
    c.fillStyle = vgrad(c, -7, 8, [[0, '#ffffff'], [0.3, '#b9c2d2'], [1, '#5f687a']]);
    c.fillRect(-25, -7, 50, 15);
    c.fillStyle = '#d2442e';
    for (let i = -2; i <= 2; i++) {
      poly(c, [[i * 10 - 4, 5], [i * 10, -3], [i * 10 + 4, 5], [i * 10, 1.5]]);
      c.fill();
    }
    c.restore();
  }

  /** What the flippers' keys or on-screen buttons are called. */
  private get flipNames(): [string, string] {
    return this.touch ? ['LEFT', 'RIGHT'] : ['L SHIFT', 'R SHIFT'];
  }

  /** Carved slabs at the bottom with a key cap for each flipper. */
  private drawApron(c: Ctx): void {
    const apron = (side: 1 | -1, title: string, key: string) => {
      const X = (x: number) => CX - side * (CX - x);
      const shape: [number, number][] = [[X(16), 1030], [X(150), 1030], [X(232), 1076], [X(232), 1104], [X(16), 1104]];
      poly(c, shape);
      c.fillStyle = vgrad(c, 1028, TABLE_H, [[0, '#4a2a1a'], [0.5, '#2a150e'], [1, '#150a08']]);
      c.fill();
      c.strokeStyle = '#2a1206';
      c.lineWidth = 5;
      c.stroke();
      c.strokeStyle = GOLD;
      c.lineWidth = 2;
      c.stroke();
      c.font = `bold 12px ${SERIF}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#ffd98c';
      c.fillText(title, X(82), 1046);
      this.keycap(c, X(82), 1077, key, 0);
      c.fillStyle = 'rgba(255,217,140,0.85)';
      c.font = `bold 9px ${SERIF}`;
      c.fillText('FLIP', X(158), 1077);
    };
    const [left, right] = this.flipNames;
    apron(1, 'TEMPLE OF THE', left);
    apron(-1, 'GOLDEN IDOL', right);
    // Plunger housing.
    c.fillStyle = '#120a08';
    c.fillRect(SHOOTER_X + 2, PLUNGER.top + 12, 36, TABLE_H - PLUNGER.top);
  }

  /** Keyboard key drawn on the apron; lights up while the key is held. */
  private keycap(c: Ctx, x: number, y: number, text: string, lit: number): void {
    const w = 96;
    const h = 30;
    const dy = lit * 2;
    c.fillStyle = 'rgba(0,0,0,0.6)';
    c.beginPath();
    c.roundRect(x - w / 2, y - h / 2 + 4, w, h, 6);
    c.fill();
    c.fillStyle = lit ? '#8a4a10' : '#6e6250';
    c.beginPath();
    c.roundRect(x - w / 2, y - h / 2 + 2, w, h, 6);
    c.fill();
    c.fillStyle = lit
      ? vgrad(c, y - h / 2, y + h / 2, [[0, '#fff4c8'], [1, '#ffb84a']])
      : vgrad(c, y - h / 2, y + h / 2, [[0, '#f4ead2'], [1, '#c2b392']]);
    c.beginPath();
    c.roundRect(x - w / 2 + 3, y - h / 2 - 1 + dy, w - 6, h - 4, 5);
    c.fill();
    c.font = `bold 14px ${SERIF}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#3a1c06';
    c.fillText(text, x, y - 2 + dy);
  }

  // ---------- lights ----------

  private glowSprite(color: string): HTMLCanvasElement {
    let g = this.glows.get(color);
    if (g) return g;
    g = document.createElement('canvas');
    g.width = g.height = 64;
    const c = g.getContext('2d')!;
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, `rgba(${color},0.9)`);
    grad.addColorStop(0.3, `rgba(${color},0.42)`);
    grad.addColorStop(0.65, `rgba(${color},0.12)`);
    grad.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
    this.glows.set(color, g);
    return g;
  }

  /** Additive light at a point. `rgb` is "r,g,b". */
  private drawGlow(c: Ctx, x: number, y: number, r: number, rgb: string, a: number): void {
    if (a <= 0.01) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha *= Math.min(1, a);
    c.drawImage(this.glowSprite(rgb), x - r, y - r, r * 2, r * 2);
    c.restore();
  }

  /** Cached artwork centred on (0,0), w × h table units. */
  private sprite(key: string, w: number, h: number, fn: (c: Ctx) => void): HTMLCanvasElement {
    let s = this.sprites.get(key);
    if (s) return s;
    const k = Math.max(1, this.scale * this.dpr);
    s = document.createElement('canvas');
    s.width = Math.ceil(w * k);
    s.height = Math.ceil(h * k);
    const c = s.getContext('2d')!;
    c.setTransform(k, 0, 0, k, (w * k) / 2, (h * k) / 2);
    fn(c);
    this.sprites.set(key, s);
    return s;
  }

  private stamp(c: Ctx, s: HTMLCanvasElement, x: number, y: number, w: number, h: number, a = 1): void {
    if (a <= 0.01) return;
    if (a < 1) {
      c.save();
      c.globalAlpha *= a;
      c.drawImage(s, x - w / 2, y - h / 2, w, h);
      c.restore();
    } else c.drawImage(s, x - w / 2, y - h / 2, w, h);
  }

  /** Round insert light. `on` is 0..1. */
  private insert(c: Ctx, x: number, y: number, r: number, rgb: string, on: number, text = ''): void {
    const w = r * 2 + 8;
    const art = (lit: boolean) => (q: Ctx) => {
      q.fillStyle = '#1a0d08';
      q.beginPath();
      q.arc(0, 0, r + 2.6, 0, TAU);
      q.fill();
      q.strokeStyle = lit ? '#fff0c4' : '#b98a44';
      q.lineWidth = 1.1;
      q.stroke();
      const g = q.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.08, 0, 0, r);
      if (lit) {
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.3, `rgb(${rgb})`);
        g.addColorStop(1, `rgb(${rgb.split(',').map((v) => Math.round(Number(v) * 0.72)).join(',')})`);
      } else {
        g.addColorStop(0, `rgb(${rgb.split(',').map((v) => Math.round(Number(v) * 0.5 + 24)).join(',')})`);
        g.addColorStop(1, `rgb(${rgb.split(',').map((v) => Math.round(Number(v) * 0.2 + 8)).join(',')})`);
      }
      q.fillStyle = g;
      q.beginPath();
      q.arc(0, 0, r, 0, TAU);
      q.fill();
      q.strokeStyle = lit ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.12)';
      q.lineWidth = 0.7;
      for (let i = 0; i < 6; i++) {
        q.beginPath();
        q.moveTo(0, 0);
        q.lineTo(Math.cos((i / 6) * TAU) * r, Math.sin((i / 6) * TAU) * r);
        q.stroke();
      }
      if (text) {
        q.font = `bold ${Math.round(r * 1.2)}px ${SERIF}`;
        q.textAlign = 'center';
        q.textBaseline = 'middle';
        q.fillStyle = lit ? '#2a1002' : '#ffe9b8';
        q.fillText(text, 0, r * 0.08);
      }
    };
    this.stamp(c, this.sprite(`i0|${rgb}|${r}|${text}`, w, w, art(false)), x, y, w, w);
    if (on > 0.03) {
      this.stamp(c, this.sprite(`i1|${rgb}|${r}|${text}`, w, w, art(true)), x, y, w, w, Math.min(1, on));
      this.drawGlow(c, x, y, r * 3.4, rgb, Math.min(1, on) * 0.75);
    }
  }

  private arrow(c: Ctx, { x, y, angle }: Mark, rgb: string, on: number): void {
    const art = (lit: boolean) => (q: Ctx) => {
      const shape = (g: number) => poly(q, [[20 + g * 1.4, 0], [-3, -14 - g], [-3, -6 - g * 0.6], [-17 - g, -6 - g * 0.6], [-17 - g, 6 + g * 0.6], [-3, 6 + g * 0.6], [-3, 14 + g]]);
      shape(3);
      q.fillStyle = '#1a0d08';
      q.fill();
      q.strokeStyle = lit ? '#fff0c4' : '#b98a44';
      q.lineWidth = 1.1;
      q.stroke();
      shape(0);
      const dim = rgb.split(',').map((v) => Math.round(Number(v) * 0.3 + 14)).join(',');
      q.fillStyle = lit ? hgrad(q, -17, 20, [[0, `rgb(${rgb})`], [0.7, '#ffffff'], [1, `rgb(${rgb})`]]) : `rgb(${dim})`;
      q.fill();
    };
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    this.stamp(c, this.sprite(`a0|${rgb}`, 54, 42, art(false)), 0, 0, 54, 42);
    if (on > 0.03) this.stamp(c, this.sprite(`a1|${rgb}`, 54, 42, art(true)), 0, 0, 54, 42, Math.min(1, on));
    c.restore();
    if (on > 0.03) this.drawGlow(c, x, y, 46, rgb, Math.min(1, on) * 0.7);
  }

  /** Flickering flames, pulsing crystals and drifting dust, in scene units. */
  private ambient(c: Ctx, sc: Scene, t: number, half: number, density: number, a: number, hidden = 0): void {
    const still = this.calm.matches;
    sc.lights.forEach((l, i) => {
      if (Math.abs(l.x) > half + l.r || Math.abs(l.x) + l.r < hidden) return;
      let v = 0.2;
      if (!still) {
        v =
          l.kind === 'flame'
            ? 0.2 + 0.09 * Math.sin(t * 11 + i * 2.1) + 0.07 * Math.sin(t * 17.3 + i * 5) + 0.05 * Math.sin(t * 29 + i)
            : 0.16 + 0.12 * Math.sin(t * 1.5 + i * 1.3);
      }
      this.drawGlow(c, l.x, l.y, l.r, l.rgb, v * a);
    });
    if (still) return;
    const d = DUST[sc.dust];
    const n = Math.round(d.n * density);
    for (let i = 0; i < n; i++) {
      const p = hash(i + 1);
      const q = hash(i + 51.7);
      const s = hash(i + 97.3);
      let x = (p * 2 - 1) * half;
      let y = q * SCENE_H;
      let r = 3 + s * 4;
      let v = 0.5;
      if (sc.dust === 'firefly') {
        x += Math.sin(t * (0.3 + s * 0.4) + i) * 34;
        y = 420 + q * 640 + Math.sin(t * (0.4 + p * 0.3) + i * 2) * 26;
        v = Math.max(0, Math.sin(t * (0.9 + s) + i * 1.7)) * 0.95;
        r = 5 + s * 5;
      } else if (sc.dust === 'ember') {
        const life = (q + t * (0.05 + s * 0.09)) % 1;
        y = 1000 - life * 800;
        x += Math.sin(t * 1.4 + i) * 18 + life * 30;
        v = (1 - life) * 0.95;
      } else if (sc.dust === 'spore') {
        const life = (q + t * (0.02 + s * 0.03)) % 1;
        y = 1050 - life * 950;
        x += Math.sin(t * 0.6 + i) * 24;
        v = Math.sin(Math.PI * life) * 0.6;
      } else if (sc.dust === 'mote') {
        const life = (q + t * (0.012 + s * 0.02)) % 1;
        y = 150 + life * 800;
        x += Math.sin(t * 0.4 + i) * 40;
        v = Math.sin(Math.PI * life) * 0.5;
      } else {
        v = Math.max(0, Math.sin(t * (1.3 + s * 1.5) + i * 2.3)) ** 6;
        r = 5 + s * 8;
      }
      if (Math.abs(x) + r > hidden) this.drawGlow(c, x, y, r, d.rgb, v * a);
    }
  }

  // ---------- frame ----------

  draw(t: number): void {
    if (this.rebuildAt && performance.now() >= this.rebuildAt) this.rebuild();
    const dt = Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    this.updateScene(t, dt);
    this.updateLayout(dt);

    const c = this.ctx;
    const g = this.game;
    const { parts, apron, art, oldArt } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#0b0705';
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!parts || !apron || !art) return;

    const sc = SCENES[this.scene];
    const k = this.scale * this.dpr;
    const tx = Math.round(this.ox * this.dpr);
    const ty = Math.round((this.oy + PANEL_H * this.scale) * this.dpr);
    this.drawBackdrop(c, sc, t);

    // Nudge shake.
    const shake = this.calm.matches ? 0 : g.flashAmt('nudge') * 30 * this.dpr;
    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    const sy = shake ? (Math.random() - 0.5) * shake : 0;
    c.setTransform(k, 0, 0, k, tx + sx, ty + sy);
    const put = (l: Layer | undefined, a = 1) => {
      if (!l || a <= 0) return;
      c.globalAlpha = a;
      c.drawImage(l.img, l.x, l.y, l.img.width / l.k, l.img.height / l.k);
      c.globalAlpha = 1;
    };
    // Nothing on the table may draw outside the cabinet.
    c.save();
    c.beginPath();
    c.rect(0, 0, TABLE_W, TABLE_H);
    c.clip();
    if (this.fade < 1) put(this.field.get(this.prevScene));
    put(this.field.get(this.scene), this.fade);
    c.save();
    c.beginPath();
    this.playfieldPath(c);
    c.clip();
    c.translate(CX, 0);
    this.ambient(c, sc, t, TABLE_W - CX, 1, this.fade);
    c.restore();
    if (g.multiball) this.drawBeams(c, t, sc.accent);
    put(parts);
    // For a new ball the old layout sinks away before the next one rises.
    const sink = Math.max(0, 1 - this.morph * 2.2);
    const rise = Math.min(1, Math.max(0, (this.morph - 0.4) / 0.6));
    if (oldArt) put(oldArt.pieces, sink);
    put(art.pieces, rise);

    const blink = (hz: number) => (Math.floor(t * hz) % 2 === 0 ? 1 : 0.12);
    this.drawInserts(c, blink);
    this.drawMechanisms(c);
    for (const [table, a] of [
      [oldArt?.table, sink],
      [art.table, rise],
    ] as const) {
      if (!table || a <= 0) continue;
      c.globalAlpha = a;
      this.drawShotLights(c, blink, table.layout);
      this.drawToys(c, t, table);
    }
    c.globalAlpha = 1;
    if (rise < 1 && !this.calm.matches) this.drawDust(c, art.table.layout, rise);
    for (const f of g.world.flippers) this.drawFlipper(c, f);
    this.drawBoulder(c);
    const riding = new Set(g.riders.map((r) => r.ball));
    for (const b of g.world.balls) if (!riding.has(b)) this.drawBall(c, b, sc.accent, b.held ? 0.6 : 1);

    if (oldArt) put(oldArt.ramp, sink);
    put(art.ramp, rise);
    put(apron);
    const [left, right] = this.flipNames;
    for (const [f, x, text] of [
      [g.parts.flipL, 82, left],
      [g.parts.flipR, 2 * CX - 82, right],
    ] as const) {
      if (f.pressed) {
        this.keycap(c, x, 1077, text, 1);
        this.drawGlow(c, x, 1077, 80, '255,190,90', 0.5);
      }
    }
    this.drawPlunger(c, t);
    for (const r of g.riders) this.drawCart(c, r.ball, r.s, sc.accent);

    // Flash lamps for big moments: one bright pulse that fades, no strobing.
    const big = Math.max(g.flashAmt('jackpot'), g.flashAmt('arkLanes') * 0.6, g.flashAmt('modeShot') * 0.5);
    if (big > 0) {
      c.fillStyle = `rgba(255,220,140,${Math.min(0.22, big * 0.15)})`;
      c.fillRect(0, 0, TABLE_W, TABLE_H);
    }
    if (g.tilted) {
      c.fillStyle = 'rgba(0,0,0,0.5)';
      c.fillRect(0, 0, TABLE_W, TABLE_H);
    }
    c.restore();

    c.setTransform(k, 0, 0, k, tx, Math.round(this.oy * this.dpr));
    this.drawPanel(c, t);
  }

  /** The scene behind the cabinet; only the parts the table doesn't cover. */
  private drawBackdrop(c: Ctx, sc: Scene, t: number): void {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const x0 = Math.ceil(this.ox * this.dpr) + 6;
    const x1 = Math.floor((this.ox + LOGICAL_W * this.scale) * this.dpr) - 6;
    const y0 = Math.ceil(this.oy * this.dpr) + 6;
    const y1 = Math.floor((this.oy + LOGICAL_H * this.scale) * this.dpr) - 6;
    const strips = [
      [0, 0, x0, H],
      [x1, 0, W - x1, H],
      [0, 0, W, y0],
      [0, y1, W, H - y1],
    ].filter(([, , w, h]) => w > 6 && h > 6);
    if (!strips.length) return;
    const put = (l: Layer | undefined, a: number) => {
      if (!l) return;
      const kx = l.img.width / W;
      const ky = l.img.height / H;
      c.globalAlpha = a;
      for (const [x, y, w, h] of strips) c.drawImage(l.img, x * kx, y * ky, w * kx, h * ky, x, y, w, h);
      c.globalAlpha = 1;
    };
    if (this.fade < 1) put(this.wide.get(this.prevScene), 1);
    put(this.wide.get(this.scene), this.fade);
    if (this.ox < 60) return;
    const s = (this.vh / SCENE_H) * this.dpr;
    c.setTransform(s, 0, 0, s, W / 2, 0);
    const half = this.vw / 2 / (this.vh / SCENE_H);
    // Skip lights and dust that would end up entirely behind the cabinet.
    const hidden = (LOGICAL_W / 2) * this.scale * (SCENE_H / this.vh);
    this.ambient(c, sc, t, half, half / 280, this.fade * 0.8, hidden);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Slow sweeping beams from the sun stone during multiball. */
  private drawBeams(c: Ctx, t: number, rgb: string): void {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(SUN.x, SUN.y, 40, SUN.x, SUN.y, 720);
    g.addColorStop(0, `rgba(${rgb},0.42)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    const spin = this.calm.matches ? 0 : t * 0.35;
    c.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = spin + (i / 9) * TAU;
      c.moveTo(SUN.x, SUN.y);
      c.lineTo(SUN.x + Math.cos(a - 0.11) * 760, SUN.y + Math.sin(a - 0.11) * 760);
      c.lineTo(SUN.x + Math.cos(a + 0.11) * 760, SUN.y + Math.sin(a + 0.11) * 760);
      c.closePath();
    }
    c.fill();
    c.restore();
  }

  private drawPanel(c: Ctx, t: number): void {
    c.fillStyle = vgrad(c, 0, PANEL_H, [[0, '#4a2412'], [0.5, '#2a120a'], [1, '#170a06']]);
    c.fillRect(0, 0, LOGICAL_W, PANEL_H);
    // Bevelled gold frame.
    for (const [o, w, col] of [
      [4, 5, '#6b4718'],
      [4, 2.5, '#ffe0a0'],
      [9, 2, '#3a2008'],
    ] as const) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      c.roundRect(o, o, LOGICAL_W - o * 2, PANEL_H - o * 2, 6);
      c.stroke();
    }
    this.dmd.compose(this.game, t, this.calm.matches, this.touch);
    const m = c.getTransform();
    const x0 = 14;
    const y0 = 9;
    const w = LOGICAL_W - 28;
    const h = w / 4;
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.dmd.draw(c, m.a * x0 + m.e, m.d * y0 + m.f, m.a * w, m.d * h);
    c.setTransform(m);
    // Glass sheen.
    c.fillStyle = 'rgba(255,255,255,0.035)';
    poly(c, [[x0, y0], [x0 + w * 0.62, y0], [x0 + w * 0.5, y0 + h], [x0, y0 + h]]);
    c.fill();
    for (const [x, y] of [
      [8, 8],
      [LOGICAL_W - 8, 8],
      [8, PANEL_H - 8],
      [LOGICAL_W - 8, PANEL_H - 8],
    ])
      this.cap(c, x, y, 4);
  }

  private drawInserts(c: Ctx, blink: (hz: number) => number): void {
    const g = this.game;
    const m = g.mode;
    const shots = m?.def.shots ?? [];

    // Bonus multiplier row.
    for (let i = 0; i < 5; i++) this.insert(c, 224 + i * 28, 901, 9, '255,130,50', g.bonusX >= i + 2 ? 1 : 0, `${i + 2}`);

    // Shoot again / ball save.
    const save = g.ballSave > 0 && g.phase === 'play' && !g.tilted;
    this.insert(c, CX, 959, 10, '255,60,50', g.extraBalls > 0 ? 1 : save ? blink(g.ballSave < 3 ? 8 : 3) : 0);

    // Adventure lights around the sun stone.
    MODES.forEach((md, i) => {
      const a = -Math.PI / 2 + (i * TAU) / MODES.length + Math.PI / 4;
      const active = m?.def.id === md.id;
      const on = active ? blink(5) : g.modesDone.has(md.id) ? 1 : 0;
      this.insert(c, SUN.x + Math.cos(a) * 70, SUN.y + Math.sin(a) * 70, 12, '110,215,255', on, md.name.split(' ').pop()![0]);
    });
    // Idol eyes: final adventure ready or running.
    const eyes = m?.def.id === 'grail' ? blink(6) : g.modesDone.size >= MODES.length ? blink(2) : 0;
    for (const s of [-1, 1]) this.drawGlow(c, SUN.x + s * 20, SUN.y - 10, 26, '255,40,30', eyes);

    // Orbit arrows, aimed along the natural shot from each flipper.
    const orbitOn = shots.includes('orbit') ? blink(4) : 0;
    this.arrow(c, { x: 116, y: 712, angle: -2.21 }, '255,225,110', Math.max(orbitOn, g.flashAmt('orbitL')));
    this.arrow(c, { x: 444, y: 712, angle: -0.93 }, '255,225,110', Math.max(orbitOn, g.flashAmt('orbitR')));

    // Kickback and lane rollovers.
    this.insert(c, 39, 948, 8, '255,70,50', g.kickback ? (g.flashAmt('kickback') ? blink(10) : 1) : 0);
    for (const [key, ro] of Object.entries(ROLLOVERS)) this.insert(c, ro.x, ro.y + 26, 6, '255,240,200', g.flashAmt(key) * 2);
  }

  /** The lights that belong to a layout: top lanes, shots, locks and H-A-T. */
  private drawShotLights(c: Ctx, blink: (hz: number) => number, l: Layout): void {
    const g = this.game;
    const m = g.mode;
    const shots = m?.def.shots ?? [];
    const plunging = g.ballToLaunch() !== null;

    // A-R-K top lanes.
    l.lanes.forEach((x, i) => {
      let on = g.lanes[i] ? 1 : 0;
      if (g.skillLane === i && plunging) on = blink(4);
      on = Math.max(on, g.flashAmt(`lane${i}`) * 2);
      this.insert(c, x, 124, 11, '255,190,70', on, 'ARK'[i]);
    });

    // Shot arrows.
    let rampOn = 0;
    let rampRgb = '255,225,110';
    if (g.multiball) {
      rampOn = blink(6);
      rampRgb = '255,70,50';
    } else if (shots.includes('ramp')) rampOn = blink(4);
    const { mx, my, dx, dy } = l.axis;
    const at = l.ramp.light ?? -44;
    this.arrow(c, { x: mx + dx * at, y: my + dy * at, angle: Math.atan2(dy, dx) }, rampRgb, Math.max(rampOn, g.flashAmt('ramp')));

    let scoopOn = 0;
    let scoopRgb = '110,215,255';
    if (g.superLit) {
      scoopOn = blink(8);
      scoopRgb = '255,70,50';
    } else if (g.extraLit) {
      scoopOn = blink(3);
      scoopRgb = '255,150,40';
    } else if (g.lockLit && !g.multiball) {
      scoopOn = blink(3);
      scoopRgb = '80,170,255';
    } else if (!m && !g.multiball && g.phase === 'play') scoopOn = 0.25 + 0.75 * blink(1.5);
    else if (shots.includes('scoop')) scoopOn = blink(4);
    this.arrow(c, l.arrows.scoop, scoopRgb, Math.max(scoopOn, g.flashAmt('scoop')));

    // Idol lock lights.
    for (let i = 0; i < 3; i++) this.insert(c, l.signs.locks[0] + (i - 1) * 22, l.signs.locks[1], 7, '80,170,255', g.locked > i || g.multiball ? 1 : 0);

    this.arrow(c, l.arrows.drops, '120,255,120', shots.includes('drop') ? blink(4) : 0);

    // H-A-T standup lights, on the side the player shoots from.
    const { a, b, shift = 0 } = l.stand;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    standups(l).forEach((s, i) => {
      this.insert(c, (s.ax + s.bx) / 2 + nx * 23 + ny * shift, (s.ay + s.by) / 2 + ny * 23 - nx * shift, 8, '255,210,60', g.hat[i] ? 1 : g.flashAmt(`stand${i}`) * 2, 'HAT'[i]);
    });
  }

  /** Moving parts that are the same in every layout: slingshots and spinner. */
  private drawMechanisms(c: Ctx): void {
    const g = this.game;

    // Slingshot rubbers bulge when they fire.
    for (const [sling, id] of [
      [SLING_L, 'slingL'],
      [SLING_R, 'slingR'],
    ] as const) {
      const [a, , tip] = sling;
      const fl = g.flashAmt(id) / 0.15;
      const mx = (a[0] + tip[0]) / 2;
      const my = (a[1] + tip[1]) / 2;
      const nx = id === 'slingL' ? 0.9 : -0.9;
      const bulge = fl * 9;
      for (const [w, col, o] of [
        [7, '#4a0c08', 0],
        [5, fl > 0 ? '#ff8a5a' : '#d23a28', 0],
        [1.4, 'rgba(255,220,200,0.8)', -1.2],
      ] as const) {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(a[0], a[1] + o);
        c.quadraticCurveTo(mx + nx * bulge, my - 0.45 * bulge + o, tip[0], tip[1] + o);
        c.stroke();
      }
      if (fl > 0) this.drawGlow(c, mx, my, 70, '255,140,70', fl);
    }

    // Spinner.
    const y = SPINNER.y;
    this.stroke(c, [[SPINNER.x0 + 3, y], [SPINNER.x1 - 3, y]], '#d8dee8', 2);
    const h = Math.cos(g.spinnerAngle) * 11;
    const hh = Math.max(1.6, Math.abs(h));
    c.fillStyle = vgrad(c, y - hh / 2, y + hh / 2, h > 0 ? [[0, '#fff2b4'], [1, '#c08a2c']] : [[0, '#c23a2c'], [1, '#6a140e']]);
    c.fillRect(SPINNER.x0 + 5, y - hh / 2, SPINNER.x1 - SPINNER.x0 - 10, hh);
    if (Math.abs(g.spinnerVel) > 3) this.drawGlow(c, 41, y, 40, '255,220,120', 0.5);
  }

  private drawToys(c: Ctx, t: number, table: TableParts): void {
    const g = this.game;
    const { layout, drops } = table;

    // Pop bumpers: sun-disc caps over a ring of red glass.
    const bumper = (lit: boolean) => (q: Ctx) => {
      shade(q, 4, 7, 38, 0.75);
      q.fillStyle = '#15100e';
      q.beginPath();
      q.arc(0, 0, 27, 0, TAU);
      q.fill();
      q.strokeStyle = '#d8dee8';
      q.lineWidth = 1.6;
      q.stroke();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        q.fillStyle = lit ? (i % 2 ? '#fff0b8' : '#ffc060') : i % 2 ? '#e2412c' : '#8f1a12';
        q.beginPath();
        q.arc(0, 0, 25, a, a + TAU / 16 - 0.04);
        q.arc(0, 0, 18, a + TAU / 16 - 0.04, a, true);
        q.fill();
      }
      const cap = q.createRadialGradient(-6, -8, 1, 0, 0, 20);
      cap.addColorStop(0, '#ffffff');
      cap.addColorStop(0.25, lit ? '#fff6c8' : '#ffe08c');
      cap.addColorStop(0.7, lit ? '#ffcf50' : '#d2952e');
      cap.addColorStop(1, lit ? '#c98820' : '#6b430f');
      q.fillStyle = cap;
      q.beginPath();
      q.arc(0, 0, 18.5, 0, TAU);
      q.fill();
      q.strokeStyle = '#4a2a08';
      q.lineWidth = 1.2;
      q.stroke();
      q.fillStyle = 'rgba(90,48,6,0.85)';
      for (let i = 0; i < 12; i++) {
        q.save();
        q.rotate((i / 12) * TAU);
        poly(q, [[-2, -13], [0, -17], [2, -13]]);
        q.fill();
        q.restore();
      }
      q.beginPath();
      q.arc(0, 0, 11.5, 0, TAU);
      q.strokeStyle = 'rgba(90,48,6,0.8)';
      q.stroke();
      q.fillStyle = '#3a1a02';
      q.fillRect(-7.5, -4.5, 5.5, 3);
      q.fillRect(2, -4.5, 5.5, 3);
      q.fillRect(-1.2, -2, 2.4, 5);
      q.fillRect(-5, 5, 10, 2);
    };
    const offS = this.sprite('bump0', 82, 82, bumper(false));
    const onS = this.sprite('bump1', 82, 82, bumper(true));
    layout.bumpers.forEach((bp, i) => {
      const fl = Math.min(1, g.flashAmt(`bumper${i}`) / 0.18);
      this.stamp(c, offS, bp.x, bp.y, 82, 82);
      this.stamp(c, onS, bp.x, bp.y, 82, 82, fl);
      const idle = this.calm.matches ? 0.26 : 0.22 + 0.08 * Math.sin(t * 2 + i * 2.1);
      this.drawGlow(c, bp.x, bp.y, 62 + fl * 46, '255,190,90', idle + fl * 0.9);
      if (fl > 0) {
        c.strokeStyle = `rgba(255,236,170,${fl * 0.8})`;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(bp.x, bp.y, 28 + (1 - fl) * 26, 0, TAU);
        c.stroke();
      }
    });

    // Drop targets: stone tablets carved with a serpent.
    const tablet = this.sprite('drop', 40, 30, (q) => {
      shade(q, 2, 6, 22, 0.7, 0.6);
      q.fillStyle = '#4a4436';
      q.beginPath();
      q.roundRect(-14, -8, 28, 18, 3);
      q.fill();
      q.fillStyle = vgrad(q, -10, 6, [[0, '#fff6da'], [0.5, '#d9c796'], [1, '#a08c5c']]);
      q.beginPath();
      q.roundRect(-14, -10, 28, 16, 3);
      q.fill();
      q.lineCap = 'round';
      for (const [w, col, o] of [
        [3.4, 'rgba(255,255,255,0.8)', 0.9],
        [3, '#1f6a34', 0],
      ] as const) {
        q.strokeStyle = col;
        q.lineWidth = w;
        q.beginPath();
        q.moveTo(-10, 1 + o);
        q.bezierCurveTo(-5, -9 + o, -1, 7 + o, 6, -3 + o);
        q.stroke();
      }
      q.fillStyle = '#1f6a34';
      q.beginPath();
      q.arc(8, -4, 2.8, 0, TAU);
      q.fill();
      q.fillStyle = '#d02a1c';
      q.fillRect(8.4, -5.2, 1.5, 1.5);
    });
    layout.drops.forEach((d, i) => {
      c.save();
      c.translate(d.x, d.y);
      c.rotate(d.angle);
      if (drops[i].enabled) this.stamp(c, tablet, 0, 0, 40, 30);
      else {
        c.fillStyle = '#060304';
        c.beginPath();
        c.roundRect(-14, -3.5, 28, 7, 3);
        c.fill();
        c.strokeStyle = 'rgba(224,171,74,0.5)';
        c.lineWidth = 1;
        c.stroke();
      }
      c.restore();
      this.drawGlow(c, d.x, d.y, 40, '120,255,120', g.flashAmt(`drop${i}`) * 2);
    });

    // H-A-T standups.
    standups(layout).forEach((s, i) => {
      const hit = g.flashAmt(`stand${i}`);
      const l: [number, number][] = [[s.ax, s.ay], [s.bx, s.by]];
      this.stroke(c, l, 'rgba(0,0,0,0.55)', 13, 3, 5);
      this.stroke(c, l, '#5a3408', 11);
      this.stroke(c, l, hit ? '#fff8c8' : '#f0bc3c', 8);
      this.stroke(c, l, '#fff2b8', 2, -1.6, -1.6);
      if (hit) this.drawGlow(c, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 44, '255,220,100', hit * 2.4);
    });

    // Idol scoop: a golden mouth around the hole.
    const mouth = this.sprite('scoop', 74, 74, (q) => {
      shade(q, 3, 6, 36, 0.7);
      const gd = q.createLinearGradient(-22, -22, 22, 22);
      gd.addColorStop(0, '#fff2bc');
      gd.addColorStop(0.45, '#dca03a');
      gd.addColorStop(1, '#5e370c');
      q.fillStyle = gd;
      q.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        const rr = i % 2 ? 24 : 29;
        if (i) q.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else q.moveTo(rr, 0);
      }
      q.closePath();
      q.fill();
      q.strokeStyle = '#4a2a08';
      q.lineWidth = 1.2;
      q.stroke();
      const hole = q.createRadialGradient(0, 3, 2, 0, 0, SCOOP_R + 2);
      hole.addColorStop(0, '#000000');
      hole.addColorStop(0.75, '#0c0402');
      hole.addColorStop(1, '#4a1c08');
      q.fillStyle = hole;
      q.beginPath();
      q.arc(0, 0, SCOOP_R + 1, 0, TAU);
      q.fill();
      q.fillStyle = '#fff4d4';
      for (let i = 0; i < 12; i++) {
        q.save();
        q.rotate((i / 12) * TAU);
        poly(q, [[-3, -SCOOP_R - 1], [0, -SCOOP_R + 5], [3, -SCOOP_R - 1]]);
        q.fill();
        q.restore();
      }
    });
    const { scoop } = layout;
    this.stamp(c, mouth, scoop.x, scoop.y, 74, 74);
    const waiting = g.phase === 'play' && !g.mode && !g.multiball ? 0.35 : 0;
    this.drawGlow(c, scoop.x, scoop.y, 34 + g.flashAmt('scoop') * 40, '255,180,70', waiting + g.flashAmt('scoop'));

  }

  /** Stone dust thrown up where the parts of a new layout rise. */
  private drawDust(c: Ctx, l: Layout, rise: number): void {
    const { mouth, end } = l.ramp;
    const spots: Pt[] = [...l.bumpers, ...l.drops, l.scoop].map((p): Pt => [p.x, p.y]);
    const a = Math.sin(Math.PI * rise) * 0.5;
    [...spots, ...mouth, ...end, l.stand.a, l.stand.b].forEach(([x, y], i) => {
      for (let k = 0; k < 3; k++) {
        const dir = hash(i * 3 + k) * TAU;
        const d = (10 + hash(i + k * 17) * 26) * rise;
        this.drawGlow(c, x + Math.cos(dir) * d, y + Math.sin(dir) * d - rise * 10, 16 + rise * 22, '222,190,140', a);
      }
    });
  }

  private drawBoulder(c: Ctx): void {
    const bo = this.game.parts.boulder;
    if (!bo.enabled) return;
    const rock = this.sprite('boulder', 56, 56, (q) => {
      const r = rng(3);
      q.beginPath();
      q.arc(0, 0, bo.r, 0, TAU);
      // Paler than the painted boulder behind it, so the one to dodge stands out.
      q.fillStyle = '#b4b0a4';
      q.fill();
      q.clip();
      facets(q, r, 60, (p) => [(p() - 0.5) * 52, (p() - 0.5) * 52], 9, '#fffaf0', '#5a5650', 0.4);
      q.strokeStyle = 'rgba(30,14,6,0.75)';
      q.lineWidth = 1.8;
      q.beginPath();
      q.moveTo(-18, -8);
      q.lineTo(-4, 1);
      q.lineTo(10, -6);
      q.lineTo(20, 2);
      q.moveTo(-4, 1);
      q.lineTo(1, 14);
      q.lineTo(-6, 22);
      q.moveTo(10, -6);
      q.lineTo(8, -20);
      q.stroke();
    });
    shade(c, bo.x + 7, bo.y + 13, bo.r + 12, 0.8);
    c.save();
    c.translate(bo.x, bo.y);
    c.rotate(bo.x / bo.r);
    this.stamp(c, rock, 0, 0, 56, 56);
    c.restore();
    const lit = c.createRadialGradient(bo.x - 9, bo.y - 11, 2, bo.x, bo.y, bo.r);
    lit.addColorStop(0, 'rgba(255,240,205,0.55)');
    lit.addColorStop(0.45, 'rgba(0,0,0,0)');
    lit.addColorStop(1, 'rgba(10,2,0,0.4)');
    c.fillStyle = lit;
    c.beginPath();
    c.arc(bo.x, bo.y, bo.r, 0, TAU);
    c.fill();
    c.strokeStyle = '#ffe9b8';
    c.lineWidth = 2;
    c.stroke();
    this.drawGlow(c, bo.x, bo.y, 60, '255,190,110', this.game.flashAmt('boulder') * 2.4);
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
    path(5, 8, 1);
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.fill();
    path(0, 0, 0);
    c.fillStyle = vgrad(c, f.py - 14, f.py + 14, [[0, '#ff6a4a'], [0.5, '#c22a1c'], [1, '#6a100a']]);
    c.fill();
    path(0, 0, -3);
    c.fillStyle = vgrad(c, f.py - 12, f.py + 12, [[0, '#fff8dc'], [0.5, '#f0c868'], [1, '#a06a20']]);
    c.fill();
    // Inlaid stripe toward the tip.
    c.strokeStyle = 'rgba(120,60,10,0.75)';
    c.lineWidth = 2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(f.px + (f.tipX - f.px) * 0.24, f.py + (f.tipY - f.py) * 0.24);
    c.lineTo(f.px + (f.tipX - f.px) * 0.86, f.py + (f.tipY - f.py) * 0.86);
    c.stroke();
    this.cap(c, f.px, f.py, 5.5);
    if (f.pressed) this.drawGlow(c, (f.px + f.tipX) / 2, (f.py + f.tipY) / 2, 58, '255,190,90', 0.35);
  }

  private drawBall(c: Ctx, b: Ball, accent: string, alpha = 1): void {
    c.save();
    c.globalAlpha = alpha;
    // Streak behind a fast ball, so it is easy to follow over the painting.
    const v = Math.hypot(b.vx, b.vy);
    if (v > 500 && !b.held) {
      const n = Math.min(46, (v - 400) * 0.026);
      const ex = b.x - (b.vx / v) * n;
      const ey = b.y - (b.vy / v) * n;
      const st = c.createLinearGradient(b.x, b.y, ex, ey);
      st.addColorStop(0, 'rgba(255,255,255,0.4)');
      st.addColorStop(1, 'rgba(255,255,255,0)');
      c.strokeStyle = st;
      c.lineWidth = b.r * 1.5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(b.x, b.y);
      c.lineTo(ex, ey);
      c.stroke();
    }
    shade(c, b.x + 4, b.y + 6, b.r * 1.7, 0.75);
    c.fillStyle = '#0d0f14';
    c.beginPath();
    c.arc(b.x, b.y, b.r + 0.8, 0, TAU);
    c.fill();
    const g = c.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.08, b.x, b.y, b.r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.3, '#eef2f8');
    g.addColorStop(0.62, '#a4adbc');
    g.addColorStop(0.85, '#4e5666');
    g.addColorStop(1, '#9aa4b6');
    c.fillStyle = g;
    c.beginPath();
    c.arc(b.x, b.y, b.r, 0, TAU);
    c.fill();
    // The scene's key colour reflected in the lower half.
    c.fillStyle = `rgba(${accent},0.42)`;
    c.beginPath();
    c.ellipse(b.x + 1, b.y + b.r * 0.48, b.r * 0.72, b.r * 0.32, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(b.x - b.r * 0.38, b.y - b.r * 0.42, b.r * 0.2, 0, TAU);
    c.fill();
    c.restore();
  }

  private drawCart(c: Ctx, b: Ball, s: number, accent: string): void {
    const { pts, length } = this.game.layout.track;
    const i = Math.min(pts.length - 2, Math.floor((s / length) * (pts.length - 1)));
    const a = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
    const cart = this.sprite('cart', 54, 54, (q) => {
      shade(q, 6, 9, 26, 0.7);
      q.fillStyle = '#0e1016';
      for (const wx of [-11, 11]) for (const wy of [-15, 15]) q.fillRect(wx - 5, wy - 3, 10, 6);
      q.fillStyle = vgrad(q, -14, 14, [[0, '#d79a58'], [0.5, '#8a5428'], [1, '#4a2810']]);
      q.beginPath();
      q.roundRect(-18, -14, 36, 28, 4);
      q.fill();
      q.strokeStyle = '#c4ccd8';
      q.lineWidth = 2.4;
      q.stroke();
      q.fillStyle = '#1c0e06';
      q.beginPath();
      q.roundRect(-14, -10, 28, 20, 3);
      q.fill();
      q.fillStyle = '#eef2f8';
      for (const rx of [-15.5, 0, 15.5]) for (const ry of [-12, 12]) q.fillRect(rx - 1, ry - 1, 2, 2);
    });
    c.save();
    c.translate(b.x, b.y);
    c.rotate(a);
    this.stamp(c, cart, 0, 0, 54, 54);
    c.restore();
    this.drawGlow(c, b.x + Math.cos(a) * 30, b.y + Math.sin(a) * 30, 44, '255,230,160', 0.8);
    this.drawBall(c, b, accent);
  }

  private drawPlunger(c: Ctx, t: number): void {
    const p = this.game.plungerPower;
    const top = PLUNGER.top + 2 + p * 34;
    c.fillStyle = hgrad(c, PLUNGER.x - 4, PLUNGER.x + 4, [[0, '#5a6272'], [0.4, '#eef2f8'], [1, '#5a6272']]);
    c.fillRect(PLUNGER.x - 4, top, 8, TABLE_H - top);
    c.strokeStyle = '#d0d6e2';
    c.lineWidth = 1.8;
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
    c.fillStyle = vgrad(c, top, top + 9, [[0, '#ff7a5a'], [1, '#8a1c12']]);
    c.beginPath();
    c.roundRect(PLUNGER.x - 13, top, 26, 9, 3);
    c.fill();
    if (this.game.plungerCharging) {
      c.fillStyle = 'rgba(8,4,12,0.8)';
      c.fillRect(SHOOTER_X + 6, PLUNGER.top - 192, 8, 124);
      c.fillStyle = mix('#ffd84a', '#ff2a1a', p);
      c.fillRect(SHOOTER_X + 7, PLUNGER.top - 69 - p * 122, 6, p * 122);
    } else if (this.game.phase === 'play' && this.game.ballToLaunch() && Math.floor(t * 2) % 2 === 0) {
      this.plaque(c, `HOLD ${this.flipNames[1]}`, PLUNGER.x, 930, 11, -Math.PI / 2);
    }
  }
}
