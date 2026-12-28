import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
  type Material,
} from 'three'

/**
 * One continuous skinned surfer. Each limb is a tapered capsule in its bone's
 * space; the capsules are blended into a single surface so joints never gap.
 */
type Paint = 'skin' | 'suit' | 'panel' | 'hair' | 'lip'
type Capsule = {
  bone: string
  chain: string
  a: [number, number, number]
  b: [number, number, number]
  r1: number
  r2: number
  paint: Paint
}

const limb = (
  bone: string,
  chain: string,
  a: [number, number, number],
  r1: number,
  b: [number, number, number],
  r2: number,
  paint: Paint = 'suit',
): Capsule => ({ bone, chain, a, b, r1, r2, paint })

function head(bone: string, y: number, z: number): Capsule[] {
  return [
    limb(bone, 'torso', [0, y + 0.012, z - 0.004], 0.092, [0, y + 0.038, z + 0.006], 0.094, 'skin'),
    limb(bone, 'torso', [0, y - 0.038, z + 0.03], 0.052, [0, y - 0.008, z + 0.012], 0.066, 'skin'),
    limb(bone, 'torso', [0, y + 0.02, z + 0.092], 0.011, [0, y - 0.012, z + 0.104], 0.017, 'skin'),
    limb(bone, 'torso', [-0.022, y - 0.042, z + 0.078], 0.01, [0.022, y - 0.042, z + 0.078], 0.01, 'lip'),
    limb(bone, 'torso', [-0.09, y + 0.014, z - 0.006], 0.016, [-0.094, y - 0.008, z - 0.006], 0.012, 'skin'),
    limb(bone, 'torso', [0.09, y + 0.014, z - 0.006], 0.016, [0.094, y - 0.008, z - 0.006], 0.012, 'skin'),
    limb(bone, 'torso', [0, y + 0.082, z + 0.018], 0.076, [0, y + 0.05, z - 0.036], 0.088, 'hair'),
    limb(bone, 'torso', [0, y + 0.03, z - 0.052], 0.078, [0, y - 0.03, z - 0.045], 0.056, 'hair'),
  ]
}

function hand(bone: string, chain: string, y: number): Capsule[] {
  return [
    limb(bone, chain, [0, y, 0.004], 0.027, [0, y - 0.072, 0.014], 0.025, 'skin'),
    limb(bone, chain, [0, y - 0.01, 0.028], 0.012, [0, y - 0.058, 0.05], 0.009, 'skin'),
  ]
}

function standArm(side: 'L' | 'R', x: number): Capsule[] {
  const chain = `arm${side}`
  return [
    limb(`arm${side}`, chain, [-x * 0.15, -0.006, 0], 0.052, [0, -0.1, 0], 0.052),
    limb(`arm${side}`, chain, [0, -0.08, 0.004], 0.052, [0, -0.34, 0], 0.036),
    limb(`fore${side}`, chain, [0, 0, 0], 0.037, [0, -0.09, 0.004], 0.041),
    limb(`fore${side}`, chain, [0, -0.08, 0.004], 0.041, [0, -0.285, 0], 0.025),
    ...hand(`fore${side}`, chain, -0.3),
  ]
}

function standLeg(side: 'L' | 'R'): Capsule[] {
  const chain = `leg${side}`
  return [
    limb(`thigh${side}`, chain, [0, 0, 0], 0.088, [0, -0.2, 0.008], 0.071),
    limb(`thigh${side}`, chain, [0, -0.18, 0.006], 0.071, [0, -0.46, 0], 0.048),
    limb(`shin${side}`, chain, [0, 0, 0.004], 0.05, [0, -0.13, -0.014], 0.056),
    limb(`shin${side}`, chain, [0, -0.11, -0.012], 0.055, [0, -0.41, 0], 0.031),
    limb(`foot${side}`, chain, [0, 0.01, -0.01], 0.036, [0, -0.012, 0.13], 0.028, 'skin'),
    limb(`foot${side}`, chain, [-0.022, -0.02, 0.13], 0.019, [0.022, -0.02, 0.13], 0.019, 'skin'),
  ]
}

