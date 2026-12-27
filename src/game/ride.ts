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
 * Slope generates speed. S checks the board and holds the pocket on a moving wave.
 * Lateral slope is kept weaker than rail input so A and D carve with the same authority.
 */
export function stepRide(
  body: RideBody,
  input: RideInput,
  cameraForward: { x: number; z: number },
  slope: { x: number; z: number },
  crestZ: number,
  dt: number,
  waveVz = -6.35,
): RideBody {
  const move = screenMove(input.strafe, input.thrust, cameraForward.x, cameraForward.z)
  const steep = Math.hypot(slope.x, slope.z)
  let { x, z, vx, vz, heading } = body

  const stalling = input.thrust < -0.15
  const slopeScale = stalling ? 0.015 : 1
  // Fall-line speed comes mostly from the shoreward face. Cross-slope stays small so rails stay even.
  vx += -slope.x * (1.6 + steep * 2.4) * dt * slopeScale
  vz += -slope.z * (5.4 + steep * 10.2) * dt * slopeScale
  if (!stalling && input.thrust < 0.15) {
    // A free ride travels with the crest. W trims and S checks that carry.
    vz += (waveVz - vz) * Math.min(1, dt * 1.8)
  }

  const drive = Math.hypot(move.x, move.z)
  if (!stalling && drive > 0.12) {
    const target = Math.atan2(move.x, move.z)
    heading = lerpAngle(heading, target, 1 - Math.exp(-dt * (4.6 + drive * 3.6)))
  }

  if (input.thrust > 0.15) {
    const trim = 7.6 * input.thrust
    vx += Math.sin(heading) * trim * dt
    vz += Math.cos(heading) * trim * dt
  }

  if (stalling) {
    const stall = -input.thrust
    // Check speed and sit in the pocket. The pocket travels with the crest, so S matches wave speed
    // instead of freezing in world space or sliding down the face.
    const pocketZ = crestZ - 1.35
    vz += (waveVz - vz) * Math.min(1, dt * 16 * stall)
    vz += (pocketZ - z) * 18 * stall * dt
    if (z < pocketZ - 0.25) vz += 5.5 * stall * dt
    vx *= Math.max(0, 1 - dt * 4.6 * stall)
  }

  if (Math.abs(input.strafe) > 0.12) {
    // screenMove already carries the strafe sign. Multiplying by strafe again sends both rails the same way.
    vx += move.x * 11.4 * dt
    vz += move.z * 11.4 * dt
  }

  const drag = stalling ? 0.22 : 0.38 + (1 - Math.min(1, steep * 1.4)) * 0.32
  vx *= Math.max(0, 1 - dt * drag)
  vz *= Math.max(0, 1 - dt * drag)

  const speed = Math.hypot(vx, vz)
  if (!stalling && speed > 0.35) heading = lerpAngle(heading, Math.atan2(vx, vz), 1 - Math.exp(-dt * 3.2))

  x += vx * dt
  z += vz * dt
  return { x, z, vx, vz, heading }
}
