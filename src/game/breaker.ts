import { envelope, type LiveWave } from './waves'

export type LoftPoint = { x: number; y: number; z: number; face: number; lip: number }

export function faceWidth(wave: LiveWave) {
  return Math.max(6.8, (wave.kind === 'closeout' ? 9.6 : 8.4) - wave.jack * 0.85)
}

export function backWidth(wave: LiveWave) {
  return 38 - wave.jack * 0.6
}

export function shoulder(wave: LiveWave, dx: number) {
  const env = envelope(dx, wave.kind)
  if (wave.kind === 'closeout') return env
  return env * (0.72 + 0.28 * env)
}

/** Wider than the ride envelope so the swell shoulder melts into the open ocean. */
export function visualShoulder(wave: LiveWave, dx: number) {
  if (wave.kind === 'closeout') {
    const a = Math.abs(dx)
    if (a < 46) return 1
    const edge = a - 46
    return Math.exp(-(edge * edge) / 110)
  }
  if (wave.kind === 'aframe') return Math.exp(-(dx * dx) / 320)
  if (wave.kind === 'right') {
    if (dx < 0) return Math.exp(-(dx * dx) / 90)
    return Math.exp(-(dx * dx) / 1600)
  }
  if (dx > 0) return Math.exp(-(dx * dx) / 90)
  return Math.exp(-(dx * dx) / 1600)
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)))
  return t * t * (3 - 2 * t)
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

/** Lip throw stays modest while the set is only jacking, then pitches into a barrel as it breaks. */
export function lipPitch(wave: LiveWave, dx: number) {
  const env = Math.max(0.22, visualShoulder(wave, dx))
  const brk = smoothstep(0.02, 0.3, wave.breakT)
  if (wave.breakT < 0.02) return 0
  if (wave.kind === 'closeout') return Math.min(1, brk * env)
  const front =
    wave.kind === 'right' ? -1.1 + wave.peel * 24 : wave.kind === 'left' ? 1.1 - wave.peel * 24 : wave.peel * 15
  const along = wave.kind === 'left' ? front - dx : wave.kind === 'aframe' ? Math.abs(dx) - front : dx - front
  // The barrel sits on the peel front. The open shoulder ahead only feathers, and the spent section behind drops.
  const barrel = Math.exp(-(along * along) / 9.5)
  const feather = along > 0 ? 0.28 * Math.exp(-(along * along) / 36) : 0
  const spent = along < -1.2 ? 0.06 : 0
  return Math.min(1, brk * env * Math.max(barrel, feather, spent))
}

export function lipRadius(amp: number, pitch: number) {
  return Math.max(1.7, amp * (0.5 + pitch * 0.3))
}

export function faceHeight(wave: LiveWave, dz: number, env: number) {
  const amp = wave.amp * env
  const faceW = faceWidth(wave)
  const backW = backWidth(wave)
  if (dz >= 0) {
    const t = Math.min(1, dz / backW)
    // Long rounded shoulder so the swell is a broad hill, not a vertical dam.
    const shoulder = Math.cos(t * Math.PI * 0.5)
    return amp * Math.pow(Math.max(0, shoulder), 1.12)
  }
  if (dz > -faceW) {
    const t = Math.min(1, -dz / faceW)
    // Hold a high pocket under the lip, then drop through a steep concave wall to the waterline.
    const pocket = smoothstep(0.05, 0.2, t)
    const wall = Math.pow(t, 0.5)
    const drop = pocket * (0.02 + 0.96 * wall)
    const concave = Math.sin(Math.min(1, t) * Math.PI) * (0.18 + wave.jack * 0.1) * pocket
    return Math.max(0.015 * amp, amp * (1 - drop) - amp * concave * 0.55)
  }
  const tail = Math.min(1, (-dz - faceW) / 8.4)
  const eased = tail * tail * (3 - 2 * tail)
  return amp * 0.04 * (1 - eased) * Math.max(0.3, wave.jack)
}

export function breakerHeight(x: number, z: number, wave: LiveWave): number {
  const dx = x - wave.peakX
  const env = shoulder(wave, dx)
  if (env < 0.01) return 0
  const face = faceSample(wave, x, z)
  if (face != null) return face
  return faceHeight(wave, z - wave.crestZ, env)
}

export function breakerCurl(wave: LiveWave, dx: number) {
  return lipPitch(wave, dx)
}

export function lipThrow(wave: LiveWave, amp: number, pitch: number) {
  return pitch * Math.min(faceWidth(wave) * 0.7, 2.8 + amp * 0.58)
}

function lipThickness(amp: number, pitch: number) {
  return Math.max(0.55, amp * (0.14 + pitch * 0.08))
}

