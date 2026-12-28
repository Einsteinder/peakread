import {
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  DodecahedronGeometry,
  Group,
  InstancedMesh,
  LOD,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
  type MeshStandardMaterialParameters,
} from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { loadMap } from './look'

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

function coastHeight(x: number, z: number) {
  const shore = MathUtils.clamp((-z - 6) / 16, 0, 1)
  const inland = MathUtils.clamp((-z - 18) / 48, 0, 1)
    const dune = fbm(x * 0.018, z * 0.024) * 3.6 + fbm(x * 0.06, z * 0.055) * 1.4
  const ripple = Math.sin(x * 0.62 + z * 0.24) * 0.18 * shore + Math.sin(x * 1.6 - z * 0.45) * 0.06 * shore
  const cliff = Math.max(0, -z - 42) * 0.08
  return -1.2 + shore * 0.85 + inland * 1.15 + dune * (0.16 + inland * 0.72) + ripple + cliff
}

function noise3(x: number, y: number, z: number) {
  const iy = Math.floor(y)
  const fy = y - iy
  const uy = fy * fy * (3 - 2 * fy)
  return MathUtils.lerp(noise(x + iy * 37.2, z + iy * 17.7), noise(x + (iy + 1) * 37.2, z + (iy + 1) * 17.7), uy)
}

/** Sharp creases, which read as fractured rock where plain noise reads as dough. */
function ridged(x: number, y: number, z: number) {
  let v = 0
  let a = 0.5
  let f = 1
  for (let i = 0; i < 5; i += 1) {
    const n = 1 - Math.abs(noise3(x * f + i * 5.1, y * f, z * f - i * 3.3) * 2 - 1)
    v += a * n * n
    f *= 2.13
    a *= 0.5
  }
  return v
}

/** Photo rock projected from three sides, so cliffs need no UVs and never stretch. */
function rockMaterial(tile: number, greenery: number) {
  const rock = loadMap('cliff_diff', true)
  const rockNormal = loadMap('cliff_nor', false)
  const rockRough = loadMap('cliff_rough', false)
  const material = new MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.9 })
  material.userData.textures = [rock, rockNormal, rockRough]
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uRock: { value: rock },
      uRockNormal: { value: rockNormal },
      uRockRough: { value: rockRough },
      uTile: { value: tile },
      uGreen: { value: greenery },
    })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;')
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
        vec4 triPos = vec4(transformed, 1.0);
        vec3 triNormal = objectNormal;
        #ifdef USE_INSTANCING
          triPos = instanceMatrix * triPos;
          triNormal = mat3(instanceMatrix) * triNormal;
        #endif
        vTriPos = (modelMatrix * triPos).xyz;
        vTriNormal = normalize(mat3(modelMatrix) * triNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uRock;
        uniform sampler2D uRockNormal;
        uniform sampler2D uRockRough;
        uniform float uTile;
        uniform float uGreen;
        varying vec3 vTriPos;
        varying vec3 vTriNormal;
        vec3 triWeights() {
          vec3 w = pow(abs(normalize(vTriNormal)), vec3(5.0));
          return w / (w.x + w.y + w.z);
        }
        vec3 triSample(sampler2D map, float scale) {
          vec3 w = triWeights();
          vec3 p = vTriPos * scale;
          return texture2D(map, p.zy).rgb * w.x + texture2D(map, p.xz).rgb * w.y + texture2D(map, p.xy).rgb * w.z;
        }
        float triPatch() {
          return texture2D(uRock, vTriPos.xz * uTile * 0.23).g * 2.2 + texture2D(uRock, vTriPos.xy * uTile * 0.31).r;
        }
        float greenMask() {
          return uGreen * smoothstep(0.42, 0.72, normalize(vTriNormal).y + (triPatch() - 0.6) * 0.45) * smoothstep(2.0, 5.0, vTriPos.y);
        }
        float wetMask() {
          return 1.0 - smoothstep(0.3, 1.9, vTriPos.y + triPatch() * 0.4);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 albedo = triSample(uRock, uTile) * mix(0.75, 1.25, smoothstep(0.1, 0.7, triPatch() * 0.5));
        vec3 leaf = triSample(uRock, uTile * 2.7);
        vec3 scrub = mix(vec3(0.018, 0.034, 0.010), vec3(0.11, 0.13, 0.042), smoothstep(0.02, 0.35, leaf.g));
        albedo = mix(albedo, scrub, greenMask());
        albedo *= mix(1.0, 0.34, wetMask());
        diffuseColor.rgb *= albedo;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = mix(triSample(uRockRough, uTile).g, 1.0, greenMask());
        roughnessFactor = mix(roughnessFactor, 0.22, wetMask());`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 tw = triWeights();
        vec3 tp = vTriPos * uTile;
        vec3 wn = normalize(vTriNormal);
        vec3 nx = texture2D(uRockNormal, tp.zy).xyz * 2.0 - 1.0;
        vec3 ny = texture2D(uRockNormal, tp.xz).xyz * 2.0 - 1.0;
        vec3 nz = texture2D(uRockNormal, tp.xy).xyz * 2.0 - 1.0;
        vec3 bumped = wn
          + vec3(0.0, nx.y, nx.x) * tw.x * 1.3
          + vec3(ny.x, 0.0, ny.y) * tw.y * 1.3
          + vec3(nz.x, nz.y, 0.0) * tw.z * 1.3;
        normal = normalize((viewMatrix * vec4(normalize(bumped), 0.0)).xyz);`,
      )
  }
  material.customProgramCacheKey = () => 'peakread-rock'
  return material
}

