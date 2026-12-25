import './styles.css';
import { Sound } from './audio';
import { Game, fmt } from './game';
import { LOGICAL_H, LOGICAL_W, Renderer } from './render';
import { Controls } from './input';
import { FlipperButtons } from './touch';
import { SETTING_KEYS, type Settings, parseSettings } from './settings';

const byId = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el;
};
const canvas = byId('table') as HTMLCanvasElement;
const menu = byId('menu');
const scoresEl = byId('scores');
const pad = byId('pad');
const flipLeft = byId('flip-left');
const flipRight = byId('flip-right');

const SETTINGS_KEY = 'temple-pinball.settings';
const sound = new Sound();
const game = new Game(sound);
const renderer = new Renderer(canvas, game);
const controls = new Controls();
const buttons = new FlipperButtons(flipLeft, flipRight);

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
  buttons.releaseAll();
  if (p) {
    game.cancelPlunge();
    menuButtons[0].focus();
    void sound.ctx?.suspend();
  } else {
    (document.activeElement as HTMLElement | null)?.blur();
    void sound.ctx?.resume();
  }
}

// Touch screens get on-screen buttons. They go away when a keyboard is used
// and come back at the next touch.
let touch = matchMedia('(pointer: coarse)').matches;
/** Room beside the table, in CSS pixels, that is enough for the buttons. */
const BESIDE = 120;
function fit(): void {
  const room = (window.innerWidth - (window.innerHeight * LOGICAL_W) / LOGICAL_H) / 2;
  document.body.classList.toggle('touch', touch);
  document.body.classList.toggle('beside', room >= BESIDE);
  document.body.style.setProperty('--beside', `${room}px`);
  // With no room beside the table, it moves up to leave them a strip below.
  const top = parseFloat(getComputedStyle(document.body).paddingTop) || 0;
  renderer.resize(touch, top, touch && room < BESIDE ? pad.offsetHeight : 0);
}
function setTouch(on: boolean): void {
  if (on === touch) return;
  touch = on;
  buttons.releaseAll();
  fit();
}
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse') setTouch(true);
});
const startButton = byId('start');
const pauseButton = byId('pause');
let startedAt = -Infinity;
startButton.addEventListener('click', () => {
  sound.unlock();
  if (game.phase !== 'attract') return;
  game.startGame();
  startedAt = performance.now();
});
pauseButton.addEventListener('click', () => {
  // The second tap of a double tap on Start lands here.
  if (performance.now() - startedAt > 600) setPaused(true);
});
// Browsers make no click while another finger is down, such as one holding a flipper.
for (const button of [startButton, pauseButton]) {
  button.addEventListener('touchend', (e) => {
    e.preventDefault();
    button.click();
  });
}

/** Keep the buttons in step with the game. */
function updatePad(): void {
  document.body.classList.toggle('attract', game.phase === 'attract');
  flipLeft.classList.toggle('down', buttons.held('left'));
  flipRight.classList.toggle('down', buttons.held('right'));
  const label = !game.ballToLaunch() ? 'Right' : game.plungerCharging ? 'Let go to launch' : 'Hold to launch';
  if (flipRight.textContent !== label) flipRight.textContent = label;
}

controls.onAnyKey = () => sound.unlock();
controls.onPlayKey = () => setTouch(false);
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
// Nobody can control the ball while the window is hidden or another one takes
// the keys, so stop the game.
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

window.addEventListener('resize', fit);
// A phone may report its safe areas only after the page has loaded.
new ResizeObserver(fit).observe(document.body);
fit();

let last = performance.now();
let lastPhase = game.phase;
function frame(now: number): void {
  const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
  last = now;
  if (!paused) game.update(dt, buttons.addTo(controls.read()));
  if (touch) updatePad();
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
