// Rules for "Temple of the Golden Idol": adventures (modes), virtual-lock
// multiball, jackpots, bonus multiplier, kickback, ball save and tilt.
import { Ball, Hit, makeBall } from './physics';
import { LAYOUTS, type Layout } from './layouts';
import { KICKBACK_Y, LANE_Y, ORBIT_L, ORBIT_R, PLUNGER, ROLLOVERS, SHOOTER_X, SPINNER, TableParts, buildTable } from './table';
import { Sound } from './audio';

export type Phase = 'attract' | 'play' | 'bonus' | 'over';

export interface Input {
  left: boolean;
  right: boolean;
  plunger: boolean;
  start: boolean;
  nudge: { x: number; y: number } | null;
}

type ShotKind = 'ramp' | 'orbit' | 'drop' | 'scoop' | 'spinner' | 'bumper' | 'stand';

interface ModeDef {
  id: string;
  name: string;
  hint: string;
  time: number;
  goal: number;
  shots: ShotKind[];
  value: number;
}

export const MODES: ModeDef[] = [
  { id: 'temple', name: 'RAID THE TEMPLE', hint: 'SHOOT THE RAMP', time: 40, goal: 3, shots: ['ramp'], value: 75000 },
  { id: 'boulder', name: 'BOULDER RUN', hint: 'SHOOT THE ORBITS', time: 40, goal: 3, shots: ['orbit'], value: 100000 },
  { id: 'souls', name: 'WELL OF SOULS', hint: 'HIT THE SNAKES', time: 40, goal: 6, shots: ['drop'], value: 40000 },
  { id: 'cart', name: 'MINE CART CHASE', hint: 'RAMP AND ORBITS', time: 45, goal: 4, shots: ['ramp', 'orbit'], value: 60000 },
];
const GRAIL: ModeDef = {
  id: 'grail',
  name: 'GRAIL QUEST',
  hint: 'EVERY SHOT 100K',
  time: 60,
  goal: 8,
  shots: ['ramp', 'orbit', 'drop', 'scoop', 'stand'],
  value: 100000,
};

interface Mode {
  def: ModeDef;
  time: number;
  progress: number;
}

interface RampRider {
  ball: Ball;
  s: number;
  speed: number;
}

export interface Message {
  top: string;
  bottom: string;
  time: number;
  big?: boolean;
}

const HS_KEY = 'temple-pinball.highscores';
/**
 * Launch speed for a pull of 0 to 1. Only speeds near 2200 reach the top lanes,
 * so the curve is flattest there: about half a pull goes for the skill shot, a
 * full one (3050) flies past.
 */
