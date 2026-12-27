export const PLAY_X = 48
export const PLAY_Z_MIN = 4
export const PLAY_Z_MAX = 64
export const WAVE_LEAD = 32
export const SPAWN_Z_MAX = 96

export function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n))
}

export function guideBound(pos: number, vel: number, min: number, max: number, dt: number) {
  let next = pos + vel * dt
  let nextVel = vel
  const margin = 2.4
  if (next < min + margin) nextVel += (min + margin - next) * 3.2 * dt
  if (next > max - margin) nextVel -= (next - (max - margin)) * 3.2 * dt
  next = pos + nextVel * dt
  if (next < min) {
    next = min
    nextVel = Math.max(0, nextVel)
  } else if (next > max) {
    next = max
    nextVel = Math.min(0, nextVel)
  }
  return { pos: next, vel: nextVel }
}

/** Keep the next set inside the playable water, with enough lead to read the peak. */
export function spawnCrestZ(surferZ: number, spawnZ: number) {
  const lead = Math.max(spawnZ, surferZ + WAVE_LEAD)
  return clamp(lead, spawnZ, SPAWN_Z_MAX)
}

export function inPlayableZ(z: number) {
  return z >= PLAY_Z_MIN && z <= PLAY_Z_MAX
}
