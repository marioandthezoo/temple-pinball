// Small, deterministic 2D pinball physics: balls against capsule segments,
// circles (static or kinematic), rotating tapered flippers and each other.
// Units are table units (~1 mm) and seconds.

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Held by a mechanism (ramp ride, scoop, plunger lock) — no physics. */
  held: boolean;
  /** Previous-substep position, used by line-crossing sensors. */
  px: number;
  py: number;
  /** Visual spin angle, purely cosmetic. */
  spin: number;
}

export interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Capsule radius (wall half-thickness). */
  r: number;
  e: number;
  id?: string;
  /** Collide only when the ball centre is on the normal side (nx, ny). */
  oneWay?: boolean;
  /** Extra outward speed added on a firm hit (slingshot). */
  kick?: number;
  enabled: boolean;
  nx: number;
  ny: number;
}

export interface Circ {
  x: number;
  y: number;
  r: number;
  e: number;
  id?: string;
  kick?: number;
  enabled: boolean;
  /** Kinematic velocity (moving obstacles). */
  vx: number;
  vy: number;
}

export interface Hit {
  id: string;
  ball: Ball;
  /** Approach speed along the contact normal. */
  speed: number;
  x: number;
  y: number;
}

export class Flipper {
  angle: number;
  w = 0;
  pressed = false;
  constructor(
    public px: number,
    public py: number,
    public len: number,
    public r0: number,
    public r1: number,
    public rest: number,
    public up: number,
    public id: string,
    public speedUp = 40,
    public speedDown = 22,
  ) {
    this.angle = rest;
  }

  get tipX(): number {
    return this.px + Math.cos(this.angle) * this.len;
  }
  get tipY(): number {
    return this.py + Math.sin(this.angle) * this.len;
  }

  update(dt: number): void {
    const target = this.pressed ? this.up : this.rest;
    const diff = target - this.angle;
    const speed = this.pressed ? this.speedUp : this.speedDown;
    const maxStep = speed * dt;
    const prev = this.angle;
    if (Math.abs(diff) <= maxStep) this.angle = target;
    else this.angle += Math.sign(diff) * maxStep;
    this.w = (this.angle - prev) / dt;
  }
}

export function makeSeg(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  opts: Partial<Pick<Seg, 'r' | 'e' | 'id' | 'oneWay' | 'kick'>> = {},
): Seg {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  return {
    ax,
    ay,
    bx,
    by,
    r: opts.r ?? 3,
    e: opts.e ?? 0.45,
    id: opts.id,
    oneWay: opts.oneWay,
    kick: opts.kick,
    enabled: true,
    // Left-hand normal of a→b in screen coordinates.
    nx: -dy / len,
    ny: dx / len,
  };
}

export function makeCirc(
  x: number,
  y: number,
  r: number,
  opts: Partial<Pick<Circ, 'e' | 'id' | 'kick'>> = {},
): Circ {
  return { x, y, r, e: opts.e ?? 0.5, id: opts.id, kick: opts.kick, enabled: true, vx: 0, vy: 0 };
}

const FRICTION = 0.06;
const MAX_SPEED = 4200;

export class World {
  segs: Seg[] = [];
  circs: Circ[] = [];
  flippers: Flipper[] = [];
  balls: Ball[] = [];
  gravity = 2000;
  /** Rolling resistance per second. */
  damping = 0.12;
  private hits: Hit[] = [];

