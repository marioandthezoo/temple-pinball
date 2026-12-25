# Temple of the Golden Idol — Pinball

An adventure-archaeologist pinball table (whips, idols, snake pits, rolling boulders and mine carts) for **laptops (MacBook)**, played with the Shift keys, and for **phones and tablets**, played with two on-screen buttons. Real-time ball physics, a dot-matrix score display, and a fully synthesized cabinet soundscape. There are no audio or image files to load: the sounds are generated live with Web Audio, and the scenery is painted by code.

> A fan-made game inspired by classic adventure films, not affiliated with or endorsed by their owners. The artwork and music are original; some adventure names nod to the films.

## Controls

| Key | What it does |
|---|---|
| `Enter` (or `Space`) | Start a game |
| `Left Shift` (also `←`, `Left Ctrl`) | Left flipper |
| `Right Shift` (also `→`, `Right Ctrl`) | Right flipper |
| Hold `Right Shift`, `Space`, `↓` or `Enter` | Pull the plunger; let go to launch (longer hold = harder plunge) |
| `Z` · `/` · `↑` | Nudge left, right, forward |
| `P` or `Esc` | Pause and settings (`↑` `↓` to choose, `Enter` to select). The game also pauses if you switch to another window |
| `M` | Music on/off |

On a touch screen, buttons appear below the table, or beside it where there is room:

| Button | What it does |
|---|---|
| **Start game** | Start a game |
| **Left**, **Right** | Flippers |
| Hold **Right** | Pull the plunger; let go to launch |
| Pause (two bars) | Pause and settings |

They go away when you use a keyboard and come back when you touch the screen. Nudging needs a keyboard. The game does not use the camera, microphone, motion sensors or gestures, and tapping the table itself does nothing.

Too many nudges → **DANGER** warnings → **TILT** (you lose your flippers and bonus for that ball).

## The scenes

Each adventure repaints the table and the backdrop around it: a jungle pyramid at sunset, a torch-lit treasure hall, a boulder cave, a cobra crypt, a crystal mine over lava, and a desert canyon for the Grail Quest. The dot-matrix display plays a matching animation behind the score. If your system asks for reduced motion, the shaking, flickering and drifting dust are turned off.

## The layouts

The playfield changes shape with **every new ball**. There are eight layouts, dealt in shuffled order, so you see them all before any comes round again. The display shows its name as the ball is served.

| Layout | Its mirror image | What is different |
|---|---|---|
| The Golden Temple | The Mirror Tomb | Snakes in a row at the centre, mine cart on one side, idol on the other |
| The Serpent Cavern | The Buried Shrine | Mine cart up the middle, snakes on a slanted bank |
| The Lost Mine | The River of Gold | Steep mine cart off centre, bumpers and idol together |
| The Hidden Well | The Forgotten Ruins | Idol in the centre behind a guard of three scattered snakes, four bumpers |

A ball that is saved, and the extra balls of a multiball, stay on the same layout. Your score, locked idols and finished adventures carry over. The flippers, slingshots, outer lanes and shooter lane never move.

## The table

- **A-R-K top lanes**: light all three to raise the bonus multiplier (up to 6×). Flipper buttons rotate the lit lanes. A plunge into the blinking lane is a **Skill Shot**: about half a pull reaches the lanes, a full one flies past.
- **Idol pop bumpers**, **slingshots**, and a **spinner** in the left orbit.
- **Snake Pit drop targets**: clear the bank to light **Idol Lock** at the scoop.
- **H-A-T standups**: complete them to re-light the left-outlane **kickback**.
- **Mine Cart ramp**: needs a firm shot. Weak shots roll back down. The ball rides a cart over the track and down to a flipper.
- **Left/right orbits** loop around the top of the table: shoot across from the opposite flipper, up through the one-way flap. Back-to-back major shots score **combos**.
- **Idol scoop** starts the adventures:
  - *Raid the Temple*: ramp ×3 (bumpers worth more)
  - *Boulder Run*: orbits ×3 while a boulder rolls across the table
  - *Well of Souls*: snake targets ×6
  - *Mine Cart Chase*: ramps & orbits ×4
  - finish all four → **Grail Quest** (every shot 100K)
