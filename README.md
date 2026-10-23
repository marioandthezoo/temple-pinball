# Temple of the Golden Idol — Pinball

An adventure-archaeologist pinball table (whips, idols, snake pits, rolling boulders and mine carts) for **Android phones** and **laptops (MacBook)**. Real-time ball physics, a dot-matrix score display, and a fully synthesized cabinet soundscape. There are no audio files: every solenoid, rubber hit and rolling ball is generated live with Web Audio.

> The theme is inspired by classic adventure films. All artwork, music and names here are original.

## Controls

| | Phone | Laptop |
|---|---|---|
| Left flipper | Touch / hold the **left half** of the screen (◀ button) | **Left Shift** |
| Right flipper | Touch / hold the **right half** of the screen (▶ button) | **Right Shift** |
| Launch ball | **Hold ▶**, release to fire (longer hold = harder plunge) | **Hold Right Shift** (or Space), release |
| Nudge | Shake the phone | `Z` · `/` · `↑` |
| Pause / settings | ❚❚ button | `P` or `Esc` |
| Music on/off | Pause menu | `M` |

Too many nudges → **DANGER** warnings → **TILT** (you lose your flippers and bonus for that ball).

## The table

- **A-R-K top lanes**: light all three to raise the bonus multiplier (up to 6×). Flipper buttons rotate the lit lanes. A plunge into the blinking lane is a **Skill Shot**.
- **Idol pop bumpers**, **slingshots**, and a **spinner** in the left orbit.
- **Snake Pit drop targets**: clear the bank to light **Idol Lock** at the scoop.
- **H-A-T standups**: complete them to re-light the left-outlane **kickback**.
- **Mine Cart ramp**: needs a firm shot. Weak shots roll back down. The ball rides a cart over the track to the left inlane.
- **Left/right orbits** loop around the top of the table. Back-to-back major shots score **combos**.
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

Chrome or Safari both work. Click once (or press a key) to enable sound.

### On an Android phone

**Option A, installable app (APK):**

- Push this project to GitHub. The included workflow (`.github/workflows/android.yml`) builds a debug APK on every push to `main`. Download it from the Actions run's *Artifacts*, then open it on the phone (allow "install unknown apps").
- Or build locally with Android Studio: `npm run android` (opens the project), or `npm run android:apk` (needs the Android SDK).

The app runs full-screen, portrait-locked, and keeps the screen awake.

**Option B, from the browser:** host `dist/` on any HTTPS server (Netlify, Firebase Hosting, GitHub Pages), open it in Chrome on the phone, then use *Add to Home screen*. It installs as a full-screen app and works offline.

For quick testing on the same Wi-Fi, run `npm run dev` on the laptop and open `http://<laptop-ip>:5191` on the phone. Sound and touch work, but install/offline need HTTPS.

## Development

```bash
npm test          # physics + a bot that plays full games looking for stuck/escaped balls
npm run typecheck
npm run build     # dist/ (web + Capacitor)
npm run icons     # regenerate app icons (uses Playwright's Chromium)
```

| File | What it does |
|---|---|
| `src/physics.ts` | Ball vs capsule walls, circles, kinematic obstacles, tapered rotating flippers (surface-velocity impulses), ball-ball; adaptive sub-stepping so nothing tunnels |
| `src/table.ts` | Table geometry (600 × 1100 units ≈ mm) |
| `src/game.ts` | Rules: modes, locks, multiball, jackpots, bonus, ball save, tilt |
| `src/audio.ts` | Synthesized sounds, cabinet reverb, rolling-ball noise, original march score, voice callouts |
| `src/render.ts`, `src/dmd.ts` | Canvas playfield art, lights, toys, ramp overlay, 128×32 dot-matrix display |
| `src/input.ts` | Shift keys, touch halves, shake-to-nudge |
