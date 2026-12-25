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
  g.startGame();
  run(g, 5);
  expect(g.autoLaunch).toBe(0);
  expect(g.world.balls).toHaveLength(1);
  expect(g.ballOnPlunger()).not.toBeNull();
});