- **Ark Multiball**: lock 3 idols. During multiball every ramp is a **Jackpot**, and every 3rd jackpot lights the **Super Jackpot** at the scoop.
- Ball save at the start of every ball, extra ball after 5 ramps, end-of-ball bonus count, high-score table.

## Play it

### On a MacBook (or any computer)

```bash
npm install
npm run dev          # opens on http://localhost:5191
```

To get a single file you can double-click without a server:

```bash
npm run build:single # → dist-single/index.html
```

It should run in any current browser; it has been tested in Chromium only. Sound starts when you start a game, because browsers do not allow it before a key press or a tap.

### On any device, from a link

The included workflow (`.github/workflows/pages.yml`) publishes the game with GitHub Pages every time `main` changes. Switch it on once: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**, then run the *Website* workflow or push to `main`. The address is `https://<owner>.github.io/<repository>/`, for this repository <https://marioandthezoo.github.io/temple-pinball/>.

Anyone with the link can play. On a phone or tablet, *Add to Home screen* installs it as an app that also works offline. High scores stay on each device.

`dist/` works the same on any other HTTPS host that serves it as its own page, such as Netlify.

### As an Android app

- Push this project to GitHub. The included workflow (`.github/workflows/android.yml`) builds a debug APK on every pull request and every push to `main`. Download it from the Actions run's *Artifacts*, then open it on the phone (allow "install unknown apps").
- Or build locally with Android Studio: `npm run android` (opens the project), or `npm run android:apk` (needs the Android SDK).

The app runs full-screen, portrait-locked, and keeps the screen awake.

## Development

```bash
npm test          # physics, rules, a bot that plays full games, and every shot on every layout
npm run typecheck
npm run build     # dist/ (web + Capacitor)
npm run icons     # repaint the app icons (first: npm i --no-save playwright && npx playwright install chromium)
```

| File | What it does |
|---|---|
| `src/physics.ts` | Ball vs capsule walls, circles, kinematic obstacles, tapered rotating flippers (surface-velocity impulses), ball-ball; adaptive sub-stepping so nothing tunnels |
| `src/table.ts` | The parts of the table that never move (600 × 1100 units ≈ mm), and building a layout into walls and targets |
| `src/layouts.ts` | The eight layouts. To add one, describe where its parts go; the tests then check that no ball gets stuck and every shot can be made |
| `src/game.ts` | Rules: modes, locks, multiball, jackpots, bonus, ball save, tilt |
| `src/audio.ts` | Synthesized sounds, cabinet reverb, rolling-ball noise, original march score, voice callouts |
| `src/render.ts`, `src/dmd.ts` | Canvas table art, lights, toys, ramp overlay, 128×32 dot-matrix display |
| `src/scenes.ts`, `src/paint.ts` | The six painted scenes, and the brushes they are built from |
| `src/input.ts` | Keyboard controls for play and for the menu |
| `src/touch.ts` | The on-screen flipper buttons |
| `src/settings.ts` | Reads saved settings, ignoring anything unexpected |
| `src/sw.js` | Offline support for the hosted version; the build adds the file list and version |

## Security notes

- The built page carries a Content-Security-Policy that only lets it run and load its own files. The game makes no network calls. It stores only settings and high scores, on the device; an Android phone's own backup may include them.
- The Android app refuses camera, microphone, location and file-picker requests.
- `npm run dev` listens on this computer only. Avoid `--host` on Wi-Fi you don't control: development servers are not built to face a network.
- The APK from the workflow is a **debug** build for trying the game out. To share it more widely, build a release version signed with your own key, and keep that key out of the repository.
