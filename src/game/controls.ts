export type Vec2 = { x: number; z: number }

/** Screen-right and screen-forward on the water, from a camera look direction. */
export function screenMove(strafe: number, thrust: number, forwardX: number, forwardZ: number): Vec2 {
  let fx = forwardX
  let fz = forwardZ
  const len = Math.hypot(fx, fz)
  if (len < 1e-5) {
    fx = 0
    fz = 1
  } else {
    fx /= len
    fz /= len
  }
  const rightX = -fz
  const rightZ = fx
  return {
    x: rightX * strafe + fx * thrust,
    z: rightZ * strafe + fz * thrust,
  }
}

export function lineupForward() {
  return { x: 0, z: 1 }
}
