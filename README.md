# PeakRead

Real-footage wave-reading practice. Bundled coastal clips play full-bleed while you paddle, pop up, and carve.

```bash
npm install
npm run dev
```

Desktop: move or drag to paddle, hold Space to sprint, release in the takeoff window to pop up, then steer the open shoulder.
Mobile: drag to steer, hold the paddle button, release to pop up.

## Add a clip

1. Put an H.264 MP4 in `public/videos/`.
2. Add a scenario in `src/game/scenarios.ts` with `peakPoint`, `peelPath`, `takeoffWindowSec`, and `waveType` measured on that file. Coordinates are normalized 0–1 from the top-left of the video frame.

Footage: Pexels clips 40427791, 4328579, 8438428, 29968789, and 10540776, used under the Pexels license.
