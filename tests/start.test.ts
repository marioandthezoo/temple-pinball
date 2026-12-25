import { expect, test } from 'vitest';
import { Sound } from '../src/audio';
import { Game, type Input } from '../src/game';

const NONE: Input = { left: false, right: false, plunger: false, start: false, nudge: null };
const run = (g: Game, seconds: number, input: Partial<Input> = {}) => {
  for (let i = 0; i < seconds * 60; i++) g.update(1 / 60, { ...NONE, ...input });
};

test('the key press that starts a game does not launch the ball', () => {
  for (const hold of [0.05, 0.2, 0.6]) {
    const g = new Game(new Sound());
    g.update(1 / 60, { ...NONE, start: true, plunger: true });
    run(g, hold, { plunger: true });
    run(g, 0.3);
    expect(g.phase).toBe('play');
    expect(g.ballOnPlunger()).not.toBeNull();
    // A fresh press still launches it.
    run(g, 0.6, { plunger: true });
    run(g, 0.2);
    expect(g.ballOnPlunger()).toBeNull();
  }
});

test('a new game started during multiball begins with one waiting ball', () => {
  const g = new Game(new Sound());
  g.startGame();
  g.multiball = true;
  g.autoLaunch = 2;
  g.superLit = true;
  g.startGame();
  run(g, 5);
  expect(g.autoLaunch).toBe(0);
  expect(g.superLit).toBe(false);
  expect(g.world.balls).toHaveLength(1);
  expect(g.ballOnPlunger()).not.toBeNull();
});

test('pausing in the middle of a plunger pull does not launch the ball', () => {
  const g = new Game(new Sound());
  g.startGame();
  run(g, 0.2);
  run(g, 0.6, { right: true });
  expect(g.plungerPower).toBeGreaterThan(0.3);
  g.cancelPlunge();
  run(g, 0.5);
  expect(g.ballOnPlunger()).not.toBeNull();
});

// The game launches these balls itself. A flip of the right flipper, which is
// also the plunger, must not launch one uncounted and so bring in another.
test.each([
  ['a ball save', 1, 1],
  ['multiball', 3, 3],
])('flipping during %s adds no extra balls', (what, balls, most) => {
  for (let seed = 0; seed < 12; seed++) {
    const g = new Game(new Sound());
    g.startGame();
    g.ballSaveArmed = true;
    const b = g.world.balls[0];
    if (what === 'multiball') {
      g.multiball = true;
      g.autoLaunch = 2;
      Object.assign(b, { x: 280, y: 700 });
    } else {
      Object.assign(b, { x: 280, y: 1090, vy: 400 });
    }
    let served = 0;
    for (let i = 0; i < 60 * 20; i++) {
      g.ballSave = 5;
      g.update(1 / 60, { ...NONE, right: i % (10 + seed * 4) < 5 + seed * 3 });
      expect(g.world.balls.length + g.autoLaunch).toBeLessThanOrEqual(most);
      served = Math.max(served, g.world.balls.length);
    }
    expect(served).toBe(balls);
  }
});

test('a ball that falls back to the plunger can be launched again', () => {
  const g = new Game(new Sound());
  g.startGame();
  run(g, 0.2);
  run(g, 0.1, { right: true });
  run(g, 3);
  expect(g.ballToLaunch()).toBe(g.world.balls[0]);
  run(g, 1.2, { right: true });
  run(g, 0.2);
  expect(g.ballOnPlunger()).toBeNull();
});

test('a frame of no length leaves a ball on a flipper alone', () => {
  const g = new Game(new Sound());
  g.startGame();
  const b = g.world.balls[0];
  Object.assign(b, { x: 79, y: 860 });
  run(g, 1.5, { left: true });
  for (const left of [true, false, true]) {
    g.update(0, { ...NONE, left });
    run(g, 0.05, { left });
  }
  expect(Number.isFinite(b.x + b.y + b.vx + b.vy)).toBe(true);
});
