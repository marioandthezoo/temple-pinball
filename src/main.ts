import './styles.css';
import { Sound } from './audio';
import { Game, fmt } from './game';
import { Renderer } from './render';
import { Controls } from './input';
import { SETTING_KEYS, type Settings, parseSettings } from './settings';

const byId = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el;
};
const canvas = byId('table') as HTMLCanvasElement;
const menu = byId('menu');
const scoresEl = byId('scores');

const SETTINGS_KEY = 'temple-pinball.settings';
const sound = new Sound();
const game = new Game(sound);
const renderer = new Renderer(canvas, game);
const controls = new Controls();

const readStored = (): string | null => {
  try {
    return localStorage.getItem(SETTINGS_KEY);
  } catch {
    return null; // Storage blocked: use defaults.
  }
};
const settings: Settings = parseSettings(readStored());
const LABELS: Record<keyof Settings, string> = { music: 'Music', sfx: 'Sound effects', voice: 'Voice callouts' };

function applySettings(): void {
  sound.setMusic(settings.music);
  sound.setSfx(settings.sfx);
  sound.voiceOn = settings.voice;
  for (const key of SETTING_KEYS) {
    const b = menu.querySelector(`[data-act="${key}"]`);
    if (b) b.textContent = `${LABELS[key]}: ${settings[key] ? 'on' : 'off'}`;
  }
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Not persisted.
  }
}
applySettings();

const menuButtons = Array.from(menu.querySelectorAll('button'));
let paused = false;
function setPaused(p: boolean): void {
  paused = p;
  menu.hidden = !p;
  controls.menuOpen = p;
  controls.releaseAll();
  if (p) {
    game.cancelPlunge();
    menuButtons[0].focus();
    void sound.ctx?.suspend();
  } else {
    (document.activeElement as HTMLElement | null)?.blur();
    void sound.ctx?.resume();
  }
}

controls.onAnyKey = () => {
  document.body.classList.add('has-keyboard');
  sound.unlock();
};
controls.onPause = () => setPaused(!paused);
controls.onMusic = () => {
  settings.music = !settings.music;
  applySettings();
};
controls.onMenuMove = (step) => {
  const i = menuButtons.indexOf(document.activeElement as HTMLButtonElement);
  const next = i < 0 ? 0 : (i + step + menuButtons.length) % menuButtons.length;
  menuButtons[next].focus();
};
// A click beside the buttons must not lose the keyboard's place in the menu.
menu.addEventListener('focusout', (e) => {
  if (paused && document.hasFocus() && !menu.contains(e.relatedTarget as Node | null)) (e.target as HTMLElement).focus();
});
menu.addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).closest('button')?.dataset.act;
  if (!act) return;
  if (act === 'resume') setPaused(false);
  else if (act === 'restart') {
    setPaused(false);
    sound.unlock();
    game.startGame();
  } else {
    const key = SETTING_KEYS.find((k) => k === act);
    if (!key) return;
    settings[key] = !settings[key];
    applySettings();
  }
});
// Without the keyboard nobody can control the ball, so stop the game when the
// window is hidden or another one takes the keys.
const pauseWhenAway = (): void => {
  if (!paused && game.phase !== 'attract') setPaused(true);
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseWhenAway();
});
window.addEventListener('blur', pauseWhenAway);

function renderScores(): void {
  scoresEl.replaceChildren(
    ...game.highScores.map((s) => {
      const li = document.createElement('li');
      li.textContent = fmt(s);
      return li;
    }),
  );
}
renderScores();

window.addEventListener('resize', () => renderer.resize());
renderer.resize();

let last = performance.now();
let lastPhase = game.phase;
function frame(now: number): void {
  const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
  last = now;
  if (!paused) game.update(dt, controls.read());
  renderer.draw(now / 1000);
  if (game.phase !== lastPhase) {
    lastPhase = game.phase;
    renderScores();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Installable / offline in the browser when served over HTTPS.
const isNative = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol === 'https:' && !isNative) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Handle on the running game for browser checks. Development server only.
if (import.meta.env.DEV) (window as unknown as { __pinball: Game }).__pinball = game;