  /**
   * Advance the simulation. `perSubstep` runs after every substep so game
   * code can test sensors and apply zone forces without tunnelling.
   */
  step(dt: number, perSubstep?: (h: number) => void): Hit[] {
    this.hits = [];
    if (dt <= 0) return this.hits; // two frames can carry the same time
    let maxV = 0;
    for (const b of this.balls) maxV = Math.max(maxV, Math.hypot(b.vx, b.vy));
    // Steps of the same length at any screen refresh rate, or a flip would send
    // the ball a different way on a faster screen. Finer while a flipper moves,
    // or it would sweep through balls.
    let rate = 720;
    for (const f of this.flippers) if (f.w !== 0 || f.pressed !== (f.angle === f.up)) rate = 1440;
    const steps = Math.min(48, Math.max(1, Math.ceil(dt * rate - 0.01), Math.ceil((maxV * dt) / 3)));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const f of this.flippers) f.update(h);
      for (const c of this.circs) {
        c.x += c.vx * h;
        c.y += c.vy * h;
      }
      const damp = Math.max(0, 1 - this.damping * h);
      for (const b of this.balls) {
        b.px = b.x;
        b.py = b.y;
        if (b.held) continue;
        b.vy += this.gravity * h;
        b.vx *= damp;
        b.vy *= damp;
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > MAX_SPEED) {
          b.vx *= MAX_SPEED / sp;
          b.vy *= MAX_SPEED / sp;
        }
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.spin += (sp * h) / b.r;
      }
      for (const b of this.balls) {
        if (b.held) continue;
        for (const sg of this.segs) if (sg.enabled) this.collideSeg(b, sg);
        for (const c of this.circs) if (c.enabled) this.collideCirc(b, c);
        for (const f of this.flippers) this.collideFlipper(b, f);
      }
      for (let i = 0; i < this.balls.length; i++) {
        for (let j = i + 1; j < this.balls.length; j++) {
          this.collideBalls(this.balls[i], this.balls[j]);
        }
      }
      perSubstep?.(h);
    }
    return this.hits;
  }

  private resolve(
    b: Ball,
    nx: number,
    ny: number,
    pen: number,
    e: number,
    svx: number,
    svy: number,
    id: string | undefined,
    kick: number | undefined,
  ): void {
    b.x += nx * pen;
    b.y += ny * pen;
    const rvx = b.vx - svx;
    const rvy = b.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;
    const tx = -ny;
    const ty = nx;
    const vt = rvx * tx + rvy * ty;
    // Soft contacts (resting/rolling) get no bounce, which stops jitter.
    const bounce = -vn < 60 ? 0 : e;
    let outN = -vn * bounce;
    if (kick && -vn > 120) outN += kick;
    const newVt = vt * (1 - FRICTION * Math.min(1, -vn / 400));
    b.vx = svx + nx * outN + tx * newVt;
    b.vy = svy + ny * outN + ty * newVt;
    if (id) this.hits.push({ id, ball: b, speed: -vn, x: b.x - nx * b.r, y: b.y - ny * b.r });
    else if (-vn > 150) this.hits.push({ id: 'wall', ball: b, speed: -vn, x: b.x - nx * b.r, y: b.y - ny * b.r });
  }

  private collideSeg(b: Ball, s: Seg): void {
    const abx = s.bx - s.ax;
    const aby = s.by - s.ay;
    const len2 = abx * abx + aby * aby || 1;
    let t = ((b.x - s.ax) * abx + (b.y - s.ay) * aby) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = s.ax + abx * t;
    const qy = s.ay + aby * t;
    let dx = b.x - qx;
    let dy = b.y - qy;
    const minD = b.r + s.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD) return;
    if (s.oneWay) {
      const side = (b.x - s.ax) * s.nx + (b.y - s.ay) * s.ny;
      if (side < 0) return;
    }
    let d = Math.sqrt(d2);
    if (d < 1e-6) {
      dx = s.nx;
      dy = s.ny;
      d = 1;
    }
    this.resolve(b, dx / d, dy / d, minD - d, s.e, 0, 0, s.id, s.kick);
  }

  private collideCirc(b: Ball, c: Circ): void {
    let dx = b.x - c.x;
    let dy = b.y - c.y;
    const minD = b.r + c.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD) return;
    let d = Math.sqrt(d2);
    if (d < 1e-6) {
      dx = 0;
      dy = -1;
      d = 1;
    }
    this.resolve(b, dx / d, dy / d, minD - d, c.e, c.vx, c.vy, c.id, c.kick);
  }

  private collideFlipper(b: Ball, f: Flipper): void {
    const tx = f.tipX;
    const ty = f.tipY;
    const abx = tx - f.px;
    const aby = ty - f.py;
    const len2 = abx * abx + aby * aby;
    let t = ((b.x - f.px) * abx + (b.y - f.py) * aby) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = f.px + abx * t;
    const qy = f.py + aby * t;
    const rr = f.r0 + (f.r1 - f.r0) * t;
    let dx = b.x - qx;
    let dy = b.y - qy;
    const minD = b.r + rr;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD) return;
    let d = Math.sqrt(d2);
    if (d < 1e-6) {
      dx = 0;
      dy = -1;
      d = 1;
    }
    const nx = dx / d;
    const ny = dy / d;
    // Surface velocity of the flipper at the contact point (ω × r).
    const cx = b.x - nx * b.r - f.px;
    const cy = b.y - ny * b.r - f.py;
    const svx = -f.w * cy;
    const svy = f.w * cx;
    this.resolve(b, nx, ny, minD - d, 0.32, svx, svy, f.id, undefined);
  }

  private collideBalls(a: Ball, b: Ball): void {
    if (a.held || b.held) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const minD = a.r + b.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD || d2 < 1e-9) return;
    const d = Math.sqrt(d2);
    const nx = dx / d;
    const ny = dy / d;
    const pen = (minD - d) / 2;
    a.x -= nx * pen;
    a.y -= ny * pen;
    b.x += nx * pen;
    b.y += ny * pen;
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn >= 0) return;
    const j = (-(1 + 0.92) * vn) / 2;
    a.vx -= j * nx;
    a.vy -= j * ny;
    b.vx += j * nx;
    b.vy += j * ny;
    if (-vn > 100) this.hits.push({ id: 'ballball', ball: a, speed: -vn, x: a.x + nx * a.r, y: a.y + ny * a.r });
  }
}

let nextBallId = 1;
export function makeBall(x: number, y: number, r = 12): Ball {
  return { id: nextBallId++, x, y, vx: 0, vy: 0, r, held: false, px: x, py: y, spin: 0 };
}
