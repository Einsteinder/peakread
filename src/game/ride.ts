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

export function lerpAngle(from: number, to: number, t: number) {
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
  pocketX = body.x,
  trimDir = 0,
): RideBody {
  // W trims down the line, never along the camera: the camera looks out to sea.
  const move = screenMove(input.strafe, Math.min(0, input.thrust), cameraForward.x, cameraForward.z)
  const steep = Math.hypot(slope.x, slope.z)
  let { x, z, vx, vz, heading } = body

  const stalling = input.thrust < -0.15
  const carving = Math.abs(input.strafe) > 0.12
  const slopeScale = stalling ? 0.015 : 1
  // Fall-line speed comes mostly from the shoreward face. Cross-slope stays small so rails stay even.
  // A held rail cancels most of the cross-slope so A and D travel a similar distance.
  vx += -slope.x * (0.55 + steep * 0.7) * dt * slopeScale * (carving ? 0.22 : 1)
  vz += -slope.z * (5.4 + steep * 10.2) * dt * slopeScale
  if (!stalling) {
    // A free ride stays with the crest and the pocket. W trims ahead, S checks back.
    const pocketZ = crestZ - 1.05
    const targetVz = waveVz + Math.max(-1.1, Math.min(1.1, pocketZ - z)) * 2.6
    vz += (targetVz - vz) * Math.min(1, dt * 6.4)
    if (z > crestZ - 0.42) vz -= 4.8 * dt
  }

  const drive = Math.hypot(move.x, move.z)
  if (!stalling && drive > 0.12) {
    const target = Math.atan2(move.x, move.z)
    heading = lerpAngle(heading, target, 1 - Math.exp(-dt * (4.6 + drive * 3.6)))
  }

  const trimming = input.thrust > 0.15
  if (trimming) {
    const dir = trimDir || Math.sign(vx) || 1
    vx += (dir * 8.4 * input.thrust - vx) * Math.min(1, dt * 3.2)
  }

  if (stalling) {
    const stall = -input.thrust
    // Hold the pocket on the moving crest. A takeoff starts just behind the peak, so S
    // has to pull the board onto the face and then match wave speed instead of sliding off.
    // Stall high on the steep face, just under the lip, instead of the lower shoulder.
    const pocketZ = crestZ - 0.62
    const err = Math.max(-1.6, Math.min(1.6, pocketZ - z))
    const targetVz = waveVz + err * 4.2
    vz += (targetVz - vz) * Math.min(1, dt * 18 * stall)
    if (z > crestZ - 0.18) vz -= 7.2 * stall * dt
    if (z < crestZ - 1.02) vz += 6.4 * stall * dt
    vz = Math.max(waveVz - 2.4, Math.min(waveVz + 2.8, vz))
    vx += (pocketX - x) * Math.min(1, dt * 3.4) * stall
    vx *= Math.max(0, 1 - dt * 3.2 * stall)
  }

  if (Math.abs(input.strafe) > 0.12) {
    // screenMove already carries the strafe sign. Multiplying by strafe again sends both rails the same way.
    // Pull lateral speed onto the rail so the takeoff drift does not make one side stall.
    const railX = move.x * 5.8
    vx += (railX - vx) * Math.min(1, dt * 8.4)
    vz += move.z * 6.4 * dt
  }

  const drag = stalling ? 0.22 : 0.38 + (1 - Math.min(1, steep * 1.4)) * 0.32
  vx *= Math.max(0, 1 - dt * drag)
  vz *= Math.max(0, 1 - dt * drag)

  const speed = Math.hypot(vx, vz)
  if (!stalling && speed > 0.35) heading = lerpAngle(heading, Math.atan2(vx, vz), 1 - Math.exp(-dt * 3.2))

  x += vx * dt
  z += vz * dt
  // The rider stays on the face. Nothing on the controls climbs out over the back of the wave.
  if (!stalling && z > crestZ - 0.2) {
    z = crestZ - 0.2
    vz = Math.min(vz, waveVz)
  }
  return { x, z, vx, vz, heading }
}
