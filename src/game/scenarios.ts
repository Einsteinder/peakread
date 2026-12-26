export type WaveType = 'right' | 'left' | 'a-frame' | 'closeout'

export type Point = { x: number; y: number }

export type PeelKey = Point & { t: number }

export type Scenario = {
  id: string
  video: string
  source: string
  title: { en: string; zh: string }
  waveType: WaveType
  /** Normalized video coordinates, 0–1, origin top-left. */
  peakPoint: Point
  peelPath: PeelKey[]
  /** Seconds into the bundled clip. */
  takeoffWindowSec: [number, number]
  /** Where the rider starts, seaward of the peak. */
  lineup: Point
  /** Closeout only: seconds when the wall breaks across the lineup. */
  breakSec?: number
  /** Closeout only: stay at or above this y (smaller y is seaward) to pass. */
  holdLineY?: number
}

/**
 * Bundled Pexels clips in public/videos/. Add a clip by dropping an MP4 there
 * and appending a scenario with peak / peel coordinates measured on that file.
 *
 * Coordinates below are approximate, taken from frames already reviewed on
 * these same source clips before the gameplay trims were encoded.
 */
export const SCENARIOS: Scenario[] = [
  {
    id: 'left-emerald',
    video: '/videos/left-emerald.mp4',
    source: 'Pexels 40427791',
    title: { en: 'Emerald left', zh: '翡翠左跑' },
    waveType: 'left',
    peakPoint: { x: 0.46, y: 0.46 },
    peelPath: [
      { t: 1.6, x: 0.48, y: 0.48 },
      { t: 3.2, x: 0.42, y: 0.5 },
      { t: 4.6, x: 0.34, y: 0.53 },
      { t: 6.0, x: 0.26, y: 0.56 },
      { t: 7.6, x: 0.2, y: 0.58 },
    ],
    takeoffWindowSec: [1.5, 3.6],
    lineup: { x: 0.5, y: 0.58 },
  },
  {
    id: 'right-turquoise',
    video: '/videos/right-turquoise.mp4',
    source: 'Pexels 4328579',
    title: { en: 'Turquoise right', zh: '碧蓝右跑' },
    waveType: 'right',
    peakPoint: { x: 0.4, y: 0.62 },
    peelPath: [
      { t: 0.7, x: 0.42, y: 0.64 },
      { t: 2.2, x: 0.5, y: 0.68 },
      { t: 3.6, x: 0.58, y: 0.72 },
      { t: 5.0, x: 0.66, y: 0.76 },
      { t: 6.6, x: 0.72, y: 0.78 },
    ],
    takeoffWindowSec: [0.6, 2.6],
    lineup: { x: 0.42, y: 0.52 },
  },
  {
    id: 'right-aerial',
    video: '/videos/right-aerial.mp4',
    source: 'Pexels 8438428',
    title: { en: 'Aerial right', zh: '航拍右跑' },
    waveType: 'right',
    peakPoint: { x: 0.4, y: 0.78 },
    peelPath: [
      { t: 0.4, x: 0.38, y: 0.8 },
      { t: 1.8, x: 0.5, y: 0.78 },
      { t: 3.4, x: 0.62, y: 0.76 },
      { t: 5.4, x: 0.74, y: 0.74 },
    ],
    takeoffWindowSec: [0.4, 2.3],
    lineup: { x: 0.46, y: 0.64 },
  },
  {
    id: 'left-aerial',
    video: '/videos/left-aerial.mp4',
    source: 'Pexels 29968789',
    title: { en: 'Aerial left', zh: '航拍左跑' },
    waveType: 'left',
    peakPoint: { x: 0.76, y: 0.28 },
    peelPath: [
      { t: 0.5, x: 0.74, y: 0.3 },
      { t: 2.2, x: 0.64, y: 0.32 },
      { t: 4.0, x: 0.52, y: 0.34 },
      { t: 6.0, x: 0.4, y: 0.36 },
      { t: 7.4, x: 0.3, y: 0.38 },
    ],
    takeoffWindowSec: [0.5, 2.5],
    lineup: { x: 0.7, y: 0.4 },
  },
  {
    id: 'closeout-shore',
    video: '/videos/closeout-shore.mp4',
    source: 'Pexels 10540776',
    title: { en: 'Shore closeout', zh: '岸边封口' },
    waveType: 'closeout',
    peakPoint: { x: 0.5, y: 0.42 },
    peelPath: [
      { t: 1.2, x: 0.5, y: 0.42 },
      { t: 2.4, x: 0.5, y: 0.48 },
      { t: 4.0, x: 0.5, y: 0.56 },
    ],
    takeoffWindowSec: [1.4, 3.2],
    lineup: { x: 0.5, y: 0.22 },
    breakSec: 2.3,
    holdLineY: 0.3,
  },
]

export function sessionScenarios(mode: 'daily' | 'free', waveIndex: number): Scenario {
  if (mode === 'daily') return SCENARIOS[Math.min(waveIndex, SCENARIOS.length - 1)]
  return SCENARIOS[waveIndex % SCENARIOS.length]
}
