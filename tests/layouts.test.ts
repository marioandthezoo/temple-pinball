import { describe, expect, test } from 'vitest';
import { Sound } from '../src/audio';
import { Game } from '../src/game';
import { LAYOUTS, type Layout } from '../src/layouts';
import { makeBall } from '../src/physics';
import { SHOOTER_X, buildTable } from '../src/table';
import { repeatable } from './seed';

repeatable();

const idle = { left: false, right: false, plunger: false, start: false, nudge: null };

function started(layouts?: Layout[]): Game {
  const g = new Game(new Sound(), layouts);
  g.startGame();
  return g;
}

/** Lose the ball in play and wait for the next one to be served. */
function nextBall(g: Game): void {
  const n = g.ballNum;
  g.ballSave = 0;
  g.world.balls[0].x = 280;
  g.world.balls[0].y = 1130;
  for (let i = 0; i < 60 * 20 && g.ballNum === n; i++) g.update(1 / 60, idle);
}

describe('changing layouts', () => {
  test('names are unique and fit the display', () => {
    expect(new Set(LAYOUTS.map((l) => l.id)).size).toBe(LAYOUTS.length);
    expect(new Set(LAYOUTS.map((l) => l.name)).size).toBe(LAYOUTS.length);
    for (const l of LAYOUTS) expect(l.name.length).toBeLessThanOrEqual(21);
  });

  test('every new ball gets a new layout, and all are played before any repeats', () => {
    const g = new Game(new Sound());
    // The title screen shows the first one.
    let seen = [g.layout.id];
    for (let k = 0; k < 40; k++) {
      const before = g.layout;
      if (g.phase === 'attract' || g.ballNum === g.ballsPerGame) g.startGame();
      else nextBall(g);
      expect(g.layout).not.toBe(before);
      expect(g.world.balls).toHaveLength(1);
      expect(g.ballOnPlunger()).not.toBeNull();
      if (seen.length === LAYOUTS.length) seen = [];
      expect(seen).not.toContain(g.layout.id);
      seen.push(g.layout.id);
    }
  });

  test('a saved ball comes back to the same layout', () => {
    const g = started();
    const { layout } = g;
    const b = g.world.balls[0];
    b.x = 280;
    b.y = 1000;
    g.update(1 / 60, idle);
    expect(g.ballSaveArmed).toBe(true);
    for (let i = 0; i < 60 * 3; i++) g.update(1 / 60, idle);
    expect(g.ballNum).toBe(1);
    expect(g.world.balls).toHaveLength(1);
    expect(g.world.balls[0]).not.toBe(b);
    expect(g.layout).toBe(layout);
  });

  test('a ball that comes to rest on the table is shaken loose', () => {
    const g = started();
    const b = g.world.balls[0];
    let moved = false;
    for (let i = 0; i < 60 * 4; i++) {
      if (!moved) Object.assign(b, { x: 300, y: 640, vx: 0, vy: 0 });
      g.update(1 / 60, idle);
      moved ||= g.ballSearches > 0;
    }
    expect(moved).toBe(true);
    expect(Math.hypot(b.x - 300, b.y - 640)).toBeGreaterThan(20);
  });
});

/** Is there room for a resting ball here? */
function free(t: ReturnType<typeof buildTable>, x: number, y: number): boolean {
  const b = makeBall(x, y);
  t.world.balls.push(b);
  const { gravity } = t.world;
  t.world.gravity = 0;
  t.world.step(1 / 600);
  t.world.gravity = gravity;
  t.world.balls.length = 0;
  return b.x === x && b.y === y;
}

