import type { Scenario } from '../types'

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function smoothstep(t: number): number {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

export function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export function crestY(nx: number, scenario: Scenario, progress: number): number {
  const approach = smoothstep(Math.min(progress, 1))
  const startY = 0.18
  const readY = scenario.peakPoint.y
  const replayPush = progress > 1 ? (progress - 1) * 0.05 : 0
  const base = lerp(startY, readY, approach) + replayPush
  const dx = nx - scenario.peakPoint.x
  const width = scenario.sim.peakWidth
  const peak = Math.exp(-(dx * dx) / (2 * width * width))
  const bulge = peak * (0.045 + scenario.sim.faceSteep * 0.04) * approach
  const leftShoulder = nx < scenario.peakPoint.x ? scenario.sim.shoulderLeft : scenario.sim.shoulderRight
  const shoulderHold = (1 - peak) * (1 - leftShoulder) * 0.035 * approach
  const lump =
    scenario.sim.closeout > 0.55
      ? Math.sin(nx * 38 + progress * 4) * 0.008 * approach * scenario.sim.closeout
      : Math.sin(nx * 22) * 0.004 * approach
  const angle = (nx - 0.5) * scenario.sim.swellAngle
  return base + bulge - shoulderHold + lump + angle
}

export function breakAmount(nx: number, scenario: Scenario, breakT: number): number {
  const dx = nx - scenario.peakPoint.x
  const t = clamp(breakT, 0, 1)
  if (scenario.peel === 'none' || scenario.sim.closeout > 0.8) {
    const span = 0.16 + t * 0.58
    const edge = Math.abs(dx) - span
    return clamp(1 - edge * 6, 0, 1) * (0.42 + t * 0.58)
  }

  const peakCore = Math.exp(-(dx * dx) / (2 * 0.045 * 0.045))
  let peel = 0
  if (scenario.peel === 'left' || scenario.peel === 'both') {
    const reach = 0.04 + t * (0.18 + scenario.sim.shoulderLeft * 0.55)
    if (dx <= 0.02 && dx >= -reach) peel = Math.max(peel, 1 - Math.max(0, -dx - reach + 0.04) * 8)
  }
  if (scenario.peel === 'right' || scenario.peel === 'both') {
    const reach = 0.04 + t * (0.18 + scenario.sim.shoulderRight * 0.55)
    if (dx >= -0.02 && dx <= reach) peel = Math.max(peel, 1 - Math.max(0, dx - reach + 0.04) * 8)
  }

  const closingSide =
    scenario.peel === 'left' ? dx > 0.04 && scenario.sim.shoulderRight < 0.4 : dx < -0.04 && scenario.sim.shoulderLeft < 0.4
  const sectionClose = closingSide ? clamp(0.22 + t * 1.1, 0, 1) * Math.max(scenario.sim.closeout, 0.45) : 0
  return clamp(Math.max(peakCore * (0.28 + t * 0.72), peel * t, sectionClose), 0, 1)
}

export function readBreakT(progress: number): number {
  if (progress < 0.72) return 0
  if (progress <= 1) return ((progress - 0.72) / 0.28) * 0.28
  return clamp(0.28 + (progress - 1) * 0.9, 0, 1)
}