export const STAND_LIMBS: Capsule[] = [
  limb('hips', 'torso', [-0.058, -0.015, -0.012], 0.098, [0.058, -0.015, -0.012], 0.098),
  limb('hips', 'torso', [0, 0, 0], 0.118, [0, 0.11, 0], 0.102),
  limb('spine', 'torso', [0, -0.01, 0], 0.102, [0, 0.16, 0.008], 0.116),
  limb('chest', 'torso', [-0.055, 0.0, 0.012], 0.122, [-0.085, 0.09, 0.012], 0.108),
  limb('chest', 'torso', [0.055, 0.0, 0.012], 0.122, [0.085, 0.09, 0.012], 0.108),
  limb('chest', 'torso', [-0.175, 0.132, 0], 0.052, [0.175, 0.132, 0], 0.052),
  limb('chest', 'torso', [0, -0.03, 0], 0.11, [0, 0.14, 0], 0.09),
  limb('neck', 'torso', [0, -0.01, 0], 0.056, [0, 0.11, 0.008], 0.048, 'skin'),
  ...head('head', 0.035, 0.012),
  ...standArm('L', -0.215),
  ...standArm('R', 0.215),
  ...standLeg('L'),
  ...standLeg('R'),
]

function proneArm(side: 'L' | 'R', x: number): Capsule[] {
  const chain = `arm${side}`
  return [
    limb(`proneArm${side}`, chain, [-x * 0.2, 0, 0], 0.062, [0, -0.3, 0], 0.037),
    limb(`proneFore${side}`, chain, [0, 0, 0], 0.038, [0, -0.25, 0], 0.025),
    ...hand(`proneFore${side}`, chain, -0.265),
  ]
}

function proneLeg(side: number): Capsule[] {
  const chain = side < 0 ? 'legL' : 'legR'
  return [
    limb('proneRoot', chain, [side * 0.075, 0.175, -0.2], 0.084, [side * 0.1, 0.155, -0.6], 0.05),
    limb('proneRoot', chain, [side * 0.1, 0.155, -0.6], 0.052, [side * 0.115, 0.15, -0.98], 0.031),
    limb('proneRoot', chain, [side * 0.115, 0.148, -1.0], 0.032, [side * 0.12, 0.132, -1.12], 0.024, 'skin'),
  ]
}

export const PRONE_LIMBS: Capsule[] = [
  limb('proneRoot', 'torso', [-0.05, 0.185, -0.2], 0.093, [0.05, 0.185, -0.2], 0.093),
  limb('proneSpine', 'torso', [0, -0.012, -0.2], 0.105, [0, 0.0, 0.08], 0.108),
  limb('proneSpine', 'torso', [-0.05, 0.005, 0.1], 0.112, [-0.07, 0.015, 0.26], 0.1),
  limb('proneSpine', 'torso', [0.05, 0.005, 0.1], 0.112, [0.07, 0.015, 0.26], 0.1),
  limb('proneSpine', 'torso', [-0.17, 0.02, 0.29], 0.054, [0.17, 0.02, 0.29], 0.054),
  limb('proneHead', 'torso', [0, -0.03, -0.08], 0.056, [0, 0.05, 0.02], 0.048, 'skin'),
  ...head('proneHead', 0.075, 0.055),
  ...proneArm('L', -0.2),
  ...proneArm('R', 0.2),
  ...proneLeg(-1),
  ...proneLeg(1),
]

const PAINT: Record<Paint, Color> = {
  skin: new Color(0xb97a55),
  suit: new Color(0x14181d),
  panel: new Color(0x1b6f7d),
  hair: new Color(0x2a1a0e),
  lip: new Color(0x8a4a40),
}

const CELL = 0.0115

type Placed = Capsule & {
  index: number
  from: Vector3
  to: Vector3
  axis: Vector3
  lengthSq: number
}

function distance(c: Placed, x: number, y: number, z: number) {
  const px = x - c.from.x
  const py = y - c.from.y
  const pz = z - c.from.z
  const t = c.lengthSq > 0 ? Math.min(1, Math.max(0, (px * c.axis.x + py * c.axis.y + pz * c.axis.z) / c.lengthSq)) : 0
  const dx = px - c.axis.x * t
  const dy = py - c.axis.y * t
  const dz = pz - c.axis.z * t
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (c.r1 + (c.r2 - c.r1) * t)
}

