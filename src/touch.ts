// The two on-screen flipper buttons for phones and tablets. They do what the
// Shift keys do: the right one also pulls the plunger. Only the buttons count;
// there are no swipes, tilting or shaking.
import type { Input } from './game';

type Side = 'left' | 'right';

export class FlipperButtons {
  /** The fingers that are down. Each keeps its button until it lifts, even if it slides off. */
  private fingers = new Map<number, Side>();

  constructor(left: EventTarget, right: EventTarget, target: EventTarget = window) {
    for (const [side, button] of [['left', left], ['right', right]] as const) {
      button.addEventListener('pointerdown', (e) => this.press(e as PointerEvent, side));
      // A long or double press must not select, magnify or open a menu.
      button.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      button.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    for (const type of ['pointerup', 'pointercancel']) {
      target.addEventListener(type, (e) => this.fingers.delete((e as PointerEvent).pointerId));
    }
  }

  private press(e: PointerEvent, side: Side): void {
    if (e.button !== 0) return;
    // The first finger to touch the screen: any other is a lift we never heard of.
    if (e.isPrimary) this.fingers.clear();
    this.fingers.set(e.pointerId, side);
  }

  held(side: Side): boolean {
    return [...this.fingers.values()].includes(side);
  }

  releaseAll(): void {
    this.fingers.clear();
  }

  /** The keyboard's input with the buttons added. */
  addTo(input: Input): Input {
    return { ...input, left: input.left || this.held('left'), right: input.right || this.held('right') };
  }
}
