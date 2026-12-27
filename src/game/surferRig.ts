import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  Shape,
  ShapeGeometry,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Uint16BufferAttribute,
  Vector2,
  Vector3,
} from 'three'

export type SurferPose = {
  riding: boolean
  diving: boolean
  pumping: number
  popup: number
  carve: number
  stroke: number
  time: number
}

export type SurferRig = {
  root: Group
  prone: Group
  stand: Group
  arms: Object3D[]
  board: Mesh
  pose: (pose: SurferPose) => void
  plantFeet: () => void
}

type Built = { geometry: BufferGeometry; boneIndex: number }

function suitMaps() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const image = ctx.createImageData(128, 128)
    for (let y = 0; y < 128; y += 1) {
      for (let x = 0; x < 128; x += 1) {
        const seam = Math.abs(((x + y * 0.15) % 28) - 14) < 1.1 ? 22 : 0
        const wet = 70 + ((x * 13 + y * 7) % 19)
        const i = (y * 128 + x) * 4
        image.data[i] = wet + seam
        image.data[i + 1] = wet + seam
        image.data[i + 2] = wet + seam
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  }
  const rough = new CanvasTexture(canvas)
  rough.colorSpace = NoColorSpace
  rough.needsUpdate = true
  return rough
}

function mesh(geo: BufferGeometry, mat: MeshStandardMaterial | MeshPhysicalMaterial, x = 0, y = 0, z = 0) {
  const item = new Mesh(geo, mat)
  item.position.set(x, y, z)
  item.castShadow = true
  item.receiveShadow = true
  return item
}

function addBone(parent: Object3D, name: string, x: number, y: number, z: number, bones: Bone[]) {
  const bone = new Bone()
  bone.name = name
  bone.position.set(x, y, z)
  parent.add(bone)
  bones.push(bone)
  return bone
}

function tube(
  boneIndex: number,
  radiusTop: number,
  radiusBot: number,
  length: number,
  y0: number,
  radial = 14,
  rings = 8,
): Built {
  const geo = new CylinderGeometry(radiusTop, radiusBot, length, radial, rings, false)
  geo.translate(0, y0 - length * 0.5, 0)
  return { geometry: geo, boneIndex }
}

function ball(boneIndex: number, radius: number, sx: number, sy: number, sz: number, y: number, z = 0): Built {
  const geo = new SphereGeometry(radius, 18, 14)
  geo.scale(sx, sy, sz)
  geo.translate(0, y, z)
  return { geometry: geo, boneIndex }
}

function torso(boneIndex: number): Built {
  const profile = [
    new Vector2(0.02, -0.08),
    new Vector2(0.13, -0.04),
    new Vector2(0.155, 0.06),
    new Vector2(0.15, 0.16),
    new Vector2(0.168, 0.26),
    new Vector2(0.15, 0.34),
    new Vector2(0.08, 0.4),
    new Vector2(0.02, 0.42),
  ]
  const geo = new LatheGeometry(profile, 18)
  geo.scale(1.05, 1, 0.78)
  return { geometry: geo, boneIndex }
}

