import {
  Bone,
  BufferGeometry,
  Color,
  ConeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Quaternion,
  Vector3,
} from 'three'
import { PRONE_LIMBS, STAND_LIMBS, buildBody } from './surferBody'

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

/** A lofted shortboard: pointed nose, squash tail, thin rails, rocker, painted deck. */
function shortboard() {
  const along = 90
  const around = 36
  const position: number[] = []
  const color: number[] = []
  const indices: number[] = []
  const paint = new Color()
  for (let i = 0; i <= along; i += 1) {
    const t = i / along
    const z = -1.06 + t * 2.18
    const ends = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 0.92) / 1.08, 2.2)), 0.85)
    const half = 0.275 * (i === along ? 0 : ends)
    const thick = 0.034 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 3)))
    const rocker = z * z * 0.058 + Math.max(0, z - 0.58) * 0.14
    for (let j = 0; j <= around; j += 1) {
      const angle = (j / around) * Math.PI * 2
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const x = Math.sign(cos) * Math.pow(Math.abs(cos), 0.7) * half
      const y = Math.sign(sin) * Math.pow(Math.abs(sin), 0.55) * thick + 0.056 + rocker
      position.push(x, y, z)
      const u = half > 0 ? Math.abs(x) / half : 1
      const pad = sin > 0.3 && z < -0.45 && z > -0.95 && u < 0.72
      const stripe = sin > 0 && Math.abs(x) < 0.007
      const band = sin > 0 && u > 0.7 && u < 0.86
      paint.set(pad ? 0x15191d : stripe ? 0x6b4a26 : band ? 0x1b7f8a : u > 0.86 ? 0xd9c9a4 : 0xe9e6dc)
      color.push(paint.r, paint.g, paint.b)
    }
  }
  const row = around + 1
  for (let i = 0; i < along; i += 1) {
    for (let j = 0; j < around; j += 1) {
      const a = i * row + j
      const b = a + 1
      const c = a + row
      indices.push(a, b, c, b, c + 1, c)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function buildSurferRig(): SurferRig {
  const root = new Group()
  const prone = new Group()
  const stand = new Group()
  const arms: Object3D[] = []

  const deck = new MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.3,
    metalness: 0,
    clearcoat: 0.7,
    clearcoatRoughness: 0.12,
  })
  const finMat = new MeshStandardMaterial({ color: 0x0c1c22, roughness: 0.2, metalness: 0.16, envMapIntensity: 0.55 })
  const body = new MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.52,
    metalness: 0,
    sheen: 0.25,
    sheenRoughness: 0.45,
    sheenColor: 0x9fb4c4,
    envMapIntensity: 0.9,
  })

  const board = new Mesh(shortboard(), deck)
  board.castShadow = true
  board.receiveShadow = true
  root.add(board)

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
  const proneSpine = addBone(proneRoot, 'proneSpine', 0, 0.2, 0.02, proneBones)
  const proneHead = addBone(proneSpine, 'proneHead', 0, 0.05, 0.42, proneBones)
  const proneArmL = addBone(proneSpine, 'proneArmL', -0.2, 0.02, 0.28, proneBones)
  const proneForeL = addBone(proneArmL, 'proneForeL', 0, -0.3, 0, proneBones)
  const proneArmR = addBone(proneSpine, 'proneArmR', 0.2, 0.02, 0.28, proneBones)
  const proneForeR = addBone(proneArmR, 'proneForeR', 0, -0.3, 0, proneBones)
  // Bind with limbs spread so arms and legs do not fuse into the body; posing replaces these.
  proneArmL.rotation.set(-0.3, 0, -0.75)
  proneArmR.rotation.set(-0.3, 0, 0.75)
  prone.add(proneRoot)
  prone.updateWorldMatrix(true, true)
  const proneBody = buildBody(proneBones, proneRoot, PRONE_LIMBS, body)
  prone.add(proneBody)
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
  const armL = addBone(chest, 'armL', -0.215, 0.13, 0.02, bones)
  const foreL = addBone(armL, 'foreL', 0, -0.34, 0, bones)
  const armR = addBone(chest, 'armR', 0.215, 0.13, 0.02, bones)
  const foreR = addBone(armR, 'foreR', 0, -0.34, 0, bones)

  hips.position.set(0, 1.08, 0.02)
  armL.rotation.z = -0.75
  armR.rotation.z = 0.75
  thighL.rotation.z = -0.07
  thighR.rotation.z = 0.07
  stand.add(hips)
  stand.updateWorldMatrix(true, true)
  stand.add(buildBody(bones, hips, STAND_LIMBS, body))
  stand.visible = false
  root.add(stand)

  const eyeGeo = new SphereGeometry(0.0085, 8, 6)
  const eyeMat = new MeshStandardMaterial({ color: 0x14100d, roughness: 0.25 })
  for (const [bone, y, z] of [[head, 0.052, 0.099], [proneHead, 0.092, 0.142]] as const) {
    for (const side of [-0.031, 0.031]) {
      const eye = new Mesh(eyeGeo, eyeMat)
      eye.position.set(side, y, z)
      bone.add(eye)
    }
  }

  const footTarget = new Vector3()
  const hipWorld = new Vector3()
  const kneeWorld = new Vector3()

  const solveLeg = (thigh: Bone, shin: Bone, foot: Bone, side: number) => {
    root.updateWorldMatrix(true, true)
    thigh.getWorldPosition(hipWorld)
    const deckY = 0.135
    footTarget.set(side * 0.11, deckY, side > 0 ? 0.24 : -0.36)
    root.localToWorld(footTarget)
    const thighLen = 0.46
    const shinLen = 0.44
    const toTarget = footTarget.clone().sub(hipWorld)
    const dist = Math.min(thighLen + shinLen - 0.02, Math.max(0.12, toTarget.length()))
    const dir = toTarget.normalize()
    const bend = new Vector3(side * 0.18, 0.15, 0.9).normalize().applyQuaternion(root.getWorldQuaternion(new Quaternion()))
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
    armL.rotation.set(-0.55 - crouch * 0.06, 0.15, -1.05 + state.carve * 0.08)
    foreL.rotation.set(-0.35, 0.05, -0.18)
    armR.rotation.set(-0.48 - crouch * 0.05, -0.12, 1.02 + state.carve * 0.08)
    foreR.rotation.set(-0.32, -0.04, 0.16)

    if (state.diving) {
      prone.rotation.x = 0.42
      proneArmL.rotation.set(-2.6, 0, -0.2)
      proneArmR.rotation.set(-2.6, 0, 0.2)
      proneForeL.rotation.x = 0
      proneForeR.rotation.x = 0
    } else {
      prone.rotation.x = 0.02
      // Alternating crawl: one arm reaches ahead while the other pulls past the rail.
      proneArmL.rotation.set(-0.55 + state.stroke * 1.15, 0, -0.5)
      proneArmR.rotation.set(-0.55 - state.stroke * 1.15, 0, 0.5)
      proneForeL.rotation.x = -0.35 - Math.max(0, -state.stroke) * 0.4
      proneForeR.rotation.x = -0.35 - Math.max(0, state.stroke) * 0.4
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
