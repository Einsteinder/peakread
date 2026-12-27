import {
  BufferAttribute,
  CanvasTexture,
  ConeGeometry,
  DodecahedronGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'

function hash(x: number, z: number) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return n - Math.floor(n)
}

function noise(x: number, z: number) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)
  const a = hash(ix, iz)
  const b = hash(ix + 1, iz)
  const c = hash(ix, iz + 1)
  const d = hash(ix + 1, iz + 1)
  return MathUtils.lerp(MathUtils.lerp(a, b, ux), MathUtils.lerp(c, d, ux), uz)
}

function fbm(x: number, z: number) {
  let v = 0
  let a = 0.5
  let px = x
  let pz = z
  for (let i = 0; i < 5; i += 1) {
    v += a * noise(px, pz)
    px = px * 2.07 + 1.7
    pz = pz * 2.07 + 9.2
    a *= 0.5
  }
  return v
}

function makeCanvas(size: number, paint: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) paint(ctx, size)
  const texture = new CanvasTexture(canvas)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

function sandMaps() {
  const albedo = makeCanvas(256, (ctx, size) => {
    const image = ctx.createImageData(size, size)
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const n = fbm(x * 0.07, y * 0.07)
        const ripple = 0.5 + 0.5 * Math.sin(x * 0.42 + fbm(x * 0.04, y * 0.04) * 4.0)
        const grit = hash(x * 0.37, y * 0.41)
        const i = (y * size + x) * 4
        image.data[i] = 176 + n * 22 + ripple * 12 + grit * 10
        image.data[i + 1] = 158 + n * 18 + ripple * 9 + grit * 7
        image.data[i + 2] = 128 + n * 12 + ripple * 6 + grit * 5
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  })
  const rough = makeCanvas(256, (ctx, size) => {
    const image = ctx.createImageData(size, size)
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const n = fbm(x * 0.09, y * 0.09)
        const v = 150 + n * 80
        const i = (y * size + x) * 4
        image.data[i] = v
        image.data[i + 1] = v
        image.data[i + 2] = v
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  })
  rough.colorSpace = NoColorSpace
  const normal = makeCanvas(256, (ctx, size) => {
    const image = ctx.createImageData(size, size)
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const hL = fbm((x - 1) * 0.11, y * 0.11)
        const hR = fbm((x + 1) * 0.11, y * 0.11)
        const hD = fbm(x * 0.11, (y - 1) * 0.11)
        const hU = fbm(x * 0.11, (y + 1) * 0.11)
        const nx = (hL - hR) * 2.4
        const ny = (hD - hU) * 2.4
        const i = (y * size + x) * 4
        image.data[i] = 128 + nx * 127
        image.data[i + 1] = 128 + ny * 127
        image.data[i + 2] = 255
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  })
  normal.colorSpace = NoColorSpace
  albedo.repeat.set(18, 8)
  rough.repeat.set(18, 8)
  normal.repeat.set(18, 8)
  return { albedo, rough, normal }
}

function rockMaps() {
  const albedo = makeCanvas(256, (ctx, size) => {
    const image = ctx.createImageData(size, size)
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const n = fbm(x * 0.05, y * 0.05)
        const crack = Math.abs(fbm(x * 0.12, y * 0.12) - 0.5)
        const i = (y * size + x) * 4
        const shade = 108 + n * 48 - crack * 32
        image.data[i] = shade + 10
        image.data[i + 1] = shade + 6
        image.data[i + 2] = shade - 2
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  })
  albedo.repeat.set(3, 3)
  return albedo
}

function coastHeight(x: number, z: number) {
  const shore = MathUtils.clamp((-z - 6) / 16, 0, 1)
  const inland = MathUtils.clamp((-z - 18) / 48, 0, 1)
    const dune = fbm(x * 0.018, z * 0.024) * 8.4 + fbm(x * 0.06, z * 0.055) * 2.8
  const ripple = Math.sin(x * 0.62 + z * 0.24) * 0.18 * shore + Math.sin(x * 1.6 - z * 0.45) * 0.06 * shore
  const cliff = Math.max(0, -z - 42) * 0.14
  return -1.2 + shore * 1.05 + inland * 1.9 + dune * (0.22 + inland * 1.05) + ripple + cliff
}