function bodyPoint(wave: LiveWave, x: number, t: number, slice: number): LoftPoint {
  const faceW = faceWidth(wave)
  const back = 32
  const front = -faceW - 8.2
  // Spend most rows on the crest and the steep rideable wall so the face does not facet.
  let zLocal = back
  if (t < 0.36) zLocal = lerp(back, 1.4, t / 0.36)
  else if (t < 0.5) zLocal = lerp(1.4, -0.45, (t - 0.36) / 0.14)
  else if (t < 0.88) zLocal = lerp(-0.45, -faceW, (t - 0.5) / 0.38)
  else zLocal = lerp(-faceW, front, (t - 0.88) / 0.12)
  const y = faceHeight(wave, zLocal, slice)
  const face = zLocal < 0.4 ? smoothstep(0.4, -faceW * 0.55, zLocal) : 0.04
  return { x, y: Math.max(-0.28, y), z: wave.crestZ + zLocal, face: Math.min(1, face), lip: t < 0.22 ? t * 0.1 : 0.02 }
}

function lipPoint(wave: LiveWave, x: number, t: number, amp: number, pitch: number, inset: number): LoftPoint {
  const throwZ = Math.max(0.55, lipThrow(wave, amp, pitch))
  const radius = lipRadius(amp, pitch)
  const thick = lipThickness(amp, pitch)
  let zLocal = 0
  let y = amp
  let lip = 0.4
  if (pitch < 0.08 || throwZ < 0.35) {
    zLocal = lerp(0.02, -1.05, t)
    y = amp * (0.995 - t * 0.05)
    lip = 0.28 + t * 0.22
  } else {
    // Throw shoreward and down far enough to read as a hollow curl with an underside.
    // Stop short of a full hook so the tip lands in the trough instead of folding back through the face.
    const angMax = Math.PI * (0.7 + pitch * 0.2)
    const ang = t * angMax
    zLocal = -Math.sin(ang) * throwZ * (0.86 + pitch * 0.12)
    const drop = (1 - Math.cos(ang)) * radius * 0.9
    y = amp * 1.04 - drop
    y += Math.sin(Math.min(1, t / 0.18) * Math.PI) * amp * 0.08 * pitch
    y = Math.max(y, 0.72 + (1 - t) * 0.55)
    lip = 0.48 + Math.sin(Math.min(1, t / 0.72) * Math.PI) * 0.5
  }
  if (inset > 0) {
    const ang = pitch < 0.08 ? 0.4 : t * Math.PI * (0.7 + pitch * 0.2)
    y -= thick * (0.86 + Math.max(0, Math.cos(ang)) * 0.22)
    zLocal += thick * (0.28 + Math.max(0, Math.sin(ang)) * 0.55)
  }
  return { x, y: Math.max(0.08, y), z: wave.crestZ + zLocal, face: 0.06, lip }
}

/** Rideable face height under a world xz, ignoring the overhanging lip. */
export function faceSample(wave: LiveWave, x: number, z: number): number | null {
  const dx = x - wave.peakX
  const env = visualShoulder(wave, dx)
  if (env < 0.04) return null
  const dz = z - wave.crestZ
  if (dz > 10.2 || dz < -(faceWidth(wave) + 5.6)) return null
  return faceHeight(wave, dz, env)
}

/** Loft sample. s=0..0.56 is the rideable body, s=0.56..1 is the thrown lip and underside. */
export function loftPoint(wave: LiveWave, x: number, s: number, inset = 0): LoftPoint {
  const dx = x - wave.peakX
  const env = Math.max(0, visualShoulder(wave, dx))
  const slice = Math.max(0.02, env)
  const amp = wave.amp * slice
  const pitch = lipPitch(wave, dx)
  const clamped = Math.max(0, Math.min(1, s))
  if (clamped < 0.56) return bodyPoint(wave, x, clamped / 0.56, slice)
  return lipPoint(wave, x, (clamped - 0.56) / 0.44, amp, pitch, inset)
}

export function breakerSpan(wave: LiveWave) {
  if (wave.kind === 'closeout') return 104
  if (wave.kind === 'aframe') return 78
  return 120
}

export function breakerOrigin(wave: LiveWave) {
  const span = breakerSpan(wave)
  if (wave.kind === 'right') return wave.peakX - 32
  if (wave.kind === 'left') return wave.peakX + 32 - span
  return wave.peakX - span * 0.5
}

/** 1 where the lofted breaker replaces the heightfield face, 0 on the open shoulder. */
export function loftCover(x: number, z: number, wave: LiveWave) {
  if (!wave.active || wave.jack < 0.12) return 0
  const origin = breakerOrigin(wave)
  const span = breakerSpan(wave)
  const u = (x - origin) / span
  const along = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.86, u)
  const back = 30
  const front = faceWidth(wave) + 8.6
  const dz = z - wave.crestZ
  const across = smoothstep(-front - 2.2, -front + 2.2, dz) * smoothstep(back + 3.2, back - 2.4, dz)
  const env = visualShoulder(wave, x - wave.peakX)
  return along * across * Math.min(1, (wave.jack - 0.12) / 0.22) * smoothstep(0.02, 0.16, env)
}
