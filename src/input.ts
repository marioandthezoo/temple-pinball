// Keyboard (Shift keys = flippers) and touch (left/right halves) input.
import type { Input } from './game';

export class Controls {
  private keys = new Set<string>();
  private touches = new Map<number, 'L' | 'R'>();
  private startPulse = false;
  private nudgeQueue: { x: number; y: number }[] = [];
  touchEnabled = false;
  onPause: () => void = () => {};
  onMusic: () => void = () => {};
  onAnyInput: () => void = () => {};

  constructor(target: HTMLElement) {
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.keyUp(e));
    window.addEventListener('blur', () => this.releaseAll());
    target.addEventListener('pointerdown', (e) => this.pointerDown(e));
    window.addEventListener('pointerup', (e) => this.pointerUp(e));
    window.addEventListener('pointercancel', (e) => this.pointerUp(e));
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    if (matchMedia('(pointer: coarse)').matches) this.touchEnabled = true;
    this.listenShake();
  }

  private keyDown(e: KeyboardEvent): void {
    if (e.repeat) {
      if (this.isGameKey(e.code)) e.preventDefault();
      return;
    }
    this.onAnyInput();
    // macOS can skip the keyup of one Shift while the other is held; resync.
    if (!e.shiftKey) {
      this.keys.delete('ShiftLeft');
      this.keys.delete('ShiftRight');
    }
    switch (e.code) {
      case 'Escape':
      case 'KeyP':
        this.onPause();
        return;
      case 'KeyM':
        this.onMusic();
        return;
      case 'KeyZ':
        this.nudgeQueue.push({ x: 1, y: -0.4 });
        break;
      case 'Slash':
        this.nudgeQueue.push({ x: -1, y: -0.4 });
        break;
      case 'ArrowUp':
        this.nudgeQueue.push({ x: 0, y: -1 });
        break;
    }
    if (this.isGameKey(e.code)) e.preventDefault();
    this.keys.add(e.code);
    if (['ShiftLeft', 'ShiftRight', 'Enter', 'Space', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'ControlRight'].includes(e.code)) {
      this.startPulse = true;
    }
  }

  private keyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    if (!e.shiftKey) {
      this.keys.delete('ShiftLeft');
      this.keys.delete('ShiftRight');
    }
  }

  private isGameKey(code: string): boolean {
    return ['Space', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Enter', 'Slash'].includes(code);
  }

  private pointerDown(e: PointerEvent): void {
    this.onAnyInput();
    if (e.pointerType === 'touch' || e.pointerType === 'pen') this.touchEnabled = true;
    e.preventDefault();
    const side = e.clientX < window.innerWidth / 2 ? 'L' : 'R';
    this.touches.set(e.pointerId, side);
    this.startPulse = true;
    if (navigator.vibrate) {
      try {
        navigator.vibrate(12);
      } catch {
        // Not allowed: ignore.
      }
    }
  }

  private pointerUp(e: PointerEvent): void {
    this.touches.delete(e.pointerId);
  }

  private releaseAll(): void {
    this.keys.clear();
    this.touches.clear();
  }

  /** Phone shake = nudge (Android exposes devicemotion without a prompt). */
  private listenShake(): void {
    let last = 0;
    window.addEventListener('devicemotion', (e) => {
      const a = e.acceleration;
      if (!a || a.x === null || a.y === null) return;
      const mag = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0);
      const now = performance.now();
      if (mag > 16 && now - last > 400) {
        last = now;
        this.nudgeQueue.push({ x: Math.sign(-(a.x ?? 0)) * 0.8, y: -0.6 });
      }
    });
  }

  get touchLeft(): boolean {
    for (const s of this.touches.values()) if (s === 'L') return true;
    return false;
  }

  get touchRight(): boolean {
    for (const s of this.touches.values()) if (s === 'R') return true;
    return false;
  }

  read(): Input {
    const k = this.keys;
    const input: Input = {
      left: k.has('ShiftLeft') || k.has('ArrowLeft') || k.has('ControlLeft') || this.touchLeft,
      right: k.has('ShiftRight') || k.has('ArrowRight') || k.has('ControlRight') || this.touchRight,
      plunger: k.has('Space') || k.has('ArrowDown') || k.has('Enter'),
      start: this.startPulse,
      nudge: this.nudgeQueue.shift() ?? null,
    };
    this.startPulse = false;
    return input;
  }
}
