import { screenMove } from './controls'

export type RideBody = {
  x: number
  z: number
  vx: number
  vz: number
  heading: number
}

export type RideInput = {
  strafe: number
  thrust: number
}

function lerpAngle(from: number, to: number, t: number) {
  let delta = to - from
  while (delta > Math.PI) delta -= Math.PI * 2
  while (delta < -Math.PI) delta += Math.PI * 2
  return from + delta * t
}

/**
 * Momentum rail carve. Camera-relative W/S trim or stall.
 * Slope generates speed; S checks speed and climbs back toward the pocket.
 */
export function stepRide(
  body: RideBody,
  input: RideInput,
  cameraForward: { x: number; z: number },
  slope: { x: number; z: number },
  crestZ: number,
  dt: number,
): RideBody {
  const move = screenMove(input.strafe, input.thrust, cameraForward.x, cameraForward.z)
  const steep = Math.hypot(slope.x, slope.z)
  let { x, z, vx, vz, heading } = body

  const stalling = input.thrust < -0.15
  const slopeScale = stalling ? 0.28 : 1
  vx += -slope.x * (5.2 + steep * 11) * dt * slopeScale
  vz += -slope.z * (4.6 + steep * 9.4) * dt * slopeScale

  const drive = Math.hypot(move.x, move.z)
  if (!stalling && drive > 0.12) {
    const target = Math.atan2(move.x, move.z)
    heading = lerpAngle(heading, target, 1 - Math.exp(-dt * (4.2 + drive * 3.4)))
  }

  if (input.thrust > 0.15) {
    const trim = 7.4 * input.thrust
    vx += Math.sin(heading) * trim * dt
    vz += Math.cos(heading) * trim * dt
  }

  if (stalling) {
    const stall = -input.thrust
    const damp = Math.max(0, 1 - dt * 7.4 * stall)
    vx *= damp
    vz *= damp
    const back = screenMove(0, -1, cameraForward.x, cameraForward.z)
    vx += back.x * 16 * stall * dt
    vz += back.z * 16 * stall * dt
    const pocketZ = crestZ - 1.15
    vz += (pocketZ - z) * stall * 8.4 * dt
  }

  if (Math.abs(input.strafe) > 0.12) {
    const carve = 9.2 * input.strafe
    vx += move.x * carve * dt
    vz += move.z * carve * dt
  }

  const drag = 0.42 + (1 - Math.min(1, steep * 1.4)) * 0.38
  vx *= Math.max(0, 1 - dt * drag)
  vz *= Math.max(0, 1 - dt * drag)

  const speed = Math.hypot(vx, vz)
  if (!stalling && speed > 0.35) heading = lerpAngle(heading, Math.atan2(vx, vz), 1 - Math.exp(-dt * 3.2))

  x += vx * dt
  z += vz * dt
  return { x, z, vx, vz, heading }
}