function headland(x: number, z: number, radius: number, height: number) {
  const geo = new PlaneGeometry(radius * 2.4, radius * 2.1, 36, 28)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.getAttribute('position') as BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i)
    const pz = pos.getZ(i)
    const dist = Math.hypot(px / radius, pz / (radius * 0.82))
    const fall = Math.max(0, 1 - dist * dist)
    const ridge = fbm(px * 0.11 + x, pz * 0.11 + z) * 3.6 + fbm(px * 0.28 + z, pz * 0.24) * 1.4
    const terrace = Math.sin(px * 0.35 + pz * 0.2) * 0.45
    pos.setY(i, Math.max(0, fall * fall * (height + ridge + terrace)))
    const rock = MathUtils.clamp(pos.getY(i) / Math.max(1, height), 0, 1)
    colors[i * 3] = 0.72 - rock * 0.16
    colors[i * 3 + 1] = 0.64 - rock * 0.14
    colors[i * 3 + 2] = 0.52 - rock * 0.1
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mesh = new Mesh(
    geo,
    new MeshStandardMaterial({
      map: rockMaps(),
      vertexColors: true,
      color: 0xe2d2b8,
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 1.05,
    }),
  )
  mesh.position.set(x, -0.6, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function sculptRock(radius: number, seed: number) {
  const geo = new IcosahedronGeometry(radius, 4)
  const pos = geo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const n = fbm(x * 0.7 + seed, z * 0.7 - seed) * 0.55 + fbm(y * 2.1 + seed, x * 1.5) * 0.28
    const strata = Math.sin(y * 5.6 + seed * 1.7) * 0.16 + Math.sin(x * 2.8 + z * 1.4) * 0.07
    const crack = Math.abs(fbm(x * 1.8 + seed, z * 1.6) - 0.5) * 0.18
    const scale = 1 + n + strata - crack
    const shelf = y > radius * 0.08 ? 0.74 : 1
    pos.setXYZ(i, x * scale * 1.42, y * scale * 0.5 * shelf - radius * 0.12, z * scale * 1.18)
  }
  geo.computeVertexNormals()
  return geo
}

