import {
  BufferAttribute,
  CanvasTexture,
  ConeGeometry,
  DodecahedronGeometry,
  Group,
  InstancedMesh,
  LOD,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  DoubleSide,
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
  albedo.repeat.set(7, 3.2)
  rough.repeat.set(7, 3.2)
  normal.repeat.set(9, 4)
  return { albedo, rough, normal }
}

function rockNormal() {
  return makeCanvas(256, (ctx, size) => {
    const image = ctx.createImageData(size, size)
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const hL = fbm((x - 1) * 0.08, y * 0.08)
        const hR = fbm((x + 1) * 0.08, y * 0.08)
        const hD = fbm(x * 0.08, (y - 1) * 0.08)
        const hU = fbm(x * 0.08, (y + 1) * 0.08)
        const i = (y * size + x) * 4
        image.data[i] = 128 + (hL - hR) * 180
        image.data[i + 1] = 128 + (hD - hU) * 180
        image.data[i + 2] = 255
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  })
}

function rockMaps() {
  const albedo = makeCanvas(256, (ctx, size) => {
    const image = ctx.createImageData(size, size)
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const n = fbm(x * 0.05, y * 0.05)
        const crack = Math.abs(fbm(x * 0.12, y * 0.12) - 0.5)
        const i = (y * size + x) * 4
        const strata = 0.5 + 0.5 * Math.sin(y * 0.18 + n * 4.0)
        const shade = 108 + n * 62 - crack * 36 + strata * 16
        image.data[i] = shade + 32
        image.data[i + 1] = shade + 12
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
  const shore = MathUtils.clamp((-z - 6) / 16, 0, 1)
  const inland = MathUtils.clamp((-z - 18) / 48, 0, 1)
    const dune = fbm(x * 0.018, z * 0.024) * 3.6 + fbm(x * 0.06, z * 0.055) * 1.4
  const ripple = Math.sin(x * 0.62 + z * 0.24) * 0.18 * shore + Math.sin(x * 1.6 - z * 0.45) * 0.06 * shore
  const cliff = Math.max(0, -z - 42) * 0.08
  return -1.2 + shore * 0.85 + inland * 1.15 + dune * (0.16 + inland * 0.72) + ripple + cliff
}

function headland(x: number, z: number, radius: number, height: number) {
  const geo = new PlaneGeometry(radius * 2.2, radius * 1.7, 64, 40)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.getAttribute('position') as BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i)
    const pz = pos.getZ(i)
    const along = MathUtils.clamp(1 - Math.abs(px) / (radius * 1.05), 0, 1)
    const inland = MathUtils.clamp((pz + radius * 0.55) / (radius * 1.15), 0, 1)
    const face = Math.pow(along, 0.55) * MathUtils.smoothstep(inland, 0.02, 0.28)
    const ridge = fbm(px * 0.08 + x, pz * 0.1 + z) * 12.4 + fbm(px * 0.26 + z, pz * 0.22) * 5.2
    const strata = Math.sin(pz * 0.55 + px * 0.12) * 1.15 + Math.sin(px * 0.38) * 0.7
    const buttress = Math.max(0, Math.sin(px * 0.2 + z * 0.04)) * 2.6 * face
    const cut = Math.abs(fbm(px * 0.18 + z, pz * 0.16) - 0.5) * 3.6 * face
    const notch = Math.max(0, 0.55 - along) * fbm(px * 0.4 + z, pz * 0.3) * 4.2
    const cliff = Math.pow(face, 0.62)
    const y = cliff * (height * (0.42 + inland * 0.7) + ridge + strata + buttress) - cut - notch
    pos.setY(i, Math.max(0, y))
    const rock = MathUtils.clamp(pos.getY(i) / Math.max(1, height), 0, 1)
    colors[i * 3] = 0.62 - rock * 0.12
    colors[i * 3 + 1] = 0.52 - rock * 0.1
    colors[i * 3 + 2] = 0.4 - rock * 0.08
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3))
  const uv = geo.getAttribute('uv') as BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, (pos.getX(i) + x) * 0.035, pos.getY(i) * 0.055)
  }
  uv.needsUpdate = true
  geo.computeVertexNormals()
  const cliffMap = rockMaps()
  cliffMap.repeat.set(1, 1)
  const mesh = new Mesh(
    geo,
    new MeshStandardMaterial({
      map: cliffMap,
      normalMap: rockNormal(),
      vertexColors: true,
      color: 0xfff1dc,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 1.25,
      side: DoubleSide,
    }),
  )
  mesh.position.set(x, -0.4, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function rockChunk(radius: number, seed: number, detail: number) {
  const geo = new SphereGeometry(radius, detail, Math.max(8, Math.floor(detail * 0.7)))
  const pos = geo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const n = fbm(x * 0.55 + seed, z * 0.55 - seed) * 0.42 + fbm(y * 1.6 + seed, x * 1.2) * 0.22
    const strata = Math.sin(y * 4.4 + seed * 1.7) * 0.12 + Math.sin(x * 2.2 + z * 1.1) * 0.06
    const crack = Math.abs(fbm(x * 1.5 + seed, z * 1.4) - 0.5) * 0.16
    const scale = 1 + n + strata - crack
    const shelf = y > radius * 0.05 ? 0.7 : 1
    const yy = y * scale * 0.62 * shelf - radius * 0.18
    pos.setXYZ(i, x * scale * 1.28, Math.max(-radius * 0.22, yy), z * scale * 1.12)
  }
  geo.computeVertexNormals()
  return geo
}

