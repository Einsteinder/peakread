import { faceHeight, visualShoulder } from './breaker'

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
  /** Set while the player is on it, so the line lasts long enough to surf. */
  ridden?: boolean
}

export const LINEUP_Z = 24.8
export const SPAWN_Z = 68
export const BREAK_Z = 18.4
export const SHORE_Z = -8
export const WAVE_SPEED = 6.35
export const RIDDEN_PACE = 0.55
/** Jacking begins while a set is still outside the outer lineup, so z=64 can read the peak. */
export const JACK_START = 88
export const JACK_SPAN = 52

export const KIND_INDEX: Record<WaveKind, number> = {
  right: 0,
  left: 1,
  aframe: 2,
  closeout: 3,
}

export const GERSTNER = [
  { dx: 0.18, dz: 0.98, steep: 0.11, wavelength: 28, speed: 0.72 },
  { dx: -0.42, dz: 0.91, steep: 0.07, wavelength: 16.4, speed: 0.92 },
  { dx: 0.68, dz: 0.73, steep: 0.042, wavelength: 9.2, speed: 1.12 },
  { dx: -0.78, dz: 0.62, steep: 0.024, wavelength: 5.4, speed: 1.32 },
  { dx: 0.34, dz: -0.22, steep: 0.012, wavelength: 3.2, speed: 1.52 },
  { dx: -0.55, dz: 0.83, steep: 0.016, wavelength: 4.1, speed: 1.4 },
  { dx: 0.81, dz: 0.58, steep: 0.009, wavelength: 2.4, speed: 1.7 },
] as const

export function envelope(dx: number, kind: WaveKind): number {
  if (kind === 'closeout') {
    const a = Math.abs(dx)
    if (a < 28) return 1
    const edge = a - 28
    return Math.exp(-(edge * edge) / 18)
  }
  if (kind === 'aframe') return Math.exp(-(dx * dx) / 78)
  if (kind === 'right') {
    if (dx < 0) return Math.exp(-(dx * dx) / 7.2)
    return Math.exp(-(dx * dx) / 240)
  }
  if (dx > 0) return Math.exp(-(dx * dx) / 7.2)
  return Math.exp(-(dx * dx) / 240)
}

/** Asymmetric shoaling profile. dz > 0 is the seaward back; dz < 0 is the shoreward face. */
export function swellProfile(dz: number, jack: number, brk: number, closeout: boolean): number {
  const faceW = (closeout ? 8.2 : 7.1) - jack * (closeout ? 2.4 : 2.15)
  const backW = 15.2 - jack * 2.2
  let height = 0
  if (dz < 0) {
    const t = Math.min(1, -dz / Math.max(1.6, faceW))
    // Jacking steepens the upper face. Power stays above 1 so the wall stays concave, not a plastic mound.
    const power = closeout ? 1.22 + jack * 0.34 : 1.48 + jack * 0.7
    height = (1 - t) ** power
    const trough = -0.28 * jack * Math.exp(-((dz + faceW * 1.12) ** 2) / 8.2)
    height += trough
  } else {
    const t = Math.min(1, dz / backW)
    height = (1 - t) ** 1.22
  }
  const lip = Math.max(brk * 0.22, Math.max(0, jack - 0.58) * 0.48)
  height += lip * Math.exp(-(dz * dz) / 0.62) * (closeout ? 0.16 : 0.34)
  height *= 1 - brk * 0.06
  return height
}

export function peelFront(wave: LiveWave): number {
  if (wave.kind === 'right') return wave.peakX - 0.8 + wave.peel * 24
  if (wave.kind === 'left') return wave.peakX + 0.8 - wave.peel * 24
  if (wave.kind === 'aframe') return wave.peel * 15
  return 42
}

export function brokenAlong(dx: number, wave: LiveWave): number {
  if (wave.breakT <= 0.03) return 0
  if (wave.kind === 'closeout') return wave.breakT
  if (wave.kind === 'right') {
    const front = -1.1 + wave.peel * 24
    return dx > -2.4 && dx < front ? wave.breakT : 0
  }
  if (wave.kind === 'left') {
    const front = 1.1 - wave.peel * 24
    return dx < 2.4 && dx > front ? wave.breakT : 0
  }
  return Math.abs(dx) < wave.peel * 15 ? wave.breakT : 0
}

