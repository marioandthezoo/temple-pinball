import { describe, expect, test } from 'vitest';
import { LAYOUTS } from '../src/layouts';
import { idle, started } from './play';
import { repeatable } from './seed';

repeatable();

test('a plunge into the blinking lane is a skill shot', () => {
  let hits = 0;
  for (const layout of LAYOUTS) {
    for (let hold = 4; hold < 70; hold++) {
      const g = started([layout]);
      const lit = g.skillLane;
      let first = -1;
      const flash = g.flash.bind(g);
      g.flash = (id, secs) => {
        if (first < 0 && /^lane\d/.test(id)) first = Number(id[4]);
        flash(id, secs);
      };
      let shown = false;
      for (let i = 0; i < 60 * 4 && first < 0; i++) g.update(1 / 60, { ...idle, plunger: i > 2 && i < 2 + hold });
      shown = g.messages.some((m) => m.top === 'SKILL SHOT');
      expect(shown).toBe(first === lit && !g.ballSaveArmed);
      if (shown) hits++;
    }
  }
  expect(hits).toBeGreaterThan(3);
});

describe.each(LAYOUTS.map((l) => [l.name, l] as const))('%s', (_, layout) => {
  // The refresh rates of ordinary and of fast screens.
  test.each([60, 144])('every shot can be made straight from a flipper at %i Hz', (hz) => {
    const made = new Map<string, number>();
    for (const side of ['left', 'right'] as const) {
      for (let wait = 24; wait < 124; wait++) {
        const g = started([layout]);
        g.ballSaveArmed = true;
        g.ballSave = 0;
        const flash = g.flash.bind(g);
        let shooting = false;
        g.flash = (id, secs) => {
          if (shooting) made.set(id, (made.get(id) ?? 0) + 1);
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
        for (let i = 0; i < hz * 2.5 && !(up && b.y > 860); i++) {
          g.update(1 / hz, { ...idle, [side]: true });
          up ||= b.y < 800;
        }
      }
    }
    for (const shot of ['ramp', 'scoop', 'orbitL', 'orbitR', 'drop0', 'drop1', 'drop2', 'stand0', 'stand1', 'stand2']) expect([...made.keys()]).toContain(shot);
    // Two adventures need the orbits, so they must not take split-second luck.
    for (const orbit of ['orbitL', 'orbitR']) expect(made.get(orbit)).toBeGreaterThan(6);
  });

  test('a ball thrown out by the idol comes down to the flippers', () => {
    let lost = 0;
    const tries = 160;
    for (let n = 0; n < tries; n++) {
      const g = started([layout]);
      g.kickback = false;
      g.ballSaveArmed = true;
      g.ballSave = 0;
      g.parts.drops.forEach((d, i) => (d.enabled = !(n & (1 << i))));
      const b = g.world.balls[0];
      Object.assign(b, { x: layout.scoop.x, y: layout.scoop.y });
      g.update(1 / 60, idle);
      expect(b.held).toBe(true);
      for (let i = 0; i < 60 * 12 && (b.held || b.y < 850); i++) g.update(1 / 60, idle);
      if (b.x < 58 || b.x > 502) lost++;
    }
    expect(lost / tries).toBeLessThan(0.04);
  });
});