export function buildCoast(): Group {
  const coast = new Group()
  const maps = sandMaps()
  const sandGeo = new PlaneGeometry(280, 86, 72, 28)
  sandGeo.rotateX(-Math.PI / 2)
  const sandPos = sandGeo.getAttribute('position') as BufferAttribute
  const colors = new Float32Array(sandPos.count * 3)
  for (let i = 0; i < sandPos.count; i += 1) {
    const x = sandPos.getX(i)
    const z = sandPos.getZ(i) - 44
    const y = coastHeight(x, z)
    sandPos.setXYZ(i, x, y, z)
    const wet = MathUtils.clamp((z + 16) / 12, 0, 1)
    const rockMix = MathUtils.clamp((coastHeight(x, z) - 1.6) / 5.5, 0, 1)
    colors[i * 3] = MathUtils.lerp(0.9 - wet * 0.42, 0.55, rockMix)
    colors[i * 3 + 1] = MathUtils.lerp(0.82 - wet * 0.36, 0.5, rockMix)
    colors[i * 3 + 2] = MathUtils.lerp(0.68 - wet * 0.28, 0.42, rockMix)
  }
  sandGeo.setAttribute('color', new BufferAttribute(colors, 3))
  sandGeo.computeVertexNormals()
  const sand = new Mesh(
    sandGeo,
    new MeshStandardMaterial({
      map: maps.albedo,
      normalMap: maps.normal,
      roughnessMap: maps.rough,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.62,
    }),
  )
  sand.receiveShadow = true
  sand.castShadow = true
  coast.add(sand)

  const wetGeo = new PlaneGeometry(280, 16, 64, 10)
  wetGeo.rotateX(-Math.PI / 2)
  const wetPos = wetGeo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < wetPos.count; i += 1) {
    const x = wetPos.getX(i)
    const z = wetPos.getZ(i) - 8.6
    wetPos.setXYZ(i, x, coastHeight(x, z) + 0.035, z)
  }
  wetGeo.computeVertexNormals()
  const wet = new Mesh(
    wetGeo,
    new MeshStandardMaterial({
      map: maps.albedo,
      normalMap: maps.normal,
      color: 0x4e4030,
      roughness: 0.12,
      metalness: 0.06,
      envMapIntensity: 1.15,
    }),
  )
  wet.receiveShadow = true
  coast.add(wet)
  coast.add(headland(-118, -22, 34, 18))
  coast.add(headland(-132, 8, 28, 14))
  coast.add(headland(122, -20, 36, 19))
  coast.add(headland(138, 10, 28, 15))

  const rockMat = new MeshStandardMaterial({
    map: rockMaps(),
    color: 0xe6d6be,
    roughness: 0.88,
    metalness: 0.03,
    envMapIntensity: 1.05,
  })
  const placements: Array<[number, number, number, number]> = [
    [-18, 0.55, -9, 1.5],
    [-28, 0.8, -12, 2.1],
    [-36, 1.2, -16, 2.6],
    [-46, 1.6, -9, 3.1],
    [-58, 2.1, -15, 3.6],
    [-70, 2.8, -20, 4.4],
    [-82, 3.4, -12, 5.0],
    [16, 0.6, -10, 1.6],
    [28, 1.0, -13, 2.2],
    [40, 1.5, -18, 2.9],
    [52, 2.1, -11, 3.6],
    [66, 2.8, -17, 4.4],
    [80, 3.5, -22, 5.2],
  ]
  placements.forEach(([x, , z, r], index) => {
    const mesh = new Mesh(sculptRock(r, index * 1.7), rockMat)
    mesh.position.set(x, coastHeight(x, z) + r * 0.18, z)
    mesh.rotation.set(0.15, index * 0.7, 0.08)
    mesh.castShadow = true
    mesh.receiveShadow = true
    coast.add(mesh)
  })

  const dummy = new Object3D()
  const tuftGeo = new ConeGeometry(0.08, 0.28, 5)
  const tuftMat = new MeshStandardMaterial({ color: 0x6a6240, roughness: 0.92, metalness: 0 })
  const tufts = new InstancedMesh(tuftGeo, tuftMat, 70)
  for (let i = 0; i < 70; i += 1) {
    const x = (hash(i, 3.3) - 0.5) * 130
    const z = -18 - hash(i, 6.6) * 24
    dummy.position.set(x, coastHeight(x, z) + 0.12, z)
    dummy.rotation.set((hash(i, 1.8) - 0.5) * 0.25, hash(i, 2.7) * 6, (hash(i, 4.1) - 0.5) * 0.2)
    const s = 0.55 + hash(i, 9.2) * 0.7
    dummy.scale.set(s, s * (0.7 + hash(i, 5.5) * 0.5), s)
    dummy.updateMatrix()
    tufts.setMatrixAt(i, dummy.matrix)
  }
  tufts.castShadow = true
  tufts.receiveShadow = true
  tufts.instanceMatrix.needsUpdate = true
  coast.add(tufts)

  const pebbleGeo = new DodecahedronGeometry(0.16, 0)
  const pebbleMat = new MeshStandardMaterial({ color: 0x8d7b62, roughness: 0.78, metalness: 0.03 })
  const pebbles = new InstancedMesh(pebbleGeo, pebbleMat, 420)
  for (let i = 0; i < 420; i += 1) {
    const x = (hash(i, 2.2) - 0.5) * 140
    const z = -7.2 - hash(i, 7.1) * 18
    dummy.position.set(x, coastHeight(x, z) + 0.04, z)
    dummy.rotation.set(hash(i, 1.1) * 2, hash(i, 4.4) * 3, hash(i, 5.5))
    const s = 0.28 + hash(i, 8.8) * 1.15
    dummy.scale.set(s, s * 0.48, s * 0.86)
    dummy.updateMatrix()
    pebbles.setMatrixAt(i, dummy.matrix)
  }
  pebbles.castShadow = true
  pebbles.receiveShadow = true
  pebbles.instanceMatrix.needsUpdate = true
  coast.add(pebbles)

  return coast
}
