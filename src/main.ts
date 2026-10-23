import './styles.css';
import { Sound } from './audio';
import { Game, fmt } from './game';
import { Renderer } from './render';
import { Controls } from './input';

const canvas = document.getElementById('table') as HTMLCanvasElement;
const menu = document.getElementById('menu')!;
const pauseBtn = document.getElementById('pause-btn')!;
const scoresEl = document.getElementById('scores')!;

const SETTINGS_KEY = 'temple-pinball.settings';
const sound = new Sound();
const game = new Game(sound);
const renderer = new Renderer(canvas, game);
const controls = new Controls(canvas);

interface Settings {
  music: boolean;
  sfx: boolean;
  voice: boolean;
}
let settings: Settings = { music: true, sfx: true, voice: true };
try {
  settings = { ...settings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
} catch {
  // Defaults.
}
function applySettings(): void {
  sound.setMusic(settings.music);
  sound.setSfx(settings.sfx);
  sound.voiceOn = settings.voice;
  const set = (act: string, label: string, on: boolean) => {
    const b = menu.querySelector(`[data-act="${act}"]`);
    if (b) b.textContent = `${label}: ${on ? 'on' : 'off'}`;
  };
  set('music', 'Music', settings.music);
  set('sfx', 'Sound effects', settings.sfx);
  set('voice', 'Voice callouts', settings.voice);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Not persisted.
  }
}
applySettings();

let paused = false;
function setPaused(p: boolean): void {
  paused = p;
  menu.hidden = !p;
  if (p) void sound.ctx?.suspend();
  else void sound.ctx?.resume();
}

controls.onAnyInput = () => sound.unlock();
controls.onPause = () => setPaused(!paused);
controls.onMusic = () => {
  settings.music = !settings.music;
  applySettings();
};
pauseBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  sound.unlock();
  setPaused(!paused);
});
menu.addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).dataset.act;
  if (!act) return;
  sound.unlock();
  if (act === 'resume') setPaused(false);
  else if (act === 'restart') {
    setPaused(false);
    game.startGame();
  } else {
    settings[act as keyof Settings] = !settings[act as keyof Settings];
    applySettings();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.phase !== 'attract') setPaused(true);
});

function renderScores(): void {
  scoresEl.innerHTML = game.highScores.map((s) => `<li>${fmt(s)}</li>`).join('');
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
  renderer.draw(now / 1000, { enabled: controls.touchEnabled, left: controls.touchLeft, right: controls.touchRight });
  if (game.phase !== lastPhase) {
    lastPhase = game.phase;
    renderScores();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Installable / offline on Android Chrome when served over HTTPS.
const isNative = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !isNative) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Debug/testing hook.
(window as unknown as { __pinball: Game }).__pinball = game;