const plungeSpeed = (power: number): number => 2200 + 500 * (power - 0.5) + 4800 * (power - 0.5) ** 3;
const shuffled = <T>(items: T[]): T[] =>
  items
    .map((item) => ({ item, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map((s) => s.item);
/** Level with the shooter gate: a ball below this is in play. */
const PLAY_Y = 345;

export class Game {
  parts: TableParts;
  phase: Phase = 'attract';
  score = 0;
  ballNum = 1;
  readonly ballsPerGame = 3;
  extraBalls = 0;
  bonusX = 1;
  lanes = [false, false, false];
  hat = [false, false, false];
  hatDone = 0;
  dropBanks = 0;
  dropResetAt = -1;
  lockLit = false;
  locked = 0;
  multiball = false;
  jackpot = 50000;
  jackpots = 0;
  superLit = false;
  mode: Mode | null = null;
  modesDone = new Set<string>();
  nextMode = 0;
  kickback = true;
  ballSave = 0;
  ballSaveArmed = false;
  tiltMeter = 0;
  warnings = 0;
  tilted = false;
  extraLit = false;
  extraLitGiven = false;
  skillLane = -1;
  plungerPower = 0;
  plungerCharging = false;
  /** The key press that started the game is still down; it must not pull the plunger. */
  private startKeyHeld = false;
  riders: RampRider[] = [];
  scoopHold: { ball: Ball; t: number } | null = null;
  /** Balls still to be served and launched for the player. */
  autoLaunch = 0;
  /** One of them is in the shooter lane. */
  private autoServed = false;
  autoTimer = 0;
  stats = { ramps: 0, orbits: 0, targets: 0, bumpers: 0, spins: 0, modes: 0 };
  rampsGame = 0;
  orbitStart = new Map<number, { side: 'L' | 'R'; t: number }>();
  combo = { t: 0, n: 0 };
  flashes = new Map<string, number>();
  messages: Message[] = [];
  bonus: { lines: [string, number][]; i: number; t: number; total: number } | null = null;
  overTimer = 0;
  time = 0;
  highScores: number[] = [];
  lastScore = 0;
  spinnerAngle = 0;
  spinnerVel = 0;
  private hitCool = new Map<string, number>();
  private scoopCool = 0;
  private prevLeft = false;
  private prevRight = false;
  private boulderOn = false;

  /** Layouts still to come, in shuffled order, so none repeats until all have been played. */
  private deck: Layout[] = [];
  /** The last three dealt: they are not among the first three of the next deck, so no game has the same one twice. */
  private recent: Layout[] = [];
  /** How often a stuck ball had to be shaken loose. */
  ballSearches = 0;
  /** Seconds the ball has been at rest where it should not be. */
  private stuckFor = 0;
  private stuckAt = { x: 0, y: 0 };

  constructor(
    public sound: Sound,
    private layouts: Layout[] = LAYOUTS,
  ) {
    // The title screen only shows a layout: it still has to be played.
    const first = this.dealLayout();
    this.deck.unshift(first);
    this.recent = [];
    this.parts = buildTable(first);
    this.highScores = loadScores();
  }

  get world() {
    return this.parts.world;
  }

  get layout(): Layout {
    return this.parts.layout;
  }

  // ---------- helpers ----------

  private add(points: number): void {
    if (this.tilted) return;
    this.score += points;
  }

  flash(id: string, secs = 0.25): void {
    this.flashes.set(id, secs);
  }

  flashAmt(id: string): number {
    return this.flashes.get(id) ?? 0;
  }

  show(top: string, bottom = '', time = 1.8, big = false): void {
    this.messages.push({ top, bottom, time, big });
    if (this.messages.length > 4) this.messages.shift();
  }

  private cooled(id: string, secs: number): boolean {
    const until = this.hitCool.get(id) ?? 0;
    if (this.time < until) return false;
    this.hitCool.set(id, this.time + secs);
    return true;
  }

  ballOnPlunger(): Ball | null {
    for (const b of this.world.balls) {
      if (!b.held && b.x > SHOOTER_X && b.y > PLUNGER.y - 30 && Math.abs(b.vy) < 80) return b;
    }
    return null;
  }

  /** The ball the player may launch: not one that is about to be launched for them. */
  ballToLaunch(): Ball | null {
    return this.autoLaunch > 0 || this.autoServed ? null : this.ballOnPlunger();
  }

  ballInShooterLane(): boolean {
    return this.world.balls.some((b) => b.x > SHOOTER_X + 2 && b.y > 360);
  }

  private serveBall(): void {
    const b = makeBall(PLUNGER.x, PLUNGER.y - 2);
    this.world.balls.push(b);
  }

  // ---------- layouts ----------

  /** Take the next layout from the shuffled deck. */
  private dealLayout(): Layout {
    if (!this.deck.length) {
      const first = shuffled(this.layouts.filter((l) => !this.recent.includes(l))).slice(0, 3);
      this.deck = [...shuffled(this.layouts.filter((l) => !first.includes(l))), ...first];
    }
    const next = this.deck.pop()!;
    this.recent = [...this.recent, next].slice(-3);
    return next;
  }

  /** Rebuild the table on the next layout. Only while no ball is on it. */
  private changeLayout(): void {
    this.parts = buildTable(this.dealLayout());
    this.orbitStart.clear();
    this.dropResetAt = -1;
    this.spinnerVel = 0;
  }

  // ---------- game flow ----------

  startGame(): void {
    // "New game" can be chosen in the middle of anything: stop what is running.
    if (this.boulderOn) this.setBoulder(false);
    this.sound.cart(false);
    this.autoLaunch = 0;
    this.superLit = false;
    this.cancelPlunge();
    this.startKeyHeld = true;
    this.phase = 'play';
    this.score = 0;
    this.ballNum = 1;
    this.extraBalls = 0;
    this.hatDone = 0;
    this.dropBanks = 0;
    this.locked = 0;
    this.lockLit = false;
    this.multiball = false;
    this.jackpot = 50000;
    this.mode = null;
    this.modesDone.clear();
    this.nextMode = 0;
    this.kickback = true;
    this.extraLit = false;
    this.extraLitGiven = false;
    this.rampsGame = 0;
    this.riders = [];
    this.scoopHold = null;
    this.messages = [];
    this.sound.fanfare('start');
    this.sound.whip();
    this.sound.startMusic(112);
    this.sound.say('Fortune and glory awaits');
    this.startBall();
  }

  private startBall(): void {
    this.bonusX = 1;
    this.lanes = [false, false, false];
    this.hat = [false, false, false];
    this.stats = { ramps: 0, orbits: 0, targets: 0, bumpers: 0, spins: 0, modes: 0 };
    this.tilted = false;
    this.tiltMeter = 0;
    this.warnings = 0;
    this.ballSave = 10;
    this.ballSaveArmed = false;
    this.autoServed = false;
    this.skillLane = Math.floor(Math.random() * 3);
    this.changeLayout();
    this.sound.tableShift();
    this.serveBall();
    this.show(`BALL ${this.ballNum}`, this.layout.name, 2.6, true);
  }

  private endBall(): void {
    this.endMode(false);
    this.sound.boulder(false);
    this.sound.cart(false);
    if (this.tilted) {
      this.finishBonus();
      return;
    }
    const s = this.stats;
    const lines: [string, number][] = [
      ['RAMPS', s.ramps * 5000],
      ['ORBITS', s.orbits * 4000],
      ['TARGETS', s.targets * 1000],
      ['BUMPERS', s.bumpers * 250],
      ['SPINS', s.spins * 50],
      ['ADVENTURES', s.modes * 25000],
    ];
    const sub = lines.reduce((a, l) => a + l[1], 0);
    this.bonus = { lines, i: 0, t: 0, total: sub * this.bonusX };
    this.phase = 'bonus';
  }

  private finishBonus(): void {
    if (this.bonus) this.add(this.bonus.total);
    this.bonus = null;
    this.tilted = false;
    if (this.extraBalls > 0) {
      this.extraBalls--;
      this.phase = 'play';
      this.show('SHOOT AGAIN', '', 2, true);
      this.sound.say('Shoot again');
      this.startBall();
      return;
    }
    this.ballNum++;
    if (this.ballNum > this.ballsPerGame) {
      this.gameOver();
      return;
    }
    this.phase = 'play';
    this.startBall();
  }

  private gameOver(): void {
    this.phase = 'over';
    this.overTimer = 5;
    this.lastScore = this.score;
    this.sound.stopMusic();
    this.sound.fanfare('over');
    const best = this.highScores[0] ?? 0;
    this.highScores.push(this.score);
    this.highScores.sort((a, b) => b - a);
    this.highScores = this.highScores.slice(0, 5);
    saveScores(this.highScores);
    if (this.score > best && this.score > 0) {
      this.show('NEW HIGH SCORE', fmt(this.score), 4, true);
      this.sound.knocker();
      this.sound.say('New high score');
    } else {
      this.show('GAME OVER', fmt(this.score), 4, true);
    }
  }

  // ---------- update ----------

  update(dt: number, input: Input): void {
    this.time += dt;
    for (const [k, v] of this.flashes) {
      if (v - dt <= 0) this.flashes.delete(k);
      else this.flashes.set(k, v - dt);
    }
    if (this.messages.length) {
      this.messages[0].time -= dt;
      if (this.messages[0].time <= 0) this.messages.shift();
    }

    const { flipL, flipR } = this.parts;
    const canFlip = (this.phase === 'play' || this.phase === 'attract') && !this.tilted;
    const l = canFlip && input.left;
    const r = canFlip && input.right;
    if (l !== flipL.pressed) this.sound.flipper(l, flipL.px);
    if (r !== flipR.pressed) this.sound.flipper(r, flipR.px);
    flipL.pressed = l;
    flipR.pressed = r;

    if (this.phase === 'attract') {
      if (input.start) this.startGame();
      this.stepWorld(dt);
      this.prevLeft = input.left;
      this.prevRight = input.right;
      return;
    }

    if (this.phase === 'play') {
      // Lane change: flipper buttons rotate the lit top lanes.
      if (input.left && !this.prevLeft) this.lanes.push(this.lanes.shift()!);
      if (input.right && !this.prevRight) this.lanes.unshift(this.lanes.pop()!);
      if (input.nudge) this.nudge(input.nudge.x, input.nudge.y);
      this.tiltMeter = Math.max(0, this.tiltMeter - dt * 0.8);
      this.updatePlunger(dt, input);
      this.updateAutoLaunch(dt);
    }
    this.prevLeft = input.left;
    this.prevRight = input.right;

    this.updateBoulder();
    this.stepWorld(dt);
    this.updateRiders(dt);
    this.updateScoop(dt);
    this.updateDrops();
    this.freeStuckBall(dt);

    if (this.phase === 'play') {
      if (this.mode) {
        this.mode.time -= dt;
        if (this.mode.time <= 0) this.endMode(false);
      }
      if (this.ballSaveArmed && this.ballSave > 0) this.ballSave -= dt;
      if (this.combo.t > 0) this.combo.t -= dt;
      else this.combo.n = 0;
      if (this.world.balls.length === 0 && this.autoLaunch === 0) {
        this.endBall();
      } else if (this.multiball && this.world.balls.length + this.autoLaunch <= 1) {
        this.multiball = false;
        this.superLit = false;
        this.sound.setTempo(112);
        this.show('MULTIBALL OVER', `${this.jackpots} JACKPOTS`, 2);
      }
    }

    if (this.phase === 'bonus' && this.bonus) {
      const bn = this.bonus;
      bn.t += dt;
      const per = 0.45;
      const idx = Math.floor(bn.t / per);
      if (idx > bn.i && bn.i <= bn.lines.length) {
        bn.i = idx;
        this.sound.tick(idx);
      }
      if (bn.t > per * (bn.lines.length + 3)) this.finishBonus();
    }

    if (this.phase === 'over') {
      this.overTimer -= dt;
      if (this.overTimer <= 0 || (this.overTimer < 3.5 && input.start)) {
        this.phase = 'attract';
        this.world.balls.length = 0;
      }
    }

    let speed = 0;
    for (const b of this.world.balls) if (!b.held) speed = Math.max(speed, Math.hypot(b.vx, b.vy));
    this.sound.rolling(speed, true);
  }

  private stepWorld(dt: number): void {
    const hits = this.world.step(dt, (h) => this.sensors(h));
    this.handleHits(hits);
    this.spinnerAngle += this.spinnerVel * dt;
    this.spinnerVel *= Math.max(0, 1 - dt * 1.6);
  }

  private updatePlunger(dt: number, input: Input): void {
    const b = this.ballToLaunch();
    // Plunger: Space/Enter/↓, or hold the right flipper while a ball sits in the lane.
    if (!input.plunger) this.startKeyHeld = false;
    const want = (input.plunger && !this.startKeyHeld) || (input.right && !!b);
    if (want && b) {
      if (!this.plungerCharging) this.plungerPower = 0;
      this.plungerCharging = true;
      this.plungerPower = Math.min(1, this.plungerPower + dt / 1.1);
      this.sound.plungerPull(true, this.plungerPower);
    } else if (this.plungerCharging) {
      this.plungerCharging = false;
      this.sound.plungerPull(false);
      if (b && this.plungerPower > 0.05) this.fire(b, this.plungerPower);
      this.plungerPower = 0;
    }
  }

  /** Let the plunger back without launching: for a pause or a new game. */
  cancelPlunge(): void {
    this.plungerCharging = false;
    this.plungerPower = 0;
    this.sound.plungerPull(false);
  }

  private fire(b: Ball, power: number): void {
    b.vy = -plungeSpeed(power) * (0.99 + Math.random() * 0.02);
    b.vx = 0;
    this.sound.plungerRelease(power);
  }

  private updateAutoLaunch(dt: number): void {
    if (this.autoLaunch <= 0 && !this.autoServed) return;
    this.autoTimer -= dt;
    if (this.autoTimer > 0) return;
    const onPlunger = this.ballOnPlunger();
    if (onPlunger) {
      this.fire(onPlunger, 1);
      this.autoServed = false;
      this.autoTimer = 1.0;
    } else if (this.autoLaunch > 0 && !this.ballInShooterLane()) {
      this.serveBall();
      this.autoLaunch--;
      this.autoServed = true;
      this.autoTimer = 0.5;
    }
  }

  // ---------- sensors (per physics substep) ----------

  private sensors(h: number): void {
    const balls = this.world.balls;
    const { lanes, axis, scoop } = this.layout;
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      if (b.held) continue;
      const { x, y, py } = b;

      // Ball save starts once the ball drops into the playfield; until then a
      // top lane still counts as the skill shot.
      if (x < SHOOTER_X && y > PLAY_Y && !this.ballSaveArmed && this.phase === 'play') this.ballSaveArmed = true;

      // Shooter gate flap.
      if (x > SHOOTER_X && py >= 340 && y < 340) this.sound.gate(x);

      // Top lanes (ball moving down through the lane).
      lanes.forEach((lx, k) => {
        if (Math.abs(x - lx) < 16 && py < LANE_Y && y >= LANE_Y) this.laneHit(k, b);
      });

      // In/outlanes.
      for (const [key, ro] of Object.entries(ROLLOVERS)) {
        if (Math.abs(x - ro.x) < 16 && py < ro.y && y >= ro.y) this.rollover(key, ro.x);
      }

      // Kickback in the left outlane.
      if (this.kickback && !this.tilted && x < 80 && py < KICKBACK_Y && y >= KICKBACK_Y) {
        // Straight up the middle of the lane and through the flap above it,
        // which then steers the falling ball back into play.
        b.x = ROLLOVERS.outL.x;
        b.vx = 0;
        b.vy = -1700;
        this.kickback = false;
        this.flash('kickback', 0.6);
        this.sound.kickout(x);
        this.show('KICKBACK', '', 1.2);
      }

      // Spinner in the left orbit.
      if (x < SPINNER.x1 && ((py < SPINNER.y && y >= SPINNER.y) || (py > SPINNER.y && y <= SPINNER.y))) {
        const spins = Math.max(2, Math.round(Math.abs(b.vy) / 110));
        this.spinnerVel = (Math.sign(b.vy) || 1) * spins * 8;
        this.stats.spins += spins;
        this.add(spins * (this.mode?.def.id === 'boulder' ? 1000 : 100));
        this.sound.spinner(x, spins);
        this.modeShot('spinner');
      }

      // Orbits: enter one side going up, leave the other going down.
      this.orbitSensor(b, 'L', x > ORBIT_L.x0 && x < ORBIT_L.x1, ORBIT_L.y);
      this.orbitSensor(b, 'R', x > ORBIT_R.x0 && x < ORBIT_R.x1, ORBIT_R.y);

      // Ramp entrance: the climb slows the ball; enough speed reaches the cart.
      const rx = x - axis.mx;
      const ry = y - axis.my;
      const u = rx * axis.dx + ry * axis.dy;
      const w = -rx * axis.dy + ry * axis.dx;
      if (u > 0 && u < axis.len && Math.abs(w) < 28) {
        b.vx -= axis.dx * 2300 * h;
        b.vy -= axis.dy * 2300 * h;
        if (u > axis.len - 22) {
          const along = b.vx * axis.dx + b.vy * axis.dy;
          this.captureRamp(b, along);
          continue;
        }
      }

      // Idol scoop.
      if (!this.scoopHold && this.time > this.scoopCool && Math.hypot(x - scoop.x, y - scoop.y) < 14 && Math.hypot(b.vx, b.vy) < 1700) {
        this.captureScoop(b);
        continue;
      }

      // Drain.
      if (y > 1135 || x < -20 || x > 620 || y < -40) {
        balls.splice(i, 1);
        this.orbitStart.delete(b.id);
        this.onDrain();
      }
    }
  }

  private orbitSensor(b: Ball, side: 'L' | 'R', inLane: boolean, ly: number): void {
    if (!inLane) return;
    if (b.py > ly && b.y <= ly && b.vy < 0) {
      this.orbitStart.set(b.id, { side, t: this.time });
    } else if (b.py < ly && b.y >= ly && b.vy > 0) {
      const st = this.orbitStart.get(b.id);
      if (st && st.side !== side && this.time - st.t < 3) this.orbit(st.side);
      this.orbitStart.delete(b.id);
    }
  }

  // ---------- scoring events ----------

  private laneHit(k: number, b: Ball): void {
    if (!this.cooled(`lane${k}`, 0.3)) return;
    this.sound.rollover(b.x);
    this.flash(`lane${k}`, 0.4);
    this.add(3000);
    if (this.skillLane === k && !this.ballSaveArmed) {
      this.add(25000);
      this.show('SKILL SHOT', '25,000', 1.8, true);
      this.sound.whip();
      this.sound.say('Skill shot');
    }
    this.skillLane = -1;
    this.lanes[k] = true;
    if (this.lanes.every(Boolean)) {
      this.lanes = [false, false, false];
      if (this.bonusX < 6) this.bonusX++;
      this.add(10000);
      this.flash('arkLanes', 1);
      this.show('A R K COMPLETE', `BONUS ${this.bonusX}X`, 1.8);
      this.sound.fanfare('complete');
    }
  }

  private rollover(key: string, x: number): void {
    if (!this.cooled(key, 0.4)) return;
    this.sound.rollover(x);
    this.flash(key, 0.4);
    if (key.startsWith('in')) this.add(1000);
    else this.add(5000);
  }

  private orbit(from: 'L' | 'R'): void {
    this.stats.orbits++;
    this.add(5000);
    this.flash(from === 'L' ? 'orbitL' : 'orbitR', 0.8);
    this.sound.whip();
    this.majorShot('orbit');
  }

  private captureRamp(b: Ball, along: number): void {
    b.held = true;
    this.riders.push({ ball: b, s: 0, speed: Math.max(900, Math.min(2200, along * 1.1 + 900)) });
    this.sound.rampEnter();
    this.sound.cart(true);
    this.orbitStart.delete(b.id);
  }

  private updateRiders(dt: number): void {
    const { pts, length } = this.layout.track;
    for (let i = this.riders.length - 1; i >= 0; i--) {
      const r = this.riders[i];
      r.s += r.speed * dt;
      // Gentle downhill after the crest.
      if (r.s > length * 0.35) r.speed = Math.min(2000, r.speed + 600 * dt);
      const idx = Math.min(pts.length - 1, Math.floor((r.s / length) * (pts.length - 1)));
      const [x, y] = pts[idx];
      r.ball.px = r.ball.x;
      r.ball.py = r.ball.y;
      r.ball.x = x;
      r.ball.y = y;
      r.ball.spin += (r.speed * dt) / r.ball.r;
      if (r.s >= length) {
        const prev = pts[Math.max(0, pts.length - 4)];
        const d = Math.hypot(x - prev[0], y - prev[1]) || 1;
        r.ball.vx = ((x - prev[0]) / d) * 500;
        r.ball.vy = ((y - prev[1]) / d) * 500;
        r.ball.held = false;
        this.riders.splice(i, 1);
        this.sound.rampExit(x);
        this.rampMade();
      }
    }
    if (this.riders.length === 0) this.sound.cart(false);
  }

  private rampMade(): void {
    this.stats.ramps++;
    this.rampsGame++;
    this.add(10000);
    this.flash('ramp', 0.8);
    if (this.multiball) {
      this.add(this.jackpot);
      this.show('JACKPOT', fmt(this.jackpot), 2, true);
      this.flash('jackpot', 1.5);
      this.sound.fanfare('jackpot');
      this.sound.say('Jackpot');
      this.jackpot += 25000;
      this.jackpots++;
      if (this.jackpots % 3 === 0) {
        this.superLit = true;
        this.show('SUPER JACKPOT', 'SHOOT THE IDOL', 2);
      }
    }
    if (this.rampsGame === 5 && !this.extraLitGiven) {
      this.extraLit = true;
      this.extraLitGiven = true;
      this.show('EXTRA BALL LIT', 'SHOOT THE IDOL', 2);
    }
    this.majorShot('ramp');
  }

  private majorShot(kind: ShotKind): void {
    if (this.combo.t > 0) {
      this.combo.n++;
      const v = 20000 * this.combo.n;
      this.add(v);
      this.show(`${this.combo.n + 1}X COMBO`, fmt(v), 1.4);
      this.sound.whip();
    } else {
      this.combo.n = 0;
    }
    this.combo.t = 3;
    this.modeShot(kind);
  }

  private modeShot(kind: ShotKind): void {
    const m = this.mode;
    if (!m || !m.def.shots.includes(kind)) return;
    m.progress++;
    const award = Math.round((m.def.value * (0.5 + m.progress / m.def.goal)) / 1000) * 1000;
    this.add(award);
    this.flash('modeShot', 0.6);
    if (m.progress >= m.def.goal) {
      this.endMode(true);
    } else {
      this.show(m.def.name, `${fmt(award)}  ${m.def.goal - m.progress} TO GO`, 1.4);
      if (m.def.id === 'souls') this.sound.hiss();
    }
  }

  private captureScoop(b: Ball): void {
    const { scoop } = this.layout;
    b.held = true;
    b.x = scoop.x;
    b.y = scoop.y;
    b.vx = b.vy = 0;
    this.scoopHold = { ball: b, t: 1.3 };
    this.sound.scoopIn(scoop.x);
    this.flash('scoop', 1);
    this.orbitStart.delete(b.id);
    if (this.tilted) return;
    this.add(5000);
    if (this.extraLit) {
      this.extraLit = false;
      this.extraBalls++;
      this.show('EXTRA BALL', '', 2.5, true);
      this.sound.knocker();
      this.sound.fanfare('extra');
      this.sound.say('Extra ball');
    }
    if (this.multiball && this.superLit) {
      const v = this.jackpot * 3;
      this.add(v);
      this.superLit = false;
      this.show('SUPER JACKPOT', fmt(v), 2.5, true);
      this.sound.fanfare('jackpot');
      this.sound.say('Super jackpot');
      this.scoopHold.t = 2;
      return;
    }
    if (this.lockLit && !this.multiball) {
      this.lockLit = false;
      this.locked++;
      if (this.locked >= 3) {
        this.startMultiball();
      } else {
        this.show(`IDOL ${this.locked} LOCKED`, '', 1.8, true);
        this.sound.say(`Idol ${this.locked} locked`);
        this.sound.knocker();
      }
      this.scoopHold.t = 1.8;
      return;
    }
    this.modeShot('scoop');
    if (!this.mode && !this.multiball) {
      this.startMode();
      this.scoopHold.t = 2.2;
    }
  }

  private updateScoop(dt: number): void {
    if (!this.scoopHold) return;
    this.scoopHold.t -= dt;
    if (this.scoopHold.t <= 0) {
      const b = this.scoopHold.ball;
      const { scoop } = this.layout;
      const a = scoop.kick + (Math.random() - 0.5) * 0.16;
      const v = 570 + Math.random() * 160;
      b.held = false;
      b.x = scoop.x + Math.cos(a) * 21;
      b.y = scoop.y + Math.sin(a) * 21;
      this.scoopCool = this.time + 0.6;
      b.vx = Math.cos(a) * v;
      b.vy = Math.sin(a) * v;
      this.scoopHold = null;
      this.sound.kickout(scoop.x);
      this.flash('scoopKick', 0.3);
    }
  }

  private startMode(): void {
    let def: ModeDef;
    if (this.modesDone.size >= MODES.length) def = GRAIL;
    else {
      while (this.modesDone.has(MODES[this.nextMode % MODES.length].id)) this.nextMode++;
      def = MODES[this.nextMode % MODES.length];
      this.nextMode++;
    }
    this.mode = { def, time: def.time, progress: 0 };
    this.show(def.name, def.hint, 2.4, true);
    this.sound.fanfare('mode');
    this.sound.whip();
    this.sound.say(def.name.toLowerCase());
    if (def.id === 'boulder') this.setBoulder(true);
    if (def.id === 'souls') this.sound.hiss();
  }

  endMode(won: boolean): void {
    const m = this.mode;
    if (!m) return;
    this.mode = null;
    if (m.def.id === 'boulder') this.setBoulder(false);
    if (won) {
      this.add(m.def.value);
      this.stats.modes++;
      this.show(`${m.def.name}`, `COMPLETE ${fmt(m.def.value)}`, 2.5, true);
      this.sound.fanfare('complete');
      this.sound.say('Adventure complete');
      if (m.def.id === 'grail') this.modesDone.clear();
      else this.modesDone.add(m.def.id);
    } else if (this.phase === 'play') {
      this.show(m.def.name, 'TIME EXPIRED', 1.6);
    }
  }

  setBoulder(on: boolean): void {
    this.boulderOn = on;
    const bo = this.parts.boulder;
    bo.enabled = on;
    bo.vx = on ? 170 : 0;
    this.sound.boulder(on);
  }

  private updateBoulder(): void {
    const bo = this.parts.boulder;
    if (!this.boulderOn) return;
    const { x0, x1 } = this.layout.boulder;
    if (bo.x > x1 && bo.vx > 0) {
      bo.vx = -bo.vx;
      this.sound.boulderThud(bo.x);
    } else if (bo.x < x0 && bo.vx < 0) {
      bo.vx = -bo.vx;
      this.sound.boulderThud(bo.x);
    }
  }

  private startMultiball(): void {
    this.multiball = true;
    this.locked = 0;
    this.jackpots = 0;
    this.superLit = false;
    this.autoLaunch += 2;
    this.autoTimer = 1.5;
    this.ballSave = 12;
    this.ballSaveArmed = true;
    this.show('ARK MULTIBALL', 'RAMP = JACKPOT', 3, true);
    this.sound.fanfare('multiball');
    this.sound.knocker();
    this.sound.say('Multiball');
    this.sound.setTempo(132);
  }

  /** Ball search: if a ball ever comes to rest up on the table, shake it loose. */
  private freeStuckBall(dt: number): void {
    const b = this.world.balls.find((q) => !q.held && q.x < SHOOTER_X && q.y < 900);
    if (!b || Math.hypot(b.x - this.stuckAt.x, b.y - this.stuckAt.y) > 6) {
      this.stuckFor = 0;
      if (b) this.stuckAt = { x: b.x, y: b.y };
      return;
    }
    this.stuckFor += dt;
    if (this.stuckFor < 3) return;
    this.stuckFor = 0;
    this.ballSearches++;
    b.vx = (Math.random() < 0.5 ? -1 : 1) * (250 + Math.random() * 350);
    b.vy = -500 - Math.random() * 400;
    this.sound.kickout(b.x);
  }

  private onDrain(): void {
    if (this.phase !== 'play') return;
    const remaining = this.world.balls.length + this.autoLaunch;
    if (!this.tilted && this.ballSave > 0 && this.ballSaveArmed) {
      this.autoLaunch++;
      this.autoTimer = 0.4;
      this.show('BALL SAVED', '', 1.6, true);
      this.sound.say('Ball saved');
      this.sound.kickout(560);
      return;
    }
    if (remaining === 0) this.sound.drain();
    else this.sound.impact(800, 280, 'post');
  }

  private handleHits(hits: Hit[]): void {
    for (const h of hits) {
      const id = h.id;
      if (id.startsWith('bumper')) {
        if (!this.cooled(id, 0.06)) continue;
        const i = Number(id.slice(6));
        this.flash(id, 0.18);
        this.sound.bumper(this.layout.bumpers[i].x);
        this.stats.bumpers++;
        this.add(this.mode?.def.id === 'temple' ? 3000 : 1000);
        this.modeShot('bumper');
      } else if (id === 'slingL' || id === 'slingR') {
        if (!this.cooled(id, 0.1)) continue;
        this.flash(id, 0.15);
        this.sound.sling(h.x);
        this.add(110);
      } else if (id.startsWith('drop')) {
        this.dropHit(Number(id.slice(4)));
      } else if (id.startsWith('stand')) {
        if (!this.cooled(id, 0.2)) continue;
        this.standHit(Number(id.slice(5)), h.x);
      } else if (id === 'boulder') {
        if (!this.cooled(id, 0.2)) continue;
        this.sound.boulderThud(h.x);
        this.add(2500);
        this.flash('boulder', 0.3);
      } else if (id === 'flipL' || id === 'flipR') {
        if (h.speed > 500 && this.cooled(id + 'hit', 0.05)) this.sound.impact(h.speed * 0.6, h.x, 'post');
      } else if (id === 'post') {
        if (this.cooled(`post${Math.round(h.x / 40)}`, 0.04)) this.sound.impact(h.speed, h.x, 'post');
      } else if (id === 'ballball') {
        this.sound.impact(h.speed, h.x, 'ball');
      } else if (id === 'wall' || id === 'gate') {
        if (this.cooled(`wall${Math.round(h.x / 30)}${Math.round(h.y / 30)}`, 0.04)) this.sound.impact(h.speed, h.x);
      }
    }
  }

  private dropHit(i: number): void {
    const seg = this.parts.drops[i];
    if (!seg.enabled) return;
    seg.enabled = false;
    this.sound.dropTarget(this.layout.drops[i].x);
    this.flash(`drop${i}`, 0.4);
    this.stats.targets++;
    this.add(2500);
    this.modeShot('drop');
    if (this.parts.drops.every((d) => !d.enabled)) {
      this.dropBanks++;
      this.add(25000);
      if (!this.multiball) {
        this.lockLit = true;
        this.show('SNAKE PIT CLEARED', 'IDOL LOCK IS LIT', 1.8);
      } else {
        this.show('SNAKE PIT CLEARED', '25,000', 1.4);
      }
      this.sound.hiss();
      this.dropResetAt = this.time + 1.6;
    }
  }

  private updateDrops(): void {
    if (this.dropResetAt < 0 || this.time < this.dropResetAt) return;
    // Wait until no ball is sitting where the targets pop up.
    const { drops } = this.layout;
    for (const b of this.world.balls) if (drops.some((d) => Math.hypot(b.x - d.x, b.y - d.y) < 36)) return;
    for (const d of this.parts.drops) d.enabled = true;
    this.dropResetAt = -1;
    this.sound.dropReset(drops[1].x);
  }

  private standHit(i: number, x: number): void {
    this.sound.standup(x);
    this.flash(`stand${i}`, 0.4);
    this.stats.targets++;
    this.add(1500);
    this.modeShot('stand');
    this.hat[i] = true;
    if (this.hat.every(Boolean)) {
      this.hat = [false, false, false];
      this.hatDone++;
      this.add(15000);
      this.kickback = true;
      this.ballSave = Math.max(this.ballSave, 6);
      this.show('H A T COMPLETE', 'KICKBACK LIT', 1.8);
      this.sound.whip();
    }
  }

  private nudge(dx: number, dy: number): void {
    for (const b of this.world.balls) {
      if (b.held) continue;
      b.vx += dx * 200;
      b.vy += dy * 200;
    }
    this.flash('nudge', 0.12);
    this.sound.impact(900, 300, 'post');
    if (this.tilted) return;
    this.tiltMeter += 1;
    if (this.tiltMeter > 2.4) {
      this.tiltMeter = 0;
      this.warnings++;
      this.sound.buzz();
      if (this.warnings >= 3) {
        this.tilted = true;
        this.endMode(false);
        this.show('TILT', '', 4, true);
        this.sound.say('Tilt');
      } else {
        this.show('DANGER', `WARNING ${this.warnings}`, 1.5, true);
      }
    }
  }
}

export function fmt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function loadScores(): number[] {
  try {
    const raw = localStorage.getItem(HS_KEY);
    if (raw) {
      const v: unknown = JSON.parse(raw);
      if (Array.isArray(v)) {
        return v
          .filter((x): x is number => Number.isSafeInteger(x) && x >= 0)
          .sort((a, b) => b - a)
          .slice(0, 5);
      }
    }
  } catch {
    // Storage unavailable.
  }
  return [2500000, 1500000, 1000000, 500000, 250000];
}

function saveScores(s: number[]): void {
  try {
    localStorage.setItem(HS_KEY, JSON.stringify(s));
  } catch {
    // Storage unavailable.
  }
}
