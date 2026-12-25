import { expect, test } from 'vitest';
import { Game } from '../src/game';
import { Sound } from '../src/audio';
import { repeatable, seeded } from './seed';

repeatable();

// Plays many minutes with a simple flipping bot and checks the ball never
// leaves the cabinet or gets stuck, and that the core rules fire.
test('bot plays full games without stuck or escaped balls', () => {
  const g = new Game(new Sound());
  const inp = { left: false, right: false, plunger: false, start: true, nudge: null };
  const seen = new Set<string>();
  const show = g.show.bind(g);
  g.show = (a, b, c, d) => {
    seen.add(a);
    show(a, b, c, d);
  };
  let t = 0;
  let still = 0;
  let last = '';
  let games = 0;
  const rnd = seeded(1);
  // At least 15 minutes, and on to the end of a game: a good one can take longer.
  while (t < 60 * 15 || (!games && t < 60 * 60)) {
    const balls = g.world.balls.filter((b) => !b.held);
    inp.left = balls.some((b) => b.y > 900 && b.y < 1010 && b.x > 150 && b.x < 280 && b.vy > -100 && rnd() < 0.5);
    inp.right = balls.some((b) => b.y > 900 && b.y < 1010 && b.x > 280 && b.x < 420 && b.vy > -100 && rnd() < 0.5);
    inp.plunger = g.ballOnPlunger() !== null && t % 2 < 1.5;
    inp.start = g.phase === 'attract' || g.phase === 'over';
    if (g.phase === 'over' && inp.start) games++;
    g.update(1 / 60, inp);
    t += 1 / 60;
    for (const b of g.world.balls) {
      expect(b.x).toBeGreaterThan(-30);
      expect(b.x).toBeLessThan(630);
    }
    if (g.phase === 'play' && balls.length) {
      const b = balls[0];
      const pos = `${Math.round(b.x / 4)},${Math.round(b.y / 4)}`;
      const resting = (b.x > 540 && b.y > 1000) || b.y > 940;
      if (pos === last && !resting) still += 1 / 60;
      else still = 0;
      last = pos;
      expect(still).toBeLessThan(4);
    }
  }
  expect(games).toBeGreaterThan(0);
  for (const m of ['BALL 2', 'SNAKE PIT CLEARED', 'H A T COMPLETE', 'IDOL 1 LOCKED']) expect(seen).toContain(m);
}, 120000);