export function foamAmount(dx: number, dz: number, wave: LiveWave): number {
  const feather =
    Math.max(0, wave.jack - 0.62) * envelope(dx, wave.kind) * Math.exp(-(dz * dz) / 0.22) * 0.28
  const along = brokenAlong(dx, wave)
  if (along <= 0.02) return feather
  const crest = Math.exp(-(dz * dz) / (wave.kind === 'closeout' ? 1.15 : 0.95))
  const bore =
    dz < 0.35 && dz > (wave.kind === 'closeout' ? -3.6 : -2.5)
      ? Math.exp(-Math.max(0, -dz) * (wave.kind === 'closeout' ? 0.42 : 0.62)) * (wave.kind === 'closeout' ? 1 : 0.92)
      : 0
  const lace = dz < -2.2 && dz > -4.4 ? Math.exp(-Math.max(0, -dz - 2.2) * 0.7) * 0.28 : 0
  return Math.min(1, Math.max(feather * 0.55, along * Math.max(crest, bore) + along * lace))
}

export function waveHeight(x: number, z: number, wave: LiveWave): number {
  const dz = z - wave.crestZ
  const dx = x - wave.peakX
  const env = envelope(dx, wave.kind)
  const profile = swellProfile(dz, wave.jack, wave.breakT, wave.kind === 'closeout')
  const shoulderDrop = wave.kind === 'closeout' ? 1 : 0.62 + 0.38 * env
  const broken = brokenAlong(dx, wave)
  const collapse = 1 - broken * (dz < 0.4 && dz > -2.2 ? 0.18 : 0.04)
  return wave.amp * env * profile * shoulderDrop * collapse
}

export function chopHeight(x: number, z: number, time: number): number {
  return chopDisp(x, z, time).y
}

/** Gerstner chop, including the same XZ shift the water shader applies. */
export function chopDisp(x: number, z: number, time: number): { x: number; y: number; z: number } {
  let dx = 0
  let dy = 0
  let dz = 0
  for (const wave of GERSTNER) {
    const len = Math.hypot(wave.dx, wave.dz) || 1
    const dirX = wave.dx / len
    const dirZ = wave.dz / len
    const k = (Math.PI * 2) / wave.wavelength
    const amp = wave.steep / k
    const phase = k * (dirX * x + dirZ * z - Math.sqrt(9.8 / k) * wave.speed * time)
    const c = Math.cos(phase)
    dx += dirX * amp * c * 0.55
    dz += dirZ * amp * c * 0.55
    dy += amp * Math.sin(phase)
  }
  return { x: dx, y: dy, z: dz }
}

/** Face push and pitching-lip shift. Must stay in lockstep with waterVertex. */
export function waveSurfaceShift(x: number, z: number, wave: LiveWave): { y: number; z: number } {
  const dz = z - wave.crestZ
  const dx = x - wave.peakX
  const env = envelope(dx, wave.kind)
  const closeout = wave.kind === 'closeout'
  const faceMask = dz < 0 ? Math.exp(-(dz * dz) / 14) : 0
  const zPush = wave.jack * env * faceMask * (closeout ? 0.16 : 0.32)
  const lip = Math.max(wave.breakT * 0.28, Math.max(0, wave.jack - 0.62) * 0.42) * env * Math.exp(-(dz * dz) / 0.7)
  const zLip = lip * (closeout ? 0.22 : 0.34)
  return { y: lip * 0.1, z: zPush - zLip }
}

export function oceanHeight(x: number, z: number, time: number, waves: LiveWave[]): number {
  return oceanSurface(x, z, time, waves).y
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)))
  return t * t * (3 - 2 * t)
}

/** Same jacked face the water shader draws. The loft is only the thrown lip. */
export function jackedFaceHeight(x: number, z: number, wave: LiveWave) {
  const swell = waveHeight(x, z, wave)
  const face = faceHeight(wave, z - wave.crestZ, visualShoulder(wave, x - wave.peakX))
  const jackBlend = smoothstep(0.12, 0.55, wave.jack)
  return swell + (face - swell) * jackBlend
}

