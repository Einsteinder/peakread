import { describe, expect, it } from 'vitest'
import { PLAY_Z_MAX, PLAY_Z_MIN, SPAWN_Z_MAX, inPlayableZ, spawnCrestZ } from '../src/game/bounds'
import { faceSample, loftPoint } from '../src/game/breaker'
import { closeoutSmartPass, closeoutWipes, holdingOutside } from '../src/game/closeout'
import { lineupForward, screenMove } from '../src/game/controls'
import { DIVE_CLEAR, LATE_DIVE_GRACE, diveClearsWhitewater, lateDiveWindow } from '../src/game/duck'
import { lerpAngle, stepRide } from '../src/game/ride'
import { behindPeak, judgePump } from '../src/game/rules'
import { swellVelocity } from '../src/game/swell'
import {
  LINEUP_Z,
  SPAWN_Z,
  jackAtCrest,
  makeWave,
  jackedFaceHeight,
  oceanNormal,
  oceanSurface,
  stepWave,
  waveSurfaceShift,
  waveTravelSpeed,
} from '../src/game/waves'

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

  it('keeps the ride surface on the same jacked face the heightfield draws', () => {
    const wave = makeWave('right', -6.8)
    wave.jack = 0.9
    wave.breakT = 0.35
    wave.crestZ = 26
    wave.amp = 4.4
    const surface = oceanSurface(-5.4, 24.6, 0, [wave])
    const drawn = jackedFaceHeight(surface.x, surface.z, wave)
    expect(Math.abs(surface.y - drawn)).toBeLessThan(0.35)
    expect(surface.y).toBeGreaterThan(wave.amp * 0.45)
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

  it('keeps a stopped surfer safe outside at z=38 while the crest is still jacking', () => {
    expect(holdingOutside(38.4, 40.2)).toBe(true)
    expect(
      closeoutWipes({
        surferZ: 38.4,
        crestZ: 40.2,
        jack: 0.92,
        breakT: 0,
        diving: false,
      }),
    ).toBe(false)
    expect(
      closeoutWipes({
        surferZ: 37.1,
        crestZ: 39.4,
        jack: 0.94,
        breakT: 0.05,
        diving: false,
      }),
    ).toBe(false)
    expect(
      closeoutWipes({
        surferZ: 37.4,
        crestZ: 39.1,
        jack: 0.93,
        breakT: 0.22,
        diving: false,
      }),
    ).toBe(false)
    expect(holdingOutside(38.2, 41.0)).toBe(true)
    expect(holdingOutside(36.1, 40.4)).toBe(true)
    expect(
      closeoutWipes({
        surferZ: 36.1,
        crestZ: 38.6,
        jack: 0.95,
        breakT: 0.34,
        diving: false,
      }),
    ).toBe(false)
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

  it('trims down the line with W and never climbs out the back', () => {
    const slope = { x: 0, z: -0.2 }
    for (const dir of [1, -1]) {
      let body = { x: 0, z: 22.6, vx: 0, vz: -6, heading: 0 }
      let crest = 24
      for (let i = 0; i < 60; i += 1) {
        crest -= 4 / 30
        body = stepRide(body, { strafe: 0, thrust: 1 }, forward, slope, crest, 1 / 30, -4, 0, dir)
        expect(body.z).toBeLessThan(crest)
      }
      expect(body.x * dir).toBeGreaterThan(8)
    }
  })
})

describe('live-wave S stall', () => {
  it('holds the pocket on a stepping wave instead of sliding down the face', () => {
    const wave = makeWave('right', -6.8)
    wave.crestZ = 30
    wave.amp = 4.4
    wave.jack = jackAtCrest(wave.crestZ)
    let coast = { x: -4.2, z: wave.crestZ - 1.4, vx: 1.4, vz: -4.6, heading: Math.atan2(0.72, -1) }
    let stall = { ...coast }
    const dt = 1 / 30
    for (let i = 0; i < 54; i += 1) {
      stepWave(wave, dt)
      const coastSlope = oceanNormal(coast.x, coast.z, i * dt, [wave])
      const stallSlope = oceanNormal(stall.x, stall.z, i * dt, [wave])
      const forward = { x: Math.sin(coast.heading), z: Math.cos(coast.heading) }
      coast = stepRide(coast, { strafe: 0, thrust: 0 }, forward, coastSlope, wave.crestZ, dt, -waveTravelSpeed(wave))
      stall = stepRide(
        stall,
        { strafe: 0, thrust: -1 },
        { x: Math.sin(stall.heading), z: Math.cos(stall.heading) },
        stallSlope,
        wave.crestZ,
        dt,
        -waveTravelSpeed(wave),
      )
    }
    const pocket = wave.crestZ - 0.62
    expect(Math.abs(stall.z - pocket)).toBeLessThan(0.55)
    expect(stall.z).toBeLessThan(wave.crestZ - 0.28)
    expect(stall.z).toBeGreaterThan(wave.crestZ - 1.05)
    expect(stall.vz).toBeLessThan(-3.2)
    expect(Math.abs(stall.vz + waveTravelSpeed(wave))).toBeLessThan(1.6)
    expect(Math.abs(coast.z - (wave.crestZ - 1.05))).toBeLessThan(1.15)
  })

  it('keeps a free ride in the pocket as the live crest travels', () => {
    const wave = makeWave('right', -6.8)
    wave.crestZ = 32
    wave.amp = 4.4
    wave.jack = jackAtCrest(wave.crestZ)
    let body = { x: -5.2, z: wave.crestZ - 1.05, vx: 1.4, vz: -6.4, heading: Math.atan2(0.72, -1) }
    const dt = 1 / 30
    for (let i = 0; i < 45; i += 1) {
      stepWave(wave, dt)
      const slope = oceanNormal(body.x, body.z, i * dt, [wave])
      body = stepRide(body, { strafe: 0, thrust: 0 }, { x: 0, z: -1 }, slope, wave.crestZ, dt, -waveTravelSpeed(wave))
    }
    expect(Math.abs(body.z - (wave.crestZ - 1.05))).toBeLessThan(1.05)
    expect(body.z).toBeLessThan(wave.crestZ - 0.3)
  })

  it('recovers the pocket from a live takeoff just behind the crest', () => {
    const wave = makeWave('right', -6.8)
    wave.crestZ = 34.5
    wave.amp = 4.4
    wave.jack = jackAtCrest(wave.crestZ)
    let stall = { x: -6.8, z: wave.crestZ + 0.4, vx: 1.6, vz: -3.2, heading: Math.atan2(0.72, -1) }
    const dt = 1 / 30
    for (let i = 0; i < 48; i += 1) {
      stepWave(wave, dt)
      const slope = oceanNormal(stall.x, stall.z, i * dt, [wave])
      stall = stepRide(stall, { strafe: 0, thrust: -1 }, { x: 0, z: -1 }, slope, wave.crestZ, dt, -waveTravelSpeed(wave))
    }
    const pocket = wave.crestZ - 0.62
    expect(Math.abs(stall.z - pocket)).toBeLessThan(0.55)
    expect(stall.z).toBeLessThan(wave.crestZ - 0.28)
    expect(stall.z).toBeGreaterThan(wave.crestZ - 1.05)
    expect(Math.abs(stall.vz - -waveTravelSpeed(wave))).toBeLessThan(1.8)
    const surface = oceanSurface(stall.x, stall.z, 48 * dt, [wave])
    expect(surface.y).toBeGreaterThan(wave.amp * 0.55)
    expect(stall.z).toBeGreaterThan(wave.crestZ - 1.05)
  })

  it('throws a lofted lip shoreward of the crest with an underside cavity', () => {
    const wave = makeWave('right', -6.8)
    wave.crestZ = 28
    wave.amp = 4.5
    wave.jack = 0.9
    wave.breakT = 0.45
    const crest = loftPoint(wave, wave.peakX, 0.16)
    let lip = crest
    let under = crest
    for (let i = 0; i <= 40; i += 1) {
      const point = loftPoint(wave, wave.peakX, i / 40)
      if (point.lip > lip.lip) lip = point
      const cavity = loftPoint(wave, wave.peakX, i / 40, 1)
      if (cavity.lip > 0.5 && cavity.y < under.y) under = cavity
    }
    const face = loftPoint(wave, wave.peakX, 0.48)
    expect(lip.z).toBeLessThan(crest.z - 0.35)
    expect(lip.y).toBeGreaterThan(face.y + 0.4)
    expect(under.y).toBeLessThan(lip.y - 0.08)
    expect(face.face).toBeGreaterThan(0.7)
    const stall = faceSample(wave, wave.peakX, wave.crestZ - 0.62)
    expect(stall ?? 0).toBeGreaterThan(wave.amp * 0.72)
    const midFace = faceSample(wave, wave.peakX, wave.crestZ - 3.4)
    expect(midFace ?? 0).toBeLessThan((stall ?? 0) - wave.amp * 0.28)
  })
})

describe('paddle swell', () => {
  it('moves an idle board with orbital surge over 900 ms', () => {
    const wave = makeWave('right', -6.8)
    wave.crestZ = 28.4
    wave.amp = 4.2
    wave.jack = 0.8
    let x = -6.2
    let z = 26.6
    let vx = 0
    let vz = 0
    const startZ = z
    const dt = 1 / 30
    for (let i = 0; i < 27; i += 1) {
      const force = swellVelocity(x, z, i * dt, [wave])
      vx += force.vx * dt
      vz += force.vz * dt
      x += vx * dt
      z += vz * dt
      stepWave(wave, dt)
    }
    expect(Math.abs(z - startZ)).toBeGreaterThan(0.28)
    expect(Math.hypot(vx, vz)).toBeGreaterThan(0.35)
  })

  it('keeps background chop moving the lineup with no set', () => {
    const force = swellVelocity(0, LINEUP_Z, 1.7, [])
    expect(Math.hypot(force.vx, force.vz)).toBeGreaterThan(0.04)
  })
})

describe('outer lineup takeoff', () => {
  it('jacks an incoming set while the crest is still outside z=64', () => {
    expect(jackAtCrest(96)).toBe(0)
    expect(jackAtCrest(64)).toBeGreaterThan(0.4)
    expect(jackAtCrest(50)).toBeGreaterThan(0.65)
    const wave = makeWave('right', -6.8)
    wave.crestZ = 66.2
    for (let i = 0; i < 8; i += 1) stepWave(wave, 1 / 30)
    expect(wave.crestZ).toBeLessThan(66.2)
    expect(wave.jack).toBeGreaterThan(0.4)
    expect(wave.breakT).toBe(0)
  })
})

describe('late duck dive', () => {
  it('clears a timely late dive and still marks a missed dive as inside the wall', () => {
    expect(lateDiveWindow({ surferZ: 24.6, crestZ: 26.4, breakT: 0.32, jack: 0.86 })).toBe(true)
    expect(diveClearsWhitewater(DIVE_CLEAR)).toBe(true)
    expect(diveClearsWhitewater(0)).toBe(false)
    expect(
      closeoutWipes({
        surferZ: 24.6,
        crestZ: 26.4,
        jack: 0.9,
        breakT: 0.42,
        diving: diveClearsWhitewater(1.2),
      }),
    ).toBe(false)
    expect(
      closeoutWipes({
        surferZ: 24.6,
        crestZ: 26.4,
        jack: 0.9,
        breakT: 0.42,
        diving: false,
      }),
    ).toBe(true)
    expect(LATE_DIVE_GRACE).toBeGreaterThan(0.2)
    expect(LATE_DIVE_GRACE).toBeLessThan(0.5)
  })
})

describe('symmetric rail carve', () => {
  it('moves left and right by similar amounts against a live face slope', () => {
    const wave = makeWave('right', -6.8)
    wave.crestZ = 27.5
    wave.amp = 4.5
    wave.jack = 0.82
    const start = { x: -3.4, z: 25.8, vx: 1.2, vz: -3.6, heading: Math.atan2(0.72, -1) }
    const slope = oceanNormal(start.x, start.z, 0.4, [wave])
    const forward = { x: Math.sin(start.heading), z: Math.cos(start.heading) }
    let left = { ...start }
    let right = { ...start }
    for (let i = 0; i < 14; i += 1) {
      left = stepRide(left, { strafe: -1, thrust: 0 }, forward, slope, wave.crestZ, 1 / 30, -waveTravelSpeed(wave))
      right = stepRide(right, { strafe: 1, thrust: 0 }, forward, slope, wave.crestZ, 1 / 30, -waveTravelSpeed(wave))
    }
    const leftTravel = Math.hypot(left.x - start.x, left.z - start.z)
    const rightTravel = Math.hypot(right.x - start.x, right.z - start.z)
    expect(leftTravel).toBeGreaterThan(0.7)
    expect(rightTravel).toBeGreaterThan(0.7)
    expect(Math.abs(leftTravel - rightTravel) / Math.max(leftTravel, rightTravel)).toBeLessThan(0.38)
    expect(Math.sign(left.x - start.x)).not.toBe(Math.sign(right.x - start.x))
    expect(Math.abs(left.x - start.x)).toBeGreaterThan(0.45)
    expect(Math.abs(right.x - start.x)).toBeGreaterThan(0.45)
  })

  it('keeps both rails moving on a stepping live wave', () => {
    const wave = makeWave('right', -6.8)
    wave.crestZ = 28.2
    wave.amp = 4.5
    wave.jack = jackAtCrest(wave.crestZ)
    const start = { x: -5.2, z: wave.crestZ - 1.05, vx: 1.2, vz: -6.2, heading: Math.atan2(0.72, -1) }
    let left = { ...start }
    let right = { ...start }
    const dt = 1 / 30
    for (let i = 0; i < 14; i += 1) {
      stepWave(wave, dt)
      const leftSlope = oceanNormal(left.x, left.z, i * dt, [wave])
      const rightSlope = oceanNormal(right.x, right.z, i * dt, [wave])
      left = stepRide(left, { strafe: -1, thrust: 0 }, { x: 0, z: 1 }, leftSlope, wave.crestZ, dt, -waveTravelSpeed(wave))
      right = stepRide(right, { strafe: 1, thrust: 0 }, { x: 0, z: 1 }, rightSlope, wave.crestZ, dt, -waveTravelSpeed(wave))
    }
    const leftTravel = Math.abs(left.x - start.x)
    const rightTravel = Math.abs(right.x - start.x)
    expect(left.x).toBeGreaterThan(start.x + 0.55)
    expect(right.x).toBeLessThan(start.x - 0.55)
    expect(Math.abs(leftTravel - rightTravel) / Math.max(leftTravel, rightTravel)).toBeLessThan(0.42)
    expect(left.z).toBeLessThan(wave.crestZ - 0.2)
    expect(right.z).toBeLessThan(wave.crestZ - 0.2)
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

describe('kick-out turn', () => {
  it('turns a left-hander toward the sea the short way', () => {
    const next = lerpAngle(-2.52, Math.PI, 0.5)
    expect(next).toBeLessThan(-2.52)
    expect(next).toBeGreaterThan(-Math.PI)
  })
})

describe('ride rules', () => {
  it('gives nothing for mashed or exhausted pumps', () => {
    expect(judgePump(0.07, 100)).toBe('none')
    expect(judgePump(0.35, 2)).toBe('none')
    expect(judgePump(0.35, 80)).toBe('rhythm')
    expect(judgePump(1.2, 80)).toBe('push')
  })

  it('takes a rider who turns back past the peak', () => {
    const right = makeWave('right', -6.8)
    expect(behindPeak(right, -13, 1)).toBe(true)
    expect(behindPeak(right, -2, 1)).toBe(false)
    expect(behindPeak(makeWave('aframe', 0), -13, 1)).toBe(false)
  })
})
