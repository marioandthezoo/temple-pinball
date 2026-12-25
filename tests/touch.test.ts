import { beforeEach, expect, test } from 'vitest';
import { FlipperButtons } from '../src/touch';
import { idle, started } from './play';

let left: EventTarget;
let right: EventTarget;
let page: EventTarget;
let buttons: FlipperButtons;

function finger(target: EventTarget, type: string, pointerId: number, isPrimary = false, button = 0): Event {
  const e = Object.assign(new Event(type, { cancelable: true }), { pointerId, isPrimary, button });
  target.dispatchEvent(e);
  return e;
}
const held = () => {
  const { left: l, right: r } = buttons.addTo(idle);
  return [l, r];
};

beforeEach(() => {
  [left, right, page] = [new EventTarget(), new EventTarget(), new EventTarget()];
  buttons = new FlipperButtons(left, right, page);
});

test('each thumb holds its own flipper', () => {
  finger(left, 'pointerdown', 1, true);
  expect(held()).toEqual([true, false]);
  finger(right, 'pointerdown', 2);
  expect(held()).toEqual([true, true]);
  finger(page, 'pointerup', 1);
  expect(held()).toEqual([false, true]);
  finger(page, 'pointercancel', 2);
  expect(held()).toEqual([false, false]);
});

test('two fingers on one button hold it until both lift', () => {
  finger(left, 'pointerdown', 1, true);
  finger(left, 'pointerdown', 2);
  finger(page, 'pointerup', 1);
  expect(held()).toEqual([true, false]);
  finger(page, 'pointerup', 2);
  expect(held()).toEqual([false, false]);
});

test('a flipper does not stay up when the browser loses track of a finger', () => {
  finger(left, 'pointerdown', 1, true);
  // No lift is reported. The next touch is the only finger on the screen.
  finger(right, 'pointerdown', 2, true);
  expect(held()).toEqual([false, true]);
  buttons.releaseAll();
  expect(held()).toEqual([false, false]);
});

test('the buttons add to the keyboard and leave the rest of its input alone', () => {
  finger(right, 'pointerdown', 1, true);
  expect(buttons.addTo({ ...idle, left: true, plunger: true })).toEqual({ ...idle, left: true, right: true, plunger: true });
  finger(page, 'pointerup', 1);
  expect(buttons.addTo({ ...idle, right: true }).right).toBe(true);
});

test('a press does not select, magnify or open a menu; a right click does not flip', () => {
  expect(finger(left, 'touchstart', 1).defaultPrevented).toBe(true);
  expect(finger(right, 'contextmenu', 1).defaultPrevented).toBe(true);
  finger(left, 'pointerdown', 1, true, 2);
  expect(held()).toEqual([false, false]);
});

test('holding and letting go of the right button launches the ball', () => {
  const g = started();
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) g.update(1 / 60, buttons.addTo(idle));
  };
  run(0.2);
  finger(right, 'pointerdown', 1, true);
  run(0.6);
  expect(g.plungerCharging).toBe(true);
  finger(page, 'pointerup', 1);
  run(0.2);
  expect(g.ballOnPlunger()).toBeNull();
});
