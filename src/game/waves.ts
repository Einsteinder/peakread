export type WaveKind = 'right' | 'left' | 'aframe' | 'closeout'

export type LiveWave = {
  kind: WaveKind
  peakX: number
  crestZ: number
  amp: number
  jack: number
  breakT: number
  peel: number
  active: boolean
  resolved: boolean
}

export const BREAK_Z = 12.6
export const LINEUP_Z = 21.4
export const SPAWN_Z = 56
export const KIND_INDEX: Record<WaveKind, number> = {
  right: 0,
  left: 1,
  aframe: 2,
  closeout: 3,
}

const GERSTNER = [
  { dx: 0.18, dz: 0.98, steep: 0.12, wavelength: 18, speed: 0.85 },
  { dx: -0.42, dz: 0.9, steep: 0.08, wavelength: 11, speed: 1.05 },
  { dx: 0.72, dz: 0.68, steep: 0.05, wavelength: 6.4, speed: 1.25 },
  { dx: -0.86, dz: 0.5, steep: 0.03, wavelength: 3.8, speed: 1.45 },
] as const

export function envelope(dx: number, kind: WaveKind): number {
  if (kind === 'closeout') {
    const a = Math.abs(dx)
    if (a < 22) return 1
    const edge = a - 22
    return Math.exp(-(edge * edge) / 18)
  }
  if (kind === 'aframe') return Math.exp(-(dx * dx) / 78)
  if (kind === 'right') {
    if (dx < 0) return Math.exp(-(dx * dx) / 11)
    return Math.exp(-(dx * dx) / 168)
  }
  if (dx > 0) return Math.exp(-(dx * dx) / 11)
  return Math.exp(-(dx * dx) / 168)
}

export function swellProfile(dz: number, jack: number, brk: number, closeout: boolean): number {
  const faceW = (closeout ? 5.8 : 4.6) - jack * (closeout ? 1.2 : 1.9)
  const backW = 9.2 - jack * 1.6
  let height = 0
  if (dz < 0) {
    const t = Math.min(1, -dz / Math.max(1.4, faceW))
    const power = closeout ? 0.88 - jack * 0.22 : 1.15 - jack * 0.72
    height = (1 - t) ** power
    const trough = -0.12 * jack * Math.exp(-((dz + faceW * 1.2) ** 2) / 8.5)
    height += trough
  } else {
    const t = Math.min(1, dz / backW)
    height = (1 - t) ** 1.48
  }
  const lip = Math.max(brk, Math.max(0, jack - 0.72) * 0.55)
  height += lip * Math.exp(-(dz * dz) / 0.55) * (closeout ? 0.22 : 0.46)
  return height
}

export function foamAmount(dx: number, dz: number, wave: LiveWave): number {
  const feather = Math.max(0, wave.jack - 0.7) * envelope(dx, wave.kind) * Math.exp(-(dz * dz) / 0.42) * 0.48
  if (wave.breakT <= 0.02) return feather
  const crest = Math.exp(-(dz * dz) / (wave.kind === 'closeout' ? 0.7 : 1.7)) * (wave.kind === 'closeout' ? 0.82 : 1)
  let along = 0
  if (wave.kind === 'closeout') {
    along = wave.breakT
  } else if (wave.kind === 'right') {
    const front = -1.4 + wave.peel * 24
    along = dx > -2.4 && dx < front ? wave.breakT : 0
  } else if (wave.kind === 'left') {
    const front = 1.4 - wave.peel * 24
    along = dx < 2.4 && dx > front ? wave.breakT : 0
  } else {
    along = Math.abs(dx) < wave.peel * 16 ? wave.breakT : 0
  }
  const trailSpan = wave.kind === 'closeout' ? -1.4 : -3.6
  const trail = along * Math.exp(-Math.max(0, -dz) * 0.34) * (dz < 0.35 && dz > trailSpan ? 0.7 : 0)
  return Math.min(1, Math.max(feather * (along > 0 || wave.kind === 'closeout' ? 1 : 0.35), along * crest + trail))
}

export function waveHeight(x: number, z: number, wave: LiveWave): number {
  const dz = z - wave.crestZ
  const dx = x - wave.peakX
  const env = envelope(dx, wave.kind)
  const profile = swellProfile(dz, wave.jack, wave.breakT, wave.kind === 'closeout')
  const shoulderDrop = wave.kind === 'closeout' ? 1 : 0.78 + 0.22 * env
  return wave.amp * env * profile * shoulderDrop
}

export function chopHeight(x: number, z: number, time: number): number {
  let height = 0
  for (const wave of GERSTNER) {
    const k = (Math.PI * 2) / wave.wavelength
    const amp = wave.steep / k
    const phase = k * (wave.dx * x + wave.dz * z - Math.sqrt(9.8 / k) * wave.speed * time)
    height += amp * Math.sin(phase)
  }
  return height
}

export function oceanHeight(x: number, z: number, time: number, waves: LiveWave[]): number {
  let height = chopHeight(x, z, time)
  for (const wave of waves) {
    if (!wave.active) continue
    height += waveHeight(x, z, wave)
  }
  return height
}

export function oceanFoam(x: number, z: number, waves: LiveWave[]): number {
  let foam = 0
  for (const wave of waves) {
    if (!wave.active) continue
    foam = Math.max(foam, foamAmount(x - wave.peakX, z - wave.crestZ, wave))
  }
  return foam
}

export function makeWave(kind: WaveKind, peakX: number): LiveWave {
  return {
    kind,
    peakX,
    crestZ: SPAWN_Z,
    amp: kind === 'closeout' ? 2.35 : 2.15,
    jack: 0,
    breakT: 0,
    peel: 0,
    active: true,
    resolved: false,
  }
}

export function dailyKinds(date = new Date()): WaveKind[] {
  const sets: WaveKind[][] = [
    ['right', 'left', 'aframe', 'closeout', 'right'],
    ['left', 'aframe', 'closeout', 'right', 'left'],
    ['aframe', 'closeout', 'left', 'right', 'aframe'],
    ['closeout', 'right', 'left', 'aframe', 'closeout'],
  ]
  const start = Date.UTC(date.getFullYear(), 0, 0)
  const now = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  const day = Math.floor((now - start) / 86_400_000)
  return sets[day % sets.length]
}

export function peakFor(kind: WaveKind, index: number): number {
  if (kind === 'right') return -7 + (index % 3)
  if (kind === 'left') return 7 - (index % 3)
  if (kind === 'aframe') return (index % 2 === 0 ? -1 : 1) * 1.2
  return (index % 2 === 0 ? 0 : 1.5) - 0.6
}

export function baseAmp(kind: WaveKind): number {
  return kind === 'closeout' ? 2.85 : 3.15
}