function rockBlob(widthSegments: number, heightSegments: number, shape: (p: Vector3) => void) {
  const sphere = new SphereGeometry(1, widthSegments, heightSegments)
  sphere.deleteAttribute('uv')
  sphere.deleteAttribute('normal')
  const geo = mergeVertices(sphere, 1e-4)
  sphere.dispose()
  const pos = geo.getAttribute('position') as BufferAttribute
  const p = new Vector3()
  for (let i = 0; i < pos.count; i += 1) {
    p.fromBufferAttribute(pos, i)
    shape(p)
    pos.setXYZ(i, p.x, p.y, p.z)
  }
  geo.computeVertexNormals()
  return geo
}

/** A sea cliff: steep broken walls, stepped strata, a rounded scrubby top. */
function headland(x: number, z: number, radius: number, height: number, material: MeshStandardMaterial) {
  const seed = x * 0.13 + z * 0.07
  const geo = rockBlob(150, 90, (p) => {
    const flat = Math.hypot(p.x, p.z)
    const out = Math.pow(flat, 0.45)
    const dirX = flat > 0 ? p.x / flat : 0
    const dirZ = flat > 0 ? p.z / flat : 0
    const lobes = 0.55 + noise3(dirX * 1.7 + seed, p.y * 0.8, dirZ * 1.7) * 0.9
    const up = p.y > 0 ? Math.pow(p.y, 0.55) : p.y * 0.25
    const crown = 0.55 + fbm(dirX * out * 1.9 + seed, dirZ * out * 1.9 - seed) * 0.95
    let px = dirX * out * radius * lobes
    let py = up * height * crown
    let pz = dirZ * out * radius * 0.78 * lobes
    const crag = ridged(px * 0.11 + seed, py * 0.045, pz * 0.11) - 0.5
    const chip = ridged(px * 0.34, py * 0.3 + seed, pz * 0.34) - 0.5
    const ledge = Math.abs(((py * 0.3 + noise3(px * 0.05, 0, pz * 0.05) * 2) % 1) - 0.5) - 0.25
    const push = crag * radius * 0.34 + chip * radius * 0.11 + ledge * radius * 0.07
    px += dirX * push
    pz += dirZ * push
    py += (crag * 0.3 + chip * 0.16) * height * Math.max(0, p.y)
    p.set(px, py, pz)
  })
  const mesh = new Mesh(geo, material)
  mesh.position.set(x, -0.6, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function rockChunk(radius: number, seed: number, detail: number) {
  return rockBlob(detail * 2, detail, (p) => {
    const bump = ridged(p.x * 1.6 + seed, p.y * 1.6, p.z * 1.6 - seed) - 0.5
    const chip = ridged(p.x * 4.2, p.y * 4.2 + seed, p.z * 4.2) - 0.5
    const scale = radius * (1 + bump * 0.75 + chip * 0.22)
    p.set(p.x * scale * 1.3, Math.max(-radius * 0.25, p.y * scale * 0.7 - radius * 0.1), p.z * scale * 1.1)
  })
}

function grassTuft() {
  const blades: BufferGeometry[] = []
  for (let i = 0; i < 26; i += 1) {
    const blade = new ConeGeometry(0.012, 0.3 + hash(i, 1.4) * 0.34, 3, 1)
    blade.translate(0, 0.22, 0)
    blade.rotateZ((hash(i, 2.9) - 0.5) * 1.1)
    blade.rotateY(hash(i, 6.1) * Math.PI * 2)
    blade.translate((hash(i, 3.7) - 0.5) * 0.3, 0, (hash(i, 8.3) - 0.5) * 0.3)
    blades.push(blade)
  }
  const merged = mergeGeometries(blades)
  for (const blade of blades) blade.dispose()
  return merged
}

function sandMaterial(repeatX: number, repeatZ: number, options: MeshStandardMaterialParameters) {
  const map = loadMap('sand_diff', true)
  const normalMap = loadMap('sand_nor', false)
  const roughnessMap = loadMap('sand_rough', false)
  for (const texture of [map, normalMap, roughnessMap]) texture.repeat.set(repeatX, repeatZ)
  return new MeshStandardMaterial({ map, normalMap, roughnessMap, metalness: 0, ...options })
}

export function buildCoast(): Group {
  const coast = new Group()
  const sandGeo = new PlaneGeometry(280, 86, 200, 64)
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
    const patch = 0.82 + fbm(x * 0.09, z * 0.13) * 0.36
    colors[i * 3] = MathUtils.lerp(1.0 - wet * 0.45, 0.3, rockMix) * patch
    colors[i * 3 + 1] = MathUtils.lerp(0.95 - wet * 0.43, 0.34, rockMix) * patch
    colors[i * 3 + 2] = MathUtils.lerp(0.88 - wet * 0.4, 0.18, rockMix) * patch
  }
  sandGeo.setAttribute('color', new BufferAttribute(colors, 3))
  sandGeo.computeVertexNormals()
  const sand = new Mesh(sandGeo, sandMaterial(60, 19, { vertexColors: true, envMapIntensity: 0.7 }))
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
  const wet = new Mesh(wetGeo, sandMaterial(60, 3.4, { color: 0x6b5a48, envMapIntensity: 1.1 }))
  const wetMaterial = wet.material as MeshStandardMaterial
  wetMaterial.roughnessMap?.dispose()
  wetMaterial.roughnessMap = null
  wetMaterial.roughness = 0.14
  wet.receiveShadow = true
  coast.add(wet)
  const cliff = rockMaterial(0.085, 1)
  const headlands: Array<[number, number, number, number]> = [
    [-156, -28, 30, 14],
    [-168, 4, 24, 11],
    [158, -26, 32, 15],
    [172, 6, 24, 12],
    [-92, 86, 34, 26],
    [98, 88, 36, 27],
    [-118, 62, 28, 20],
    [124, 64, 28, 21],
    [-78, 28, 20, 13],
    [84, 30, 20, 14],
    [-78, 70, 18, 16],
    [84, 74, 18, 17],
    [-96, 48, 16, 13],
    [102, 52, 16, 14],
    [-108, -40, 22, 12],
    [116, -42, 24, 13],
  ]
  for (const [x, z, radius, height] of headlands) coast.add(headland(x, z, radius, height, cliff))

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
  const rockMat = rockMaterial(0.32, 0)
  placements.forEach(([x, , z, r], index) => {
    const lod = new LOD()
    const near = new Mesh(rockChunk(r, index * 1.7, 48), rockMat)
    const far = new Mesh(rockChunk(r, index * 1.7, 20), rockMat)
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
  const tuftGeo = grassTuft()
  const tuftMat = new MeshStandardMaterial({ color: 0x7d7a45, roughness: 0.92, metalness: 0 })
  const tufts = new InstancedMesh(tuftGeo, tuftMat, 420)
  for (let i = 0; i < 420; i += 1) {
    const x = (hash(i, 3.3) - 0.5) * 130
    const z = -18 - hash(i, 6.6) * 24
    dummy.position.set(x, coastHeight(x, z) - 0.02, z)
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
  const pebbleMat = rockMaterial(1.4, 0)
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
