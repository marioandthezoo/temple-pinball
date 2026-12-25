// Keyboard input. The on-screen buttons for touch screens are in touch.ts.
import type { Input } from './game';

const LEFT = ['ShiftLeft', 'ArrowLeft', 'ControlLeft'];
const RIGHT = ['ShiftRight', 'ArrowRight', 'ControlRight'];
const PLUNGER = ['Space', 'ArrowDown', 'Enter'];
/** Shift is left out on purpose: browsers do not count a lone modifier key as
 *  permission to play sound, so a game started with Shift would be silent. */
const START = ['Enter', 'Space'];
const NUDGE: Record<string, { x: number; y: number }> = {
  KeyZ: { x: 1, y: -0.4 },
  Slash: { x: -1, y: -0.4 },
  ArrowUp: { x: 0, y: -1 },
};
const GAME_KEYS = new Set([...LEFT, ...RIGHT, ...PLUNGER, ...Object.keys(NUDGE)]);

export class Controls {
  private keys = new Set<string>();
  /** Shift and Ctrl keys that are physically down. Unlike `keys`, this survives
   *  releaseAll(), so a later release is still recognised. */
  private modifiers = new Set<string>();
  private startPulse = false;
  private nudgeQueue: { x: number; y: number }[] = [];
  /** While the menu is open, keys drive the menu instead of the table. */
  menuOpen = false;
  onPause: () => void = () => {};
  onMusic: () => void = () => {};
  onAnyKey: () => void = () => {};
  /** A key that plays the game was pressed, so there is a keyboard. */
  onPlayKey: () => void = () => {};
  /** Move the menu selection by one, up (-1) or down (1). */
  onMenuMove: (step: 1 | -1) => void = () => {};

  constructor(
    target: EventTarget = window,
    private isMac = /Mac/.test(navigator.platform),
  ) {
    target.addEventListener('keydown', (e) => this.keyDown(e as KeyboardEvent));
    target.addEventListener('keyup', (e) => this.keyUp(e as KeyboardEvent));
    target.addEventListener('blur', () => {
      this.releaseAll();
      this.modifiers.clear();
    });
  }

  private keyDown(e: KeyboardEvent): void {
    // Android turns an Esc press, repeat or release that the page did not
    // handle into Back, which would leave the app.
    if (e.code === 'Escape') e.preventDefault();
    if (this.trackModifiers(e, true)) return;
    // Leave Cmd / Alt shortcuts to the browser. macOS sends no keyup for keys
    // released while Cmd is down, so let go of everything as well.
    if (e.metaKey || e.altKey) {
      this.releaseAll();
      return;
    }
    if (this.menuOpen) {
      this.menuKey(e);
      return;
    }
    if (e.repeat) {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      return;
    }
    this.onAnyKey();
    if (e.code === 'Escape' || (e.code === 'KeyP' && !e.ctrlKey)) {
      e.preventDefault();
      this.onPause();
      return;
    }
    if (e.code === 'KeyM' && !e.ctrlKey) {
      this.onMusic();
      return;
    }
    if (!GAME_KEYS.has(e.code)) return;
    e.preventDefault();
    this.onPlayKey();
    this.keys.add(e.code);
    if (NUDGE[e.code]) this.nudgeQueue.push(NUDGE[e.code]);
    if (START.includes(e.code)) this.startPulse = true;
  }

  /** Enter and Space are left alone so they press the focused button. */
  private menuKey(e: KeyboardEvent): void {
    const tab = e.code === 'Tab' && !e.ctrlKey;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      if (!e.repeat) this.onPause();
    } else if (e.code === 'ArrowUp' || (tab && e.shiftKey)) {
      e.preventDefault();
      this.onMenuMove(-1);
    } else if (e.code === 'ArrowDown' || tab) {
      e.preventDefault();
      this.onMenuMove(1);
    } else if (e.repeat && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
    }
  }

  private keyUp(e: KeyboardEvent): void {
    if (e.code === 'Escape') e.preventDefault();
    this.keys.delete(e.code);
    this.trackModifiers(e, false);
  }

  /**
   * Follow the Shift and Ctrl keys. Returns true when a keydown is really a
   * release: with both Shifts (or both Ctrls) held, Chrome and Safari on macOS
   * report letting go of one as a second keydown of that key.
   */
  private trackModifiers(e: KeyboardEvent, down: boolean): boolean {
    // Neither side is down any more: drop one whose release was never reported.
    if (!e.shiftKey) this.drop('ShiftLeft', 'ShiftRight');
    if (!e.ctrlKey) this.drop('ControlLeft', 'ControlRight');
    if (!/^(Shift|Control)/.test(e.code)) return false;
    if (down && this.isMac && !e.repeat && this.modifiers.has(e.code)) {
      this.drop(e.code);
      return true;
    }
    if (down) this.modifiers.add(e.code);
    else this.modifiers.delete(e.code);
    return false;
  }

  private drop(...codes: string[]): void {
    for (const code of codes) {
      this.keys.delete(code);
      this.modifiers.delete(code);
    }
  }

  releaseAll(): void {
    this.keys.clear();
    this.nudgeQueue.length = 0;
    this.startPulse = false;
  }

  private held(codes: string[]): boolean {
    return codes.some((k) => this.keys.has(k));
  }

  read(): Input {
    const input: Input = {
      left: this.held(LEFT),
      right: this.held(RIGHT),
      plunger: this.held(PLUNGER),
      start: this.startPulse,
      nudge: this.nudgeQueue.shift() ?? null,
    };
    this.startPulse = false;
    return input;
  }
}