/** Visible water point for a rest xz, matching the shader displacement. */
export function oceanSurface(
  x: number,
  z: number,
  time: number,
  waves: LiveWave[],
): { x: number; y: number; z: number } {
  const chop = chopDisp(x, z, time)
  let coverMax = 0
  for (const wave of waves) {
    if (!wave.active || wave.jack < 0.12) continue
    const dz = z - wave.crestZ
    if (dz < 12 && dz > -16) coverMax = Math.max(coverMax, Math.min(1, (wave.jack - 0.12) / 0.22))
  }
  // Heavy chop would lift the board off the steep face.
  const chopScale = 1 - coverMax * 0.74
  let px = x + chop.x * chopScale
  let pz = z + chop.z * chopScale
  let y = chop.y * chopScale
  for (const wave of waves) {
    if (!wave.active) continue
    y += jackedFaceHeight(px, pz, wave)
  }
  return { x: px, y, z: pz }
}

export function oceanNormal(x: number, z: number, time: number, waves: LiveWave[]): { x: number; y: number; z: number } {
  const e = 0.32
  const left = oceanSurface(x - e, z, time, waves)
  const right = oceanSurface(x + e, z, time, waves)
  const down = oceanSurface(x, z - e, time, waves)
  const up = oceanSurface(x, z + e, time, waves)
  const tx = right.x - left.x
  const ty = right.y - left.y
  const tz = right.z - left.z
  const bx = up.x - down.x
  const by = up.y - down.y
  const bz = up.z - down.z
  const nx = ty * bz - tz * by
  const ny = tz * bx - tx * bz
  const nz = tx * by - ty * bx
  const len = Math.hypot(nx, ny, nz) || 1
  const sign = ny < 0 ? -1 : 1
  return { x: (nx / len) * sign, y: (ny / len) * sign, z: (nz / len) * sign }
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
    amp: kind === 'closeout' ? 3.15 : 3.05,
    jack: 0,
    breakT: 0,
    peel: 0,
    active: true,
    resolved: false,
  }
}

export function waveTravelSpeed(wave: LiveWave) {
  return (WAVE_SPEED + wave.jack * 1.05 + wave.breakT * 0.7) * (wave.ridden ? RIDDEN_PACE : 1)
}

export function jackAtCrest(crestZ: number) {
  return clamp((JACK_START - crestZ) / JACK_SPAN, 0, 1)
}

export function stepWave(wave: LiveWave, dt: number) {
  if (!wave.active) return
  const speed = waveTravelSpeed(wave)
  wave.crestZ -= speed * dt
  wave.jack = jackAtCrest(wave.crestZ)
  // Breaking stays tied to the inner bar. Outer jacking is readable without closing out early.
  if (wave.crestZ < BREAK_Z + 10.2) {
    wave.breakT = clamp(wave.breakT + dt * (wave.kind === 'closeout' ? 1.28 : 0.72), 0, 1)
  }
  if (wave.breakT > 0.05) {
    const peelRate = wave.kind === 'closeout' ? 1.7 : wave.kind === 'aframe' ? 0.36 : 0.28
    wave.peel = clamp(wave.peel + dt * peelRate * (wave.ridden ? RIDDEN_PACE : 1), 0, 1)
  }
  if (wave.amp < baseAmp(wave.kind)) {
    wave.amp = Math.min(baseAmp(wave.kind), wave.amp + dt * 0.62)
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
  if (kind === 'right') return -6.8 + (index % 3) * 0.7
  if (kind === 'left') return 6.8 - (index % 3) * 0.7
  if (kind === 'aframe') return (index % 2 === 0 ? -1 : 1) * 0.8
  return (index % 2 === 0 ? 0 : 1.2) - 0.4
}

export function baseAmp(kind: WaveKind): number {
  return kind === 'closeout' ? 4.15 : 4.55
}

export function pocketPoint(wave: LiveWave, rideDir: number): { x: number; z: number } {
  const front = peelFront(wave)
  let x = wave.peakX
  if (wave.kind === 'right') x = Math.min(front + 2.1, wave.peakX + 17)
  else if (wave.kind === 'left') x = Math.max(front - 2.1, wave.peakX - 17)
  else if (wave.kind === 'aframe') x = wave.peakX + rideDir * (1.8 + wave.peel * 12)
  return { x, z: wave.crestZ - 1.55 }
}

export function isOpenShoulder(wave: LiveWave, x: number, rideDir: number): boolean {
  if (wave.kind === 'closeout') return false
  if (wave.kind === 'right') return x >= wave.peakX - 2.2 && x <= peelFront(wave) + 4.4
  if (wave.kind === 'left') return x <= wave.peakX + 2.2 && x >= peelFront(wave) - 4.4
  return rideDir >= 0 ? x >= wave.peakX - 1.3 : x <= wave.peakX + 1.3
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n))
}
