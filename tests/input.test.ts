import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { Controls } from '../src/input';

let target: EventTarget;
let controls: Controls;

/** Sends a key event and returns it, so a test can see if it was handled. */
function key(type: 'keydown' | 'keyup', code: string, mods: Partial<KeyboardEvent> = {}): Event {
  const shift = type === 'keydown' && code.startsWith('Shift');
  const e = Object.assign(new Event(type, { cancelable: true }), { code, shiftKey: shift, ctrlKey: false, altKey: false, metaKey: false, repeat: false, ...mods });
  target.dispatchEvent(e);
  return e;
}

beforeEach(() => {
  target = new EventTarget();
  controls = new Controls(target, false);
});

describe('playing', () => {
  test('each Shift key holds its own flipper', () => {
    key('keydown', 'ShiftLeft');
    expect(controls.read()).toMatchObject({ left: true, right: false });
    key('keydown', 'ShiftRight');
    expect(controls.read()).toMatchObject({ left: true, right: true });
    key('keyup', 'ShiftLeft', { shiftKey: true });
    expect(controls.read()).toMatchObject({ left: false, right: true });
    key('keyup', 'ShiftRight');
    expect(controls.read()).toMatchObject({ left: false, right: false });
  });

  test('a missed keyup for one Shift clears once neither is down', () => {
    key('keydown', 'ShiftLeft');
    key('keydown', 'ShiftRight');
    key('keyup', 'ShiftRight', { shiftKey: false });
    expect(controls.read()).toMatchObject({ left: false, right: false });
  });

  test('on a Mac, one Shift can tap while the other is held', () => {
    controls = new Controls((target = new EventTarget()), true);
    const left: boolean[] = [];
    // With the right Shift down, a Mac sends keydown for the left one's release too.
    key('keydown', 'ShiftRight');
    for (let i = 0; i < 4; i++) {
      key('keydown', 'ShiftLeft');
      left.push(controls.read().left);
    }
    expect(left).toEqual([true, false, true, false]);
    expect(controls.read().right).toBe(true);
    key('keyup', 'ShiftRight');
    expect(controls.read()).toMatchObject({ left: false, right: false });
  });

  test('on a Mac, the same goes for Ctrl, and for a Shift held through the menu', () => {
    controls = new Controls((target = new EventTarget()), true);
    const ctrl = { ctrlKey: true };
    key('keydown', 'ControlRight', ctrl);
    key('keydown', 'ControlLeft', ctrl);
    key('keydown', 'ControlLeft', ctrl); // released
    expect(controls.read()).toMatchObject({ left: false, right: true });
    key('keyup', 'ControlRight');

    key('keydown', 'ShiftRight');
    controls.menuOpen = true;
    controls.releaseAll();
    controls.menuOpen = false;
    key('keydown', 'ShiftLeft');
    key('keydown', 'ShiftRight'); // released
    expect(controls.read()).toMatchObject({ left: true, right: false });
    key('keydown', 'ShiftRight'); // pressed again
    expect(controls.read()).toMatchObject({ left: true, right: true });
  });

  test('Enter and Space start a game; a flipper key does not', () => {
    key('keydown', 'ShiftLeft');
    key('keydown', 'ArrowRight');
    expect(controls.read().start).toBe(false);
    for (const code of ['Enter', 'Space']) {
      key('keydown', code);
      expect(controls.read().start).toBe(true);
      expect(controls.read().start).toBe(false);
    }
  });

  test('Ctrl can flip while other keys still work', () => {
    key('keydown', 'ControlLeft', { ctrlKey: true });
    key('keydown', 'ArrowRight', { ctrlKey: true });
    expect(controls.read()).toMatchObject({ left: true, right: true });
  });

  test('Cmd and Alt shortcuts are left to the browser and drop held keys', () => {
    const onPause = vi.fn();
    controls.onPause = onPause;
    key('keydown', 'ShiftLeft');
    expect(key('keydown', 'ArrowLeft', { altKey: true }).defaultPrevented).toBe(false);
    expect(key('keydown', 'KeyP', { metaKey: true }).defaultPrevented).toBe(false);
    expect(onPause).not.toHaveBeenCalled();
    expect(controls.read()).toMatchObject({ left: false, right: false });
  });

  test('only keys that play the game show that there is a keyboard', () => {
    const onPlayKey = vi.fn();
    controls.onPlayKey = onPlayKey;
    // A phone sends some of these for its own buttons.
    for (const code of ['', 'AudioVolumeUp', 'Escape', 'KeyM']) key('keydown', code);
    expect(onPlayKey).not.toHaveBeenCalled();
    key('keydown', 'ShiftLeft');
    key('keydown', 'Enter');
    expect(onPlayKey).toHaveBeenCalledTimes(2);
  });

  test('losing window focus releases the flippers', () => {
    key('keydown', 'ShiftLeft');
    target.dispatchEvent(new Event('blur'));
    expect(controls.read().left).toBe(false);
  });
});

describe('menu', () => {
  test('Esc is fully handled, so Android does not treat it as Back', () => {
    const onPause = vi.fn();
    controls.onPause = onPause;
    const press = () => [key('keydown', 'Escape'), key('keydown', 'Escape', { repeat: true }), key('keyup', 'Escape')];
    expect(press().every((e) => e.defaultPrevented)).toBe(true);
    controls.menuOpen = true;
    expect(press().every((e) => e.defaultPrevented)).toBe(true);
    expect(onPause).toHaveBeenCalledTimes(2);
  });

  test('arrows and Tab move the selection, Enter and Space reach the button', () => {
    const steps: number[] = [];
    controls.onMenuMove = (s) => steps.push(s);
    controls.menuOpen = true;
    for (const code of ['ArrowDown', 'Tab', 'ArrowUp', 'ShiftLeft']) key('keydown', code);
    key('keydown', 'Tab', { shiftKey: true });
    expect(steps).toEqual([1, 1, -1, -1]);
    expect(key('keydown', 'Enter').defaultPrevented).toBe(false);
    expect(key('keydown', 'Space').defaultPrevented).toBe(false);
    // Holding Enter must not press the button again and again.
    expect(key('keydown', 'Enter', { repeat: true }).defaultPrevented).toBe(true);
  });

  test('keys pressed in the menu do not reach the table afterwards', () => {
    controls.menuOpen = true;
    for (let i = 0; i < 12; i++) key('keydown', 'KeyZ');
    key('keydown', 'Enter');
    controls.menuOpen = false;
    expect(controls.read()).toEqual({ left: false, right: false, plunger: false, start: false, nudge: null });
  });
});

test('the game has no camera, microphone, motion or gesture input', () => {
  const src = join(import.meta.dirname, '../src');
  const files = readdirSync(src).filter((f) => /\.(ts|js)$/.test(f));
  expect(files).toContain('touch.ts');
  for (const f of files) {
    const code = readFileSync(join(src, f), 'utf8');
    expect(code, f).not.toMatch(/getUserMedia|mediaDevices|devicemotion|deviceorientation|geolocation|vibrate/i);
    // Fingers count on the buttons only: nothing follows how they move.
    expect(code, f).not.toMatch(/['"](touch|pointer|mouse)move['"]|['"]gesture\w*['"]/i);
  }
});
