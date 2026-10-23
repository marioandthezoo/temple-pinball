import { describe, expect, test } from 'vitest';
import { World, makeBall, makeSeg } from '../src/physics';
import { buildTable } from '../src/table';

describe('physics', () => {
  test('ball falls under gravity', () => {
    const w = new World();
    const b = makeBall(100, 100);
    w.balls.push(b);
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    expect(b.y).toBeGreaterThan(300);
  });

  test('fast ball does not tunnel through a wall', () => {
    const w = new World();
    w.gravity = 0;
    w.segs.push(makeSeg(0, 200, 400, 200, { r: 3 }));
    const b = makeBall(200, 100);
    b.vy = 4000;
    w.balls.push(b);
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    expect(b.y).toBeLessThan(200);
    expect(b.vy).toBeLessThan(0);
  });

  test('one-way gate lets the ball up but not back down', () => {
    const t = buildTable();
    const b = makeBall(560, 1046);
    b.vy = -2000;
    t.world.balls.push(b);
    let passedUp = false;
    for (let i = 0; i < 240; i++) {
      t.world.step(1 / 60);
      if (b.y < 300) passedUp = true;
      if (passedUp) expect(b.x > 545 && b.y > 360).toBe(false);
    }
    expect(passedUp).toBe(true);
  });

  test('flipper shot sends a cradled ball up the table', () => {
    const t = buildTable();
    const b = makeBall(79, 790);
    t.world.balls.push(b);
    // Cradle on the raised flipper, drop it, then flip as the ball rolls out.
    t.flipL.pressed = true;
    for (let i = 0; i < 90; i++) t.world.step(1 / 60);
    t.flipL.pressed = false;
    let minY = Infinity;
    for (let i = 0; i < 480; i++) {
      if (i === 67) t.flipL.pressed = true;
      t.world.step(1 / 240);
      minY = Math.min(minY, b.y);
    }
    expect(minY).toBeLessThan(600);
  });
});