function cliffWall(x: number, z: number, width: number, height: number, seed: number) {
  const geo = new PlaneGeometry(width, height, 28, 18)
  const pos = geo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i)
    const py = pos.getY(i)
    const ridge = fbm(px * 0.12 + seed, py * 0.16 + seed) * 7.4 + fbm(px * 0.38, py * 0.32 + seed) * 2.6
    const strata = Math.sin(py * 1.35 + seed) * 0.85
    const buttress = Math.max(0, Math.sin(px * 0.22 + seed)) * 2.4
    pos.setZ(i, ridge + strata + buttress)
    pos.setY(i, py + height * 0.5)
  }
  geo.computeVertexNormals()
  const mesh = new Mesh(
    geo,
    new MeshStandardMaterial({
      map: rockMaps(),
      color: 0xe2d0b4,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.85,
    }),
  )
  mesh.position.set(x, -0.4, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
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
  coast.add(headland(-156, -28, 30, 14))
  coast.add(headland(-168, 4, 24, 11))
  coast.add(headland(158, -26, 32, 15))
  coast.add(headland(172, 6, 24, 12))
  coast.add(headland(-92, 86, 34, 26))
  coast.add(headland(98, 88, 36, 27))
  coast.add(headland(-118, 62, 28, 20))
  coast.add(headland(124, 64, 28, 21))
  coast.add(headland(-78, 28, 20, 13))
  coast.add(headland(84, 30, 20, 14))
  coast.add(headland(-78, 70, 18, 16))
  coast.add(headland(84, 74, 18, 17))
  coast.add(headland(-96, 48, 16, 13))
  coast.add(headland(102, 52, 16, 14))
  coast.add(cliffWall(-108, -34, 36, 12, 1.2))
  coast.add(cliffWall(116, -36, 38, 13, 2.4))
  coast.children[coast.children.length - 2].rotation.y = 0.42
  coast.children[coast.children.length - 1].rotation.y = -0.38

  const rockMat = new MeshStandardMaterial({
    map: rockMaps(),
    normalMap: rockNormal(),
    color: 0xe6d3b6,
    roughness: 0.86,
    metalness: 0.03,
    envMapIntensity: 1.15,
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
    const lod = new LOD()
    const near = new Mesh(rockChunk(r, index * 1.7, 22), rockMat)
    const far = new Mesh(rockChunk(r, index * 1.7, 10), rockMat)
    near.castShadow = true
    near.receiveShadow = true
    far.castShadow = true
    far.receiveShadow = true
    lod.addLevel(near, 0)
    lod.addLevel(far, 48)
    lod.position.set(x, coastHeight(x, z) + r * 0.12, z)
    lod.rotation.set(0.08, index * 0.7, 0.04)
    coast.add(lod)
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
