# PeakRead

<p align="center">
  <img src="public/hero-ocean.jpg" alt="Aerial view of a peeling ocean wave, with a surfer on the face and a crowded lineup sitting outside" width="920" />
</p>

**Read the peak. Catch with purpose. Trim the open shoulder.**

**Live Demo:** [einsteinder.github.io/peakread](https://einsteinder.github.io/peakread/)

PeakRead is a real-time 3D wave-reading game for desktop and mobile. You sit in a living lineup, watch each set jack, then decide whether to paddle, pop up, or let a closeout pass. The interface ships in **English** and **中文**.

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173).

---

## Why PeakRead

Most surf practice happens in the water. PeakRead trains the read that happens before the drop: where the peak jacks, which way the shoulder opens, and when a wall is better left alone.

- **Daily Session** serves five incoming sets drawn from a date-based rotation of right-handers, left-handers, A-frame peaks, and closeouts. The HUD shows the set number and Flow score; the wave type is revealed on the debrief.
- **Free Surf** keeps the same four wave kinds coming until you end the session from the in-game menu.
- **Peaks, shoulders, and closeouts** are the core lesson. A peak that jacks to one side leaves an open shoulder the other way. An A-frame splits and opens both ways. A flat crest that walls up evenly is a closeout.
- **Smart Pass** rewards holding outside and letting a closeout go. A closeout has no shoulder to trim.
- **Live debriefs** follow every resolved set with the wave type, the outcome (ride, smart pass, wipeout, or miss), Flow gained, and a short takeaway. Space, K, or a tap continues.

Home also keeps a short “How to read the water” card, plus Best Flow and session counts in local storage.

## Features & Technical Highlights

- **Real-time Three.js / WebGL ocean.** Gameplay and the Home backdrop both render a live sea: Gerstner chop, jacking faces, a thrown lip, spray, coastline, and post-processing. If WebGL cannot start, the game shows a fallback message and a Back button.
- **Surf physics on the drawn face.** The ride surface follows the same heightfield the ocean draws. Swell surge moves the board in the lineup; slope, pocket hold, and rail input shape the ride.
- **Separated paddle, pop-up, duck dive, pump, and kick-out.** Hold Paddle to sprint. Pop up in the pocket. Duck dive under whitewater. While riding, Pump adds speed on the face and Kick out finishes the wave.
- **Camera-relative steering and pocket stall.** Left and right follow the camera, so A / Left always goes toward the left side of the screen. While riding, W trims ahead and S checks the board to stall high in the pocket.
- **Desktop and touch.** Keyboard on desktop; a left stick plus action buttons on narrow screens and coarse pointers.
- **English / 中文 localization.** Language follows the browser on first visit, can be toggled in the header or game menu, and is remembered locally.
- **Coach Sight or Pure Ocean.** Optional coach glow on the water, or a clean ocean with no hint overlay. Sound can be toggled independently.

After a session, the results card shows Flow, rides, smart passes, wipeouts, a rank title, and a wave-by-wave log. **Copy result** puts a short summary on the clipboard.

## Controls

Left and right are camera-relative on both desktop and mobile: the left control always moves toward the left side of the screen.

### Desktop

| Action | Keys |
| --- | --- |
| Move / carve | `W` `A` `S` `D` or arrow keys |
| Sprint paddle (lineup) | Hold `Shift` or `J` |
| Pop up | `Space` or `K` |
| Duck dive | `E` or `C` |
| Trim / stall (riding) | `W` trim ahead · `S` stall in the pocket |
| Pump (riding) | `Shift` or `J` |
| Kick out (riding) | `Q` or `X` |
| Continue debrief | `Space`, `K`, or click / tap the card |

### Mobile

Touch controls appear at viewport widths of 860px and below, and on coarse pointers.

| Action | Control |
| --- | --- |
| Steer / carve | Left stick |
| Sprint paddle (lineup) | Hold **Paddle** / **划水** |
| Pop up | Tap **Pop up** / **起乘** |
| Duck dive | Tap **Duck dive** / **潜越** |
| Pump (riding) | Tap **Pump** / **抽板** |
| Kick out (riding) | Tap **Kick out** / **收浪** |
| Continue debrief | Tap the debrief card |

On touch layouts the buttons show the localized action names. Keyboard labels on those buttons stay hidden.

## Getting Started

Requires Node.js and npm.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server at `127.0.0.1:5173` |
| `npm test` | Run the Vitest suite once (`vitest run`) |
| `npm run lint` | Lint with oxlint |
| `npm run build` | Typecheck with `tsc -b`, then create a production build |
| `npm run preview` | Preview the production build at `127.0.0.1:4173` |

`package.json` has no separate `typecheck` script. `npm run build` runs the TypeScript project build first.

## Project Structure

```text
public/
  hero-ocean.jpg      README / coastal still
  og.jpg              Open Graph preview
  favicon.svg
src/
  main.tsx            App bootstrap and fonts
  App.tsx             Home, language, session results
  i18n.ts             English / 中文 copy, ranks, debrief takeaways
  styles.css          Layout, HUD, desktop vs touch controls
  game/
    GameView.tsx      Canvas host, HUD, stick, action buttons
    HomeOcean.tsx     Live WebGL ocean on the Home screen
    SurferGame.ts     Session loop, input, camera, scoring, debriefs
    controls.ts       Camera-relative screen movement
    ride.ts           Carve, trim, and pocket stall
    waves.ts          Wave kinds, daily sets, jacking, peel
    swell.ts          Orbital paddle forces
    breaker.ts        Face sampling and lip loft
    closeout.ts       Hold-outside and smart-pass rules
    duck.ts           Duck-dive timing and whitewater clear
    bounds.ts         Playable lineup limits
    oceanMesh.ts      Ocean mesh density
    shaders.ts        Water, lip, and sky shaders
    spray.ts          Spray, mist, and lip curtain
    coast.ts          Coastline geometry and materials
    postfx.ts         Composer, bloom, SMAA, color grade
    surferRig.ts      Board and rider rig
    audio.ts          Surf and action audio
tests/
  gameplay.test.ts    Wave, closeout, ride, duck-dive, and bounds checks
```

Root config: `index.html`, `package.json`, `vite.config.ts`, `vitest.config.ts`, `tsconfig*.json`, `.oxlintrc.json`.

## Roadmap / Work in Progress

PeakRead is playable, and the ocean is still being polished. Ongoing work is focused on curling barrel geometry, lip and face continuity, and coastal realism. Ride physics, camera framing, and closeout judgment continue to move with that visual pass.