function mergeSkinned(parts: Built[]) {
  let vertCount = 0
  for (const part of parts) vertCount += part.geometry.getAttribute('position').count
  const position = new Float32Array(vertCount * 3)
  const normal = new Float32Array(vertCount * 3)
  const uv = new Float32Array(vertCount * 2)
  const skinIndex = new Uint16Array(vertCount * 4)
  const skinWeight = new Float32Array(vertCount * 4)
  const indices: number[] = []
  let vOffset = 0
  for (const part of parts) {
    const pos = part.geometry.getAttribute('position')
    const nrm = part.geometry.getAttribute('normal')
    const tex = part.geometry.getAttribute('uv')
    for (let i = 0; i < pos.count; i += 1) {
      position[(vOffset + i) * 3] = pos.getX(i)
      position[(vOffset + i) * 3 + 1] = pos.getY(i)
      position[(vOffset + i) * 3 + 2] = pos.getZ(i)
      normal[(vOffset + i) * 3] = nrm.getX(i)
      normal[(vOffset + i) * 3 + 1] = nrm.getY(i)
      normal[(vOffset + i) * 3 + 2] = nrm.getZ(i)
      uv[(vOffset + i) * 2] = tex ? tex.getX(i) : 0
      uv[(vOffset + i) * 2 + 1] = tex ? tex.getY(i) : 0
      skinIndex[(vOffset + i) * 4] = part.boneIndex
      skinWeight[(vOffset + i) * 4] = 1
    }
    if (part.geometry.index) {
      for (let i = 0; i < part.geometry.index.count; i += 1) indices.push(part.geometry.index.getX(i) + vOffset)
    } else {
      for (let i = 0; i < pos.count; i += 1) indices.push(i + vOffset)
    }
    vOffset += pos.count
    part.geometry.dispose()
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('normal', new BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(skinIndex, 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function bakeParts(parts: Built[], bones: Bone[]) {
  for (const part of parts) {
    const bone = bones[part.boneIndex]
    bone.updateWorldMatrix(true, false)
    part.geometry.applyMatrix4(bone.matrixWorld)
  }
}

function bindParts(parts: Built[], bones: Bone[], material: MeshPhysicalMaterial, rootBone: Bone) {
  const geometry = mergeSkinned(parts)
  const meshBody = new SkinnedMesh(geometry, material)
  meshBody.castShadow = true
  meshBody.receiveShadow = true
  meshBody.frustumCulled = false
  const skeleton = new Skeleton(bones)
  meshBody.add(rootBone)
  meshBody.bind(skeleton)
  return meshBody
}

export function buildSurferRig(): SurferRig {
  const root = new Group()
  const prone = new Group()
  const stand = new Group()
  const arms: Object3D[] = []

  const rough = suitMaps()
  const deck = new MeshPhysicalMaterial({
    color: 0xf3eee2,
    roughness: 0.18,
    metalness: 0.02,
    clearcoat: 0.78,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.1,
  })
  const wax = new MeshStandardMaterial({ color: 0xe4d7bc, roughness: 0.82, metalness: 0.0, envMapIntensity: 0.22 })
  const rail = new MeshStandardMaterial({ color: 0xc4ae84, roughness: 0.3, metalness: 0.04, envMapIntensity: 0.7 })
  const stringer = new MeshStandardMaterial({ color: 0x7a5428, roughness: 0.4, metalness: 0.02 })
  const pad = new MeshStandardMaterial({ color: 0x10181c, roughness: 0.86, envMapIntensity: 0.18 })
  const finMat = new MeshStandardMaterial({ color: 0x0c1c22, roughness: 0.2, metalness: 0.16, envMapIntensity: 0.55 })
  const skin = new MeshPhysicalMaterial({
    color: 0xc48a62,
    roughness: 0.46,
    metalness: 0.0,
    sheen: 0.18,
    sheenColor: 0xffe0c8,
  })
  const suit = new MeshPhysicalMaterial({
    color: 0x1d4a54,
    roughness: 0.38,
    roughnessMap: rough,
    metalness: 0.02,
    sheen: 0.85,
    sheenRoughness: 0.28,
    sheenColor: 0x8fb0ae,
    envMapIntensity: 1.15,
  })
  const hair = new MeshStandardMaterial({ color: 0x1a120c, roughness: 0.68 })

  const boardShape = new Shape()
  boardShape.moveTo(0, 1.14)
  boardShape.bezierCurveTo(0.1, 1.04, 0.26, 0.66, 0.285, 0.12)
  boardShape.bezierCurveTo(0.29, -0.36, 0.22, -0.82, 0.1, -1.04)
  boardShape.quadraticCurveTo(0, -1.16, -0.1, -1.04)
  boardShape.bezierCurveTo(-0.22, -0.82, -0.29, -0.36, -0.285, 0.12)
  boardShape.bezierCurveTo(-0.26, 0.66, -0.1, 1.04, 0, 1.14)
  const boardGeo = new ExtrudeGeometry(boardShape, {
    depth: 0.056,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.022,
    bevelSegments: 6,
    curveSegments: 28,
  })
  boardGeo.rotateX(-Math.PI / 2)
  const pos = boardGeo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const rocker = z * z * 0.058 + Math.max(0, z - 0.58) * 0.07
    const railDrop = Math.max(0, Math.abs(x) - 0.16) * 0.2
    pos.setY(i, pos.getY(i) + rocker - railDrop)
  }
  boardGeo.computeVertexNormals()
  const board = new Mesh(boardGeo, deck)
  board.position.y = 0.03
  board.castShadow = true
  board.receiveShadow = true
  root.add(board)

  const railMesh = new Mesh(boardGeo.clone(), rail)
  railMesh.scale.set(1.03, 0.4, 1.012)
  railMesh.position.y = 0.004
  railMesh.castShadow = true
  root.add(railMesh)

  const deckGeo = new ShapeGeometry(boardShape.clone(), 32)
  deckGeo.rotateX(-Math.PI / 2)
  const deckPos = deckGeo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < deckPos.count; i += 1) {
    const z = deckPos.getZ(i)
    deckPos.setY(i, z * z * 0.058 + Math.max(0, z - 0.58) * 0.07)
  }
  deckGeo.computeVertexNormals()
  const deckMesh = new Mesh(deckGeo, wax)
  deckMesh.position.y = 0.088
  deckMesh.receiveShadow = true
  root.add(deckMesh)
  root.add(mesh(new CylinderGeometry(0.009, 0.009, 2.06, 6), stringer, 0, 0.092, 0.0))
  root.children[root.children.length - 1].rotation.x = Math.PI / 2
  root.add(mesh(new CylinderGeometry(0.135, 0.135, 0.48, 12), pad, 0, 0.102, -0.36))
  root.children[root.children.length - 1].rotation.x = Math.PI / 2
  root.children[root.children.length - 1].scale.set(1, 1, 0.08)

  for (const [x, z, s] of [
    [0, -0.84, 1],
    [-0.115, -0.68, 0.84],
    [0.115, -0.68, 0.84],
  ] as const) {
    const fin = mesh(new ConeGeometry(0.03 * s, 0.19 * s, 8), finMat, x, -0.05, z)
    fin.rotation.x = Math.PI
    fin.scale.z = 1.45
    root.add(fin)
  }

  const proneBones: Bone[] = []
  const proneRoot = new Bone()
  proneRoot.name = 'proneRoot'
  proneBones.push(proneRoot)
  const proneSpine = addBone(proneRoot, 'proneSpine', 0, 0.18, 0.02, proneBones)
  const proneHead = addBone(proneSpine, 'proneHead', 0, 0.06, 0.5, proneBones)
  const proneArmL = addBone(proneSpine, 'proneArmL', -0.2, 0.0, 0.26, proneBones)
  const proneArmR = addBone(proneSpine, 'proneArmR', 0.2, 0.0, 0.26, proneBones)
  const proneParts: Built[] = [
    ball(0, 0.12, 1.05, 0.48, 1.55, 0.12, -0.22),
    tube(1, 0.11, 0.13, 0.7, 0.02, 16, 8),
    ball(1, 0.13, 1.05, 0.48, 1.15, 0.0, 0.34),
    ball(2, 0.095, 0.88, 1.05, 1.0, 0.05, 0.1),
    tube(3, 0.038, 0.032, 0.42, -0.02, 12, 6),
    tube(4, 0.038, 0.032, 0.42, -0.02, 12, 6),
    ball(3, 0.032, 0.7, 1.15, 0.55, -0.42, 0.02),
    ball(4, 0.032, 0.7, 1.15, 0.55, -0.42, 0.02),
    tube(0, 0.05, 0.04, 0.5, -0.02, 12, 5),
    tube(0, 0.05, 0.04, 0.5, -0.02, 12, 5),
  ]
  proneParts[1].geometry.rotateX(Math.PI / 2)
  proneParts[4].geometry.rotateX(1.15)
  proneParts[5].geometry.rotateX(1.15)
  proneParts[8].geometry.rotateX(Math.PI / 2)
  proneParts[8].geometry.translate(-0.07, 0.12, -0.42)
  proneParts[9].geometry.rotateX(Math.PI / 2)
  proneParts[9].geometry.translate(0.07, 0.12, -0.42)
  prone.add(proneRoot)
  prone.updateWorldMatrix(true, true)
  bakeParts(proneParts, proneBones)
  const proneBody = bindParts(proneParts, proneBones, suit, proneRoot)
  const proneSkinHead = new Mesh(new SphereGeometry(0.092, 18, 14), skin)
  proneSkinHead.position.set(0, 0.34, 0.78)
  proneSkinHead.scale.set(0.9, 1.08, 1.02)
  proneSkinHead.castShadow = true
  const proneHair = new Mesh(new SphereGeometry(0.1, 14, 10), hair)
  proneHair.scale.set(1.02, 0.52, 1.04)
  proneHair.position.set(0, 0.4, 0.74)
  proneHair.castShadow = true
  prone.add(proneBody, proneSkinHead, proneHair)
  arms.push(proneArmL, proneArmR)
  root.add(prone)

  const bones: Bone[] = []
  const hips = new Bone()
  hips.name = 'hips'
  bones.push(hips)
  const spine = addBone(hips, 'spine', 0, 0.12, 0, bones)
  const chest = addBone(spine, 'chest', 0, 0.2, 0.01, bones)
  const neck = addBone(chest, 'neck', 0, 0.18, 0.02, bones)
  const head = addBone(neck, 'head', 0, 0.1, 0.01, bones)
  const thighL = addBone(hips, 'thighL', -0.12, -0.02, 0.02, bones)
  const shinL = addBone(thighL, 'shinL', 0, -0.46, 0, bones)
  const footL = addBone(shinL, 'footL', 0, -0.44, 0.02, bones)
  const thighR = addBone(hips, 'thighR', 0.12, -0.02, -0.01, bones)
  const shinR = addBone(thighR, 'shinR', 0, -0.46, 0, bones)
  const footR = addBone(shinR, 'footR', 0, -0.44, 0.02, bones)
  const armL = addBone(chest, 'armL', -0.24, 0.13, 0.02, bones)
  const foreL = addBone(armL, 'foreL', 0, -0.34, 0, bones)
  const armR = addBone(chest, 'armR', 0.24, 0.13, 0.02, bones)
  const foreR = addBone(armR, 'foreR', 0, -0.34, 0, bones)

  const index = (bone: Bone) => bones.indexOf(bone)
  const parts: Built[] = [
    ball(index(hips), 0.125, 1.35, 0.7, 0.9, 0.02),
    torso(index(spine)),
    ball(index(chest), 0.155, 1.35, 0.72, 0.78, 0.04, 0.02),
    ball(index(chest), 0.07, 1.1, 0.8, 0.8, 0.1, 0.0),
    tube(index(neck), 0.042, 0.05, 0.1, 0.06, 12, 4),
    ball(index(head), 0.1, 0.9, 1.08, 0.98, 0.03, 0.02),
    tube(index(thighL), 0.068, 0.054, 0.44, -0.02, 14, 6),
    ball(index(shinL), 0.052, 1, 0.85, 1, 0.0),
    tube(index(shinL), 0.05, 0.04, 0.42, -0.02, 14, 6),
    ball(index(footL), 0.046, 0.72, 0.4, 1.85, -0.01, 0.06),
    tube(index(thighR), 0.068, 0.054, 0.44, -0.02, 14, 6),
    ball(index(shinR), 0.052, 1, 0.85, 1, 0.0),
    tube(index(shinR), 0.05, 0.04, 0.42, -0.02, 14, 6),
    ball(index(footR), 0.046, 0.72, 0.4, 1.85, -0.01, 0.06),
    ball(index(armL), 0.058, 1.05, 0.9, 0.9, 0.0),
    tube(index(armL), 0.048, 0.04, 0.32, -0.02, 12, 5),
    tube(index(foreL), 0.038, 0.032, 0.3, -0.02, 12, 5),
    ball(index(foreL), 0.034, 0.72, 1.2, 0.55, -0.32, 0.02),
    ball(index(armR), 0.058, 1.05, 0.9, 0.9, 0.0),
    tube(index(armR), 0.048, 0.04, 0.32, -0.02, 12, 5),
    tube(index(foreR), 0.038, 0.032, 0.3, -0.02, 12, 5),
    ball(index(foreR), 0.034, 0.72, 1.2, 0.55, -0.32, 0.02),
  ]
  const face = new Mesh(new SphereGeometry(0.096, 20, 16), skin)
  face.scale.set(0.9, 1.08, 1.0)
  face.castShadow = true
  head.add(face)
  face.position.set(0, 0.035, 0.02)
  const hairCap = new Mesh(new SphereGeometry(0.1, 16, 12), hair)
  hairCap.scale.set(1.02, 0.52, 1.04)
  hairCap.position.set(0, 0.1, -0.012)
  hairCap.castShadow = true
  head.add(hairCap)

  hips.position.set(0, 1.08, 0.02)
  stand.add(hips)
  stand.updateWorldMatrix(true, true)
  bakeParts(parts, bones)
  const body = bindParts(parts, bones, suit, hips)
  stand.add(body)
  stand.visible = false
  root.add(stand)

  const footTarget = new Vector3()
  const hipWorld = new Vector3()
  const kneeWorld = new Vector3()

  const solveLeg = (thigh: Bone, shin: Bone, foot: Bone, side: number) => {
    root.updateWorldMatrix(true, true)
    thigh.getWorldPosition(hipWorld)
    const deckY = 0.1
    footTarget.set(side * 0.11, deckY, side > 0 ? 0.16 : -0.22)
    root.localToWorld(footTarget)
    const thighLen = 0.46
    const shinLen = 0.44
    const toTarget = footTarget.clone().sub(hipWorld)
    const dist = Math.min(thighLen + shinLen - 0.02, Math.max(0.12, toTarget.length()))
    const dir = toTarget.normalize()
    const bend = new Vector3(side * 0.18, 0.15, 0.9).normalize()
    const along = (thighLen * thighLen - shinLen * shinLen + dist * dist) / (2 * dist)
    const height = Math.sqrt(Math.max(0, thighLen * thighLen - along * along))
    kneeWorld.copy(hipWorld).addScaledVector(dir, along).addScaledVector(bend, height)
    const thighDir = kneeWorld.clone().sub(hipWorld).normalize()
    const shinDir = footTarget.clone().sub(kneeWorld).normalize()
    thigh.quaternion.setFromUnitVectors(
      new Vector3(0, -1, 0),
      thigh.parent!.worldToLocal(hipWorld.clone().add(thighDir)).sub(thigh.position).normalize(),
    )
    shin.quaternion.setFromUnitVectors(
      new Vector3(0, -1, 0),
      shin.parent!.worldToLocal(kneeWorld.clone().add(shinDir)).sub(shin.position).normalize(),
    )
    foot.rotation.set(0.12, 0, 0)
  }

  const pose = (state: SurferPose) => {
    const crouch = state.riding ? 0.42 + state.pumping * 0.14 + Math.abs(state.carve) * 0.08 : 0
    hips.position.y = state.riding ? 0.78 - crouch * 0.06 - (1 - state.popup) * 0.05 : 1.08
    hips.rotation.z = state.carve * 0.18
    hips.rotation.y = state.carve * 0.12
    spine.rotation.x = 0.22 + crouch * 0.12
    chest.rotation.x = 0.1 + crouch * 0.05
    chest.rotation.z = -state.carve * 0.14
    chest.rotation.y = state.carve * 0.16
    neck.rotation.x = -0.12
    head.rotation.x = -0.08
    head.rotation.y = state.carve * 0.12
    armL.rotation.set(-0.55 - crouch * 0.06, 0.15, 1.05 + state.carve * 0.08)
    foreL.rotation.set(-0.35, 0.05, 0.18)
    armR.rotation.set(-0.48 - crouch * 0.05, -0.12, -1.02 + state.carve * 0.08)
    foreR.rotation.set(-0.32, -0.04, -0.16)

    if (state.diving) prone.rotation.x = 0.42
    else {
      prone.rotation.x = 0.02
      proneArmL.rotation.x = 1.05 + state.stroke * 0.7
      proneArmR.rotation.x = 1.05 - state.stroke * 0.7
      proneArmL.rotation.z = -0.42
      proneArmR.rotation.z = 0.42
    }
    proneHead.rotation.x = -0.35
  }

  const plantFeet = () => {
    if (!stand.visible) {
      stand.position.y = 0
      return
    }
    solveLeg(thighL, shinL, footL, -1)
    solveLeg(thighR, shinR, footR, 1)
    stand.position.y = 0
  }

  return { root, prone, stand, arms, board, pose, plantFeet }
}
