# PeakRead

Wave-reading and decision training for surfers without daily ocean access.

## Play

```bash
npm install
npm run dev
```

## Scenario schema

Scenarios live in `src/scenarios.ts`. Each one can later point at a real drone or shore clip without changing the player:

- `videoUrl` — optional clip URL
- `pauseAtSec` — freeze on the critical read frame
- `replayEndSec` — end of the coached replay
- `peakPoint` — normalized `{ x, y }` takeoff, 0–1 across the frame

Until a clip is attached, the HTML5 canvas simulator draws the same aerial read: swell, bathymetry, peel, and lineup.
