// Keyboard input. The keyboard is the only way to play: there is no touch,
// pointer, motion-sensor or camera input anywhere in the game.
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
  private startPulse = false;
  private nudgeQueue: { x: number; y: number }[] = [];
  /** While the menu is open, keys drive the menu instead of the table. */
  menuOpen = false;
  onPause: () => void = () => {};
  onMusic: () => void = () => {};
  onAnyKey: () => void = () => {};
  /** Move the menu selection by one, up (-1) or down (1). */
  onMenuMove: (step: 1 | -1) => void = () => {};

  constructor(
    target: EventTarget = window,
    private isMac = /Mac/.test(navigator.platform),
  ) {
    target.addEventListener('keydown', (e) => this.keyDown(e as KeyboardEvent));
    target.addEventListener('keyup', (e) => this.keyUp(e as KeyboardEvent));
    target.addEventListener('blur', () => this.releaseAll());
  }

  private keyDown(e: KeyboardEvent): void {
    // Android turns an Esc press, repeat or release that the page did not
    // handle into Back, which would leave the app.
    if (e.code === 'Escape') e.preventDefault();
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
    // No Shift is down any more: drop one whose release was never reported.
    if (!e.shiftKey) this.dropShift();
    // Chrome and Safari on macOS report letting go of one Shift, while the other
    // is still held, as a second keydown of the key that was released.
    if (this.isMac && e.code.startsWith('Shift') && this.keys.delete(e.code)) return;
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
    if (!e.shiftKey) this.dropShift();
  }

  private dropShift(): void {
    this.keys.delete('ShiftLeft');
    this.keys.delete('ShiftRight');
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