describe.each(LAYOUTS.map((l) => [l.name, l] as const))('%s', (_, layout) => {
  test('a ball dropped anywhere finds its way down', () => {
    let tried = 0;
    for (let y = 60; y < 900; y += 24) {
      for (let x = 34; x < SHOOTER_X - 10; x += 14) {
        if (y < 300 && Math.hypot(x - 300, y - 300) > 262) continue;
        const t = buildTable(layout);
        if (!free(t, x, y)) continue;
        tried++;
        const b = makeBall(x, y);
        b.vx = ((x * 7 + y * 13) % 11) - 5.3;
        t.world.balls.push(b);
        for (let i = 0; i < 60 * 15 && b.y < 905; i++) {
          for (const h of t.world.step(1 / 60)) if (h.id.startsWith('drop')) t.drops[Number(h.id[4])].enabled = false;
        }
        expect(b.y, `dropped at ${x},${y}, stuck at ${Math.round(b.x)},${Math.round(b.y)}`).toBeGreaterThanOrEqual(905);
      }
    }
    expect(tried).toBeGreaterThan(500);
  });

  test('every shot can be made straight from a flipper', () => {
    const made = new Set<string>();
    for (const side of ['left', 'right'] as const) {
      for (let wait = 24; wait < 124; wait++) {
        const g = started([layout]);
        g.ballSaveArmed = true;
        g.ballSave = 0;
        const flash = g.flash.bind(g);
        let shooting = false;
        g.flash = (id, secs) => {
          if (shooting) made.add(id);
          flash(id, secs);
        };
        // Cradle the ball, let it roll, and flip.
        const b = g.world.balls[0];
        const f = side === 'left' ? g.parts.flipL : g.parts.flipR;
        Object.assign(b, { x: side === 'left' ? 79 : 481, y: 860 });
        f.angle = f.up;
        for (let i = 0; i < 100; i++) g.update(1 / 60, { ...idle, [side]: true });
        for (let i = 0; i < wait; i++) g.update(1 / 240, idle);
        shooting = true;
        let up = false;
        for (let i = 0; i < 150 && !(up && b.y > 860); i++) {
          g.update(1 / 60, { ...idle, [side]: true });
          up ||= b.y < 800;
        }
      }
    }
    for (const shot of ['ramp', 'scoop', 'orbitL', 'orbitR', 'drop0', 'drop1', 'drop2', 'stand0', 'stand1', 'stand2']) expect(made).toContain(shot);
  });

  test('the kickback returns the ball to play', () => {
    for (let i = 0; i < 48; i++) {
      const g = started([layout]);
      g.ballSaveArmed = true;
      g.ballSave = 0;
      const b = g.world.balls[0];
      Object.assign(b, { x: 36 + (i % 6) * 1.2, y: 885, vx: -300 + (i % 7) * 100, vy: 300 + (i % 5) * 180 });
      for (let k = 0; k < 60 && g.kickback; k++) g.update(1 / 60, idle);
      expect(g.kickback).toBe(false);
      for (let k = 0; k < 60 * 6 && !(b.vy > 0 && b.y > 860); k++) g.update(1 / 60, idle);
      expect(b.x).toBeGreaterThan(58);
    }
  });

  test('a rolling boulder never traps or ejects a ball', () => {
    const g = started([layout]);
    g.endMode(false);
    let still = 0;
    let last = { x: 0, y: 0 };
    for (let i = 0; i < 60 * 90; i++) {
      g.ballSave = 9;
      g.ballSaveArmed = true;
      if (!g.parts.boulder.enabled) g.setBoulder(true);
      const b = g.world.balls.find((q) => !q.held);
      const flip = i % 20 < 8;
      g.update(1 / 60, { ...idle, left: flip, right: flip, plunger: i % 90 < 60 });
      if (!b || b.x > SHOOTER_X || b.y > 900) continue;
      expect(b.x > 14 && b.x < 586 && b.y > 14, `ball at ${b.x},${b.y}`).toBe(true);
      still = Math.hypot(b.x - last.x, b.y - last.y) < 1 ? still + 1 : 0;
      last = { x: b.x, y: b.y };
      expect(still).toBeLessThan(120);
    }
  });
});