function smoothMin(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/** Surface nets over the capsule distance field. */
function surface(capsules: Placed[]) {
  const min = new Vector3(Infinity, Infinity, Infinity)
  const max = new Vector3(-Infinity, -Infinity, -Infinity)
  for (const c of capsules) {
    for (const [p, r] of [[c.from, c.r1], [c.to, c.r2]] as const) {
      min.min(new Vector3(p.x - r, p.y - r, p.z - r))
      max.max(new Vector3(p.x + r, p.y + r, p.z + r))
    }
  }
  min.subScalar(CELL * 3)
  max.addScalar(CELL * 3)
  const nx = Math.ceil((max.x - min.x) / CELL) + 1
  const ny = Math.ceil((max.y - min.y) / CELL) + 1
  const nz = Math.ceil((max.z - min.z) / CELL) + 1
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)

  // Each chain gets its own field: limbs melt into the body at their root only,
  // so an arm hanging beside the ribs does not web into them.
  const chains = [...new Set(capsules.map((c) => c.chain))]
  const fields = chains.map(() => new Float32Array(nx * ny * nz).fill(1))
  for (const c of capsules) {
    const field = fields[chains.indexOf(c.chain)]
    const reach = Math.max(c.r1, c.r2) + 0.06
    const lo = (axis: 'x' | 'y' | 'z') => Math.max(0, Math.floor((Math.min(c.from[axis], c.to[axis]) - reach - min[axis]) / CELL))
    const hi = (axis: 'x' | 'y' | 'z', n: number) => Math.min(n - 1, Math.ceil((Math.max(c.from[axis], c.to[axis]) + reach - min[axis]) / CELL))
    const hard = c.paint === 'lip' || c.r1 < 0.02
    for (let k = lo('z'); k <= hi('z', nz); k += 1) {
      for (let j = lo('y'); j <= hi('y', ny); j += 1) {
        for (let i = lo('x'); i <= hi('x', nx); i += 1) {
          const d = distance(c, min.x + i * CELL, min.y + j * CELL, min.z + k * CELL)
          const index = at(i, j, k)
          field[index] = smoothMin(field[index], d, hard ? 0.008 : 0.028)
        }
      }
    }
  }
  const roots = chains.map((chain) => capsules.find((c) => c.chain === chain)!.from)
  const torso = chains.indexOf('torso')
  const values = fields[torso].slice()
  chains.forEach((_, n) => {
    if (n === torso) return
    const root = roots[n]
    for (let k = 0; k < nz; k += 1) {
      for (let j = 0; j < ny; j += 1) {
        for (let i = 0; i < nx; i += 1) {
          const index = at(i, j, k)
          const d = fields[n][index]
          if (d >= 1) continue
          const r2 = (min.x + i * CELL - root.x) ** 2 + (min.y + j * CELL - root.y) ** 2 + (min.z + k * CELL - root.z) ** 2
          values[index] = smoothMin(values[index], d, 0.001 + 0.04 * Math.exp(-r2 / 0.009))
        }
      }
    }
  })

  const vertexAt = new Int32Array(nx * ny * nz).fill(-1)
  const points: number[] = []
  const corner = new Float32Array(8)
  for (let k = 0; k < nz - 1; k += 1) {
    for (let j = 0; j < ny - 1; j += 1) {
      for (let i = 0; i < nx - 1; i += 1) {
        let inside = 0
        for (let c = 0; c < 8; c += 1) {
          corner[c] = values[at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]
          if (corner[c] < 0) inside += 1
        }
        if (inside === 0 || inside === 8) continue
        let sx = 0
        let sy = 0
        let sz = 0
        let count = 0
        for (let c = 0; c < 8; c += 1) {
          for (const bit of [1, 2, 4]) {
            const d = c | bit
            if (d === c || corner[c] < 0 === corner[d] < 0) continue
            const t = corner[c] / (corner[c] - corner[d])
            sx += (c & 1) + (bit === 1 ? t : 0)
            sy += ((c >> 1) & 1) + (bit === 2 ? t : 0)
            sz += ((c >> 2) & 1) + (bit === 4 ? t : 0)
            count += 1
          }
        }
        vertexAt[at(i, j, k)] = points.length / 3
        points.push(min.x + (i + sx / count) * CELL, min.y + (j + sy / count) * CELL, min.z + (k + sz / count) * CELL)
      }
    }
  }

  const indices: number[] = []
  const step = [1, nx, nx * ny]
  for (let k = 1; k < nz - 1; k += 1) {
    for (let j = 1; j < ny - 1; j += 1) {
      for (let i = 1; i < nx - 1; i += 1) {
        const here = at(i, j, k)
        const inside = values[here] < 0
        for (let axis = 0; axis < 3; axis += 1) {
          if (inside === values[here + step[axis]] < 0) continue
          const u = step[(axis + 1) % 3]
          const v = step[(axis + 2) % 3]
          const a = vertexAt[here - u - v]
          const b = vertexAt[here - v]
          const c = vertexAt[here]
          const d = vertexAt[here - u]
          if (inside) indices.push(a, b, c, a, c, d)
          else indices.push(a, c, b, a, d, c)
        }
      }
    }
  }
  return { points: new Float32Array(points), indices }
}

