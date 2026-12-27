import { GERSTNER, envelope, type LiveWave } from './waves'

export type SwellForce = { vx: number; vz: number }

/**
 * Horizontal orbital velocity under the board.
 * Background chop keeps the lineup moving; an incoming set adds draw, surge, and trough push.
 */
export function swellVelocity(x: number, z: number, time: number, waves: LiveWave[]): SwellForce {
  let vx = 0
  let vz = 0

  for (const wave of GERSTNER) {
    const len = Math.hypot(wave.dx, wave.dz) || 1
    const dirX = wave.dx / len
    const dirZ = wave.dz / len
    const k = (Math.PI * 2) / wave.wavelength
    const amp = wave.steep / k
    const omega = Math.sqrt(9.8 / k) * wave.speed
    const phase = k * (dirX * x + dirZ * z - omega * time)
    const orbital = amp * omega * 1.7
    vx += dirX * orbital * Math.sin(phase)
    vz += dirZ * orbital * Math.sin(phase)
  }

  for (const wave of waves) {
    if (!wave.active) continue
    const dz = z - wave.crestZ
    const env = envelope(x - wave.peakX, wave.kind)
    const reach = Math.exp(-(dz * dz) / 42)
    const amp = Math.max(0.35, wave.amp)
    // Crest travel is shoreward (-Z). Particles surge forward on the face and back in the trough.
    const phase = dz * 0.42
    // Orbital surge: shoreward on the face, seaward in the trough. No constant current.
    const surge = -Math.sin(phase) * amp * (0.38 + wave.jack * 0.48)
    vz += surge * env * reach
    vx += Math.cos(phase) * amp * 0.12 * env * reach
    vz += Math.sin(time * 1.55 + dz * 0.32) * 0.28 * env * reach
  }

  const speed = Math.hypot(vx, vz)
  if (speed > 1.7) {
    vx *= 1.7 / speed
    vz *= 1.7 / speed
  }
  return { vx, vz }
}

export function integrateSwell(
  body: { x: number; z: number; vx: number; vz: number },
  time: number,
  waves: LiveWave[],
  dt: number,
  scale = 1,
) {
  const force = swellVelocity(body.x, body.z, time, waves)
  body.vx += force.vx * dt * scale
  body.vz += force.vz * dt * scale
  return force
}
