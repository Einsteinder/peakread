import { describe, expect, it } from 'vitest'
import { PLAY_Z_MAX, PLAY_Z_MIN, SPAWN_Z_MAX, inPlayableZ, spawnCrestZ } from '../src/game/bounds'
import { closeoutSmartPass, closeoutWipes, holdingOutside } from '../src/game/closeout'
import { lineupForward, screenMove } from '../src/game/controls'
import { stepRide } from '../src/game/ride'
import { SPAWN_Z, makeWave, oceanSurface, waveSurfaceShift } from '../src/game/waves'

describe('wave physics XZ sync', () => {
  it('moves the visible surface with chop and lip shift', () => {
    const wave = makeWave('right', -6.8)
    wave.jack = 0.86
    wave.breakT = 0.2
    wave.crestZ = 26
    const restX = -6.4
    const restZ = 25.2
    const surface = oceanSurface(restX, restZ, 1.4, [wave])
    const shift = waveSurfaceShift(surface.x, restZ, wave)
    expect(Math.abs(surface.x - restX)).toBeGreaterThan(0.001)
    expect(surface.z).not.toBe(restZ)
    expect(Number.isFinite(surface.y)).toBe(true)
    expect(Number.isFinite(shift.z)).toBe(true)
  })

  it('keeps a flat ocean near the rest sample when no set is active', () => {
    const surface = oceanSurface(0, 24.8, 0, [])
    expect(Math.abs(surface.x)).toBeLessThan(0.8)
    expect(Math.abs(surface.z - 24.8)).toBeLessThan(0.8)
  })
})

describe('closeout hold-outside', () => {
  it('does not wipe a surfer holding outside at z=32.3', () => {
    expect(holdingOutside(32.3, 32.3)).toBe(true)
    expect(
      closeoutWipes({
        surferZ: 32.3,
        crestZ: 32.1,
        jack: 0.94,
        breakT: 0.46,
        diving: false,
      }),
    ).toBe(false)
    expect(closeoutSmartPass({ surferZ: 32.3, crestZ: 30.4, diving: false })).toBe(true)
  })

  it('still wipes a surfer caught inside the pitching wall', () => {
    expect(
      closeoutWipes({
        surferZ: 24.8,
        crestZ: 26.2,
        jack: 0.9,
        breakT: 0.4,
        diving: false,
      }),
    ).toBe(true)
  })

  it('lets a duck dive clear whitewater inside', () => {
    expect(
      closeoutWipes({
        surferZ: 24.8,
        crestZ: 26.2,
        jack: 0.9,
        breakT: 0.4,
        diving: true,
      }),
    ).toBe(false)
  })
})

describe('camera-relative ride controls', () => {
  const forward = lineupForward()

  it('maps W/S/A/D to lineup camera directions', () => {
    const out = screenMove(0, 1, forward.x, forward.z)
    const shore = screenMove(0, -1, forward.x, forward.z)
    const right = screenMove(1, 0, forward.x, forward.z)
    const left = screenMove(-1, 0, forward.x, forward.z)
    expect(out.z).toBeGreaterThan(0.9)
    expect(shore.z).toBeLessThan(-0.9)
    expect(right.x).toBeLessThan(-0.9)
    expect(left.x).toBeGreaterThan(0.9)
  })

  it('lets S stall and climb back toward the pocket', () => {
    const slope = { x: 0, z: -0.42 }
    const rideForward = { x: 0, z: -1 }
    let coasting = { x: 0, z: 22, vx: 0, vz: -4.2, heading: Math.PI }
    let stalled = { ...coasting }
    for (let i = 0; i < 24; i += 1) {
      coasting = stepRide(coasting, { strafe: 0, thrust: 0 }, rideForward, slope, 24.2, 1 / 30)
      stalled = stepRide(stalled, { strafe: 0, thrust: -1 }, rideForward, slope, 24.2, 1 / 30)
    }
    expect(stalled.z).toBeGreaterThan(coasting.z)
    expect(stalled.vz).toBeGreaterThan(coasting.vz)
    expect(Math.cos(stalled.heading)).toBeLessThan(0)
  })

  it('lets W trim forward along the camera', () => {
    const slope = { x: 0, z: -0.2 }
    let body = { x: 0, z: 22, vx: 0, vz: -1.2, heading: 0 }
    for (let i = 0; i < 18; i += 1) {
      body = stepRide(body, { strafe: 0, thrust: 1 }, forward, slope, 24, 1 / 30)
    }
    expect(body.vz).toBeGreaterThan(-1.2)
  })
})

describe('Z bounds', () => {
  it('uses one playable ceiling for paddle and ride', () => {
    expect(PLAY_Z_MAX).toBe(64)
    expect(PLAY_Z_MIN).toBe(4)
    expect(inPlayableZ(56)).toBe(true)
    expect(inPlayableZ(54)).toBe(true)
  })

  it('spawns the next set inside the lineup envelope', () => {
    expect(spawnCrestZ(24.8, SPAWN_Z)).toBe(SPAWN_Z)
    expect(spawnCrestZ(56, SPAWN_Z)).toBeLessThanOrEqual(SPAWN_Z_MAX)
    expect(spawnCrestZ(64, SPAWN_Z)).toBeLessThanOrEqual(SPAWN_Z_MAX)
    expect(spawnCrestZ(64, SPAWN_Z)).toBeGreaterThan(64)
  })
})