/** `bones` must be in their bind pose with world matrices up to date. */
export function buildBody(bones: Bone[], rootBone: Bone, limbs: Capsule[], material: Material) {
  const toRoot = rootBone.parent!.matrixWorld.clone().invert()
  const capsules: Placed[] = limbs.map((c) => {
    const index = bones.findIndex((bone) => bone.name === c.bone)
    const matrix = toRoot.clone().multiply(bones[index].matrixWorld)
    const from = new Vector3(...c.a).applyMatrix4(matrix)
    const to = new Vector3(...c.b).applyMatrix4(matrix)
    const axis = to.clone().sub(from)
    return { ...c, index, from, to, axis, lengthSq: axis.lengthSq() }
  })
  const { points, indices } = surface(capsules)
  const count = points.length / 3
  const color = new Float32Array(count * 3)
  const skinIndex = new Uint16Array(count * 4)
  const skinWeight = new Float32Array(count * 4)
  const nearest = new Float32Array(bones.length)
  const paint = new Color()
  for (let i = 0; i < count; i += 1) {
    const x = points[i * 3]
    const y = points[i * 3 + 1]
    const z = points[i * 3 + 2]
    let best = Infinity
    let owner = capsules[0]
    const distances = capsules.map((c) => {
      const d = distance(c, x, y, z)
      if (d < best) {
        best = d
        owner = c
      }
      return d
    })
    nearest.fill(Infinity)
    capsules.forEach((c, n) => {
      // Another limb only pulls on this vertex through the torso.
      if (c.chain !== owner.chain && c.chain !== 'torso' && owner.chain !== 'torso') return
      nearest[c.index] = Math.min(nearest[c.index], distances[n])
    })
    const ranked = Array.from(nearest, (d, bone) => ({ bone, w: Math.exp(-(d - best) / 0.012) }))
      .sort((a, b) => b.w - a.w)
      .slice(0, 4)
    const total = ranked.reduce((sum, item) => sum + item.w, 0)
    ranked.forEach((item, n) => {
      skinIndex[i * 4 + n] = item.bone
      skinWeight[i * 4 + n] = item.w / total
    })

    paint.copy(PAINT[owner.paint])
    // Side panels down the ribs and outer thighs of the wetsuit.
    if (owner.paint === 'suit' && Math.abs(owner.from.x + owner.to.x) < 0.5) {
      const mid = (owner.from.x + owner.to.x) * 0.5
      const outward = owner.chain === 'torso' ? Math.abs(x) - 0.092 : owner.chain.startsWith('leg') ? (x - mid) * Math.sign(mid) - 0.035 : -1
      if (outward > 0) paint.copy(PAINT.panel)
    }
    const grain = 0.93 + 0.14 * Math.abs(Math.sin(x * 311.7 + y * 127.1 + z * 74.7))
    color[i * 3] = paint.r * grain
    color[i * 3 + 1] = paint.g * grain
    color[i * 3 + 2] = paint.b * grain
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(points, 3))
  geometry.setAttribute('color', new BufferAttribute(color, 3))
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(skinIndex, 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  const mesh = new SkinnedMesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.add(rootBone)
  mesh.bind(new Skeleton(bones))
  return mesh
}
