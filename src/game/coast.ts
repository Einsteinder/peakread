import {
  BufferAttribute,
  CanvasTexture,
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
        const grit = hash(x * 0.37, y * 0.41)
        const i = (y * size + x) * 4
        image.data[i] = 168 + n * 42 + grit * 18
        image.data[i + 1] = 142 + n * 32 + grit * 12
        image.data[i + 2] = 98 + n * 22 + grit * 8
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
        const shade = 118 + n * 52 - crack * 28
        image.data[i] = shade + 16
        image.data[i + 1] = shade + 8
        image.data[i + 2] = shade - 4
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  })
  albedo.repeat.set(3, 3)
  return albedo
}

function coastHeight(x: number, z: number) {
  const shore = MathUtils.clamp((-z - 6) / 10, 0, 1)
  const inland = MathUtils.clamp((-z - 14) / 48, 0, 1)
  const dune = fbm(x * 0.028, z * 0.034) * 4.6 + fbm(x * 0.09, z * 0.08) * 1.3
  const ripple = Math.sin(x * 0.42 + z * 0.18) * 0.08 * shore
  const cliff = Math.max(0, -z - 46) * 0.07
  return -1.35 + shore * 1.55 + inland * 1.1 + dune * inland * 0.9 + ripple + cliff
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
    colors[i * 3] = 0.38 - rock * 0.12
    colors[i * 3 + 1] = 0.34 - rock * 0.1
    colors[i * 3 + 2] = 0.28 - rock * 0.08
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mesh = new Mesh(
    geo,
    new MeshStandardMaterial({
      map: rockMaps(),
      vertexColors: true,
      color: 0x9a8d7c,
      roughness: 0.88,
      metalness: 0.03,
      envMapIntensity: 0.42,
    }),
  )
  mesh.position.set(x, -0.6, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function sculptRock(radius: number, seed: number) {
  const geo = new IcosahedronGeometry(radius, 3)
  const pos = geo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const n = fbm(x * 0.7 + seed, z * 0.7 - seed) * 0.38 + fbm(y * 1.4 + seed, x * 1.1) * 0.16
    const layer = Math.sin(y * 3.2 + seed) * 0.08
    const scale = 1 + n + layer
    pos.setXYZ(i, x * scale * 1.15, y * scale * 0.72, z * scale)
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
    colors[i * 3] = MathUtils.lerp(0.78 - wet * 0.28, 0.42, rockMix)
    colors[i * 3 + 1] = MathUtils.lerp(0.66 - wet * 0.24, 0.4, rockMix)
    colors[i * 3 + 2] = MathUtils.lerp(0.46 - wet * 0.16, 0.34, rockMix)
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

  const wet = new Mesh(
    new PlaneGeometry(280, 18, 40, 6),
    new MeshStandardMaterial({
      color: 0x6a5840,
      roughness: 0.22,
      metalness: 0.06,
      envMapIntensity: 0.9,
    }),
  )
  wet.rotation.x = -Math.PI / 2
  wet.position.set(0, coastHeight(0, -9.4) + 0.03, -9.4)
  wet.receiveShadow = true
  coast.add(wet)
  coast.add(headland(-118, -22, 34, 18))
  coast.add(headland(-132, 8, 28, 14))
  coast.add(headland(122, -20, 36, 19))
  coast.add(headland(138, 10, 28, 15))

  const rockMat = new MeshStandardMaterial({
    map: rockMaps(),
    color: 0xd2c2aa,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.45,
  })
  const placements: Array<[number, number, number, number]> = [
    [-28, 0.7, -11, 1.7],
    [-34, 1.1, -16, 2.3],
    [-42, 1.4, -8, 2.8],
    [-54, 1.8, -14, 3.2],
    [-62, 2.4, -20, 3.8],
    [-74, 3.2, -12, 4.6],
    [26, 0.8, -12, 1.9],
    [36, 1.3, -18, 2.6],
    [48, 1.9, -10, 3.4],
    [62, 2.8, -16, 4.2],
    [78, 3.6, -22, 5.0],
  ]
  placements.forEach(([x, y, z, r], index) => {
    const mesh = new Mesh(sculptRock(r, index * 1.7), rockMat)
    mesh.position.set(x, y, z)
    mesh.rotation.set(0.15, index * 0.7, 0.08)
    mesh.castShadow = true
    mesh.receiveShadow = true
    coast.add(mesh)
  })

  const pebbleGeo = new DodecahedronGeometry(0.16, 0)
  const pebbleMat = new MeshStandardMaterial({ color: 0x8d7b62, roughness: 0.78, metalness: 0.03 })
  const pebbles = new InstancedMesh(pebbleGeo, pebbleMat, 180)
  const dummy = new Object3D()
  for (let i = 0; i < 180; i += 1) {
    const x = (hash(i, 2.2) - 0.5) * 120
    const z = -8 - hash(i, 7.1) * 14
    dummy.position.set(x, coastHeight(x, z) + 0.05, z)
    dummy.rotation.set(hash(i, 1.1) * 2, hash(i, 4.4) * 3, hash(i, 5.5))
    const s = 0.45 + hash(i, 8.8) * 1.3
    dummy.scale.set(s, s * 0.55, s * 0.9)
    dummy.updateMatrix()
    pebbles.setMatrixAt(i, dummy.matrix)
  }
  pebbles.castShadow = true
  pebbles.receiveShadow = true
  pebbles.instanceMatrix.needsUpdate = true
  coast.add(pebbles)

  return coast
}
