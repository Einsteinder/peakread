import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Shape,
  SphereGeometry,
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
}

function mesh(geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0) {
  const item = new Mesh(geo, mat)
  item.position.set(x, y, z)
  item.castShadow = true
  item.receiveShadow = true
  return item
}

function limb(radius: number, length: number, mat: Material) {
  return mesh(new CapsuleGeometry(radius, length, 6, 10), mat)
}

export function buildSurferRig(): SurferRig {
  const root = new Group()
  const prone = new Group()
  const stand = new Group()
  const arms: Object3D[] = []

  const deck = new MeshStandardMaterial({ color: 0xf3e6cc, roughness: 0.28, metalness: 0.05, envMapIntensity: 0.7 })
  const rail = new MeshStandardMaterial({ color: 0xd7c09a, roughness: 0.38, metalness: 0.04 })
  const pad = new MeshStandardMaterial({ color: 0x17282e, roughness: 0.82 })
  const finMat = new MeshStandardMaterial({ color: 0x10262c, roughness: 0.32, metalness: 0.12 })
  const skin = new MeshStandardMaterial({ color: 0xc48962, roughness: 0.48, metalness: 0.02, envMapIntensity: 0.4 })
  const suit = new MeshStandardMaterial({ color: 0x16343c, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.35 })
  const hair = new MeshStandardMaterial({ color: 0x1c120c, roughness: 0.74 })

  const boardShape = new Shape()
  boardShape.moveTo(0, 1.38)
  boardShape.bezierCurveTo(0.14, 1.26, 0.29, 0.82, 0.32, 0.18)
  boardShape.bezierCurveTo(0.325, -0.42, 0.24, -0.98, 0.12, -1.24)
  boardShape.quadraticCurveTo(0, -1.38, -0.12, -1.24)
  boardShape.bezierCurveTo(-0.24, -0.98, -0.325, -0.42, -0.32, 0.18)
  boardShape.bezierCurveTo(-0.29, 0.82, -0.14, 1.26, 0, 1.38)
  const boardGeo = new ExtrudeGeometry(boardShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 5,
    curveSegments: 20,
  })
  boardGeo.rotateX(-Math.PI / 2)
  const pos = boardGeo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const z = pos.getZ(i)
    const rocker = z * z * 0.048 + Math.max(0, z - 0.72) * 0.05
    pos.setY(i, pos.getY(i) + rocker)
  }
  boardGeo.computeVertexNormals()
  const board = new Mesh(boardGeo, deck)
  board.position.y = 0.03
  board.castShadow = true
  board.receiveShadow = true
  root.add(board)

  const railMesh = new Mesh(boardGeo.clone(), rail)
  railMesh.scale.set(1.03, 0.36, 1.014)
  railMesh.position.y = 0.008
  railMesh.castShadow = true
  root.add(railMesh)

  root.add(mesh(new BoxGeometry(0.28, 0.012, 0.48), pad, 0, 0.11, -0.42))

  for (const [x, z, s] of [
    [0, -0.98, 1],
    [-0.12, -0.82, 0.84],
    [0.12, -0.82, 0.84],
  ] as const) {
    const fin = mesh(new ConeGeometry(0.03 * s, 0.2 * s, 7), finMat, x, -0.06, z)
    fin.rotation.x = Math.PI
    fin.scale.z = 1.4
    root.add(fin)
  }

  const proneHips = mesh(new SphereGeometry(0.13, 14, 10), suit, 0, 0.2, -0.08)
  proneHips.scale.set(1.15, 0.7, 0.9)
  prone.add(proneHips)
  const proneTorso = limb(0.13, 0.42, suit)
  proneTorso.rotation.x = Math.PI / 2
  proneTorso.position.set(0, 0.22, 0.16)
  prone.add(proneTorso)
  const proneChest = mesh(new SphereGeometry(0.145, 14, 10), suit, 0, 0.23, 0.34)
  proneChest.scale.set(1.2, 0.7, 0.85)
  prone.add(proneChest)
  const proneNeck = mesh(new CylinderGeometry(0.038, 0.046, 0.07, 8), skin, 0, 0.26, 0.52)
  proneNeck.rotation.x = 1.15
  prone.add(proneNeck)
  const proneHead = mesh(new SphereGeometry(0.11, 16, 12), skin, 0, 0.28, 0.66)
  proneHead.scale.set(0.92, 1.05, 1.08)
  prone.add(proneHead)
  const proneHair = mesh(new SphereGeometry(0.114, 12, 10), hair, 0, 0.33, 0.64)
  proneHair.scale.set(1, 0.62, 1.02)
  prone.add(proneHair)

  for (const side of [-1, 1]) {
    const arm = new Group()
    const upper = limb(0.038, 0.2, skin)
    upper.position.y = -0.12
    arm.add(upper)
    const forearm = limb(0.032, 0.18, skin)
    forearm.position.set(0, -0.32, 0.02)
    arm.add(forearm)
    const hand = mesh(new SphereGeometry(0.034, 8, 6), skin, 0, -0.46, 0.03)
    hand.scale.set(0.8, 1.1, 0.7)
    arm.add(hand)
    arm.position.set(side * 0.2, 0.22, 0.28)
    arm.rotation.z = side * 1.05
    prone.add(arm)
    arms.push(arm)

    const thigh = limb(0.05, 0.2, suit)
    thigh.rotation.x = Math.PI / 2
    thigh.position.set(side * 0.07, 0.16, -0.4)
    prone.add(thigh)
    const shin = limb(0.04, 0.18, suit)
    shin.rotation.x = Math.PI / 2
    shin.position.set(side * 0.08, 0.15, -0.66)
    prone.add(shin)
    const foot = mesh(new BoxGeometry(0.06, 0.03, 0.14), suit, side * 0.08, 0.14, -0.82)
    prone.add(foot)
  }
  root.add(prone)

  const hips = new Group()
  hips.position.set(0, 0.52, 0.02)
  stand.add(hips)
  const pelvis = mesh(new SphereGeometry(0.13, 14, 10), suit)
  pelvis.scale.set(1.2, 0.7, 0.82)
  hips.add(pelvis)

  const spine = new Group()
  spine.position.set(0, 0.08, 0)
  hips.add(spine)
  const torso = limb(0.125, 0.28, suit)
  torso.position.y = 0.2
  spine.add(torso)
  const chest = mesh(new SphereGeometry(0.15, 14, 10), suit, 0, 0.34, 0.02)
  chest.scale.set(1.35, 0.72, 0.78)
  spine.add(chest)
  const neck = mesh(new CylinderGeometry(0.036, 0.044, 0.08, 8), skin, 0, 0.48, 0.03)
  spine.add(neck)
  const head = mesh(new SphereGeometry(0.092, 16, 12), skin, 0, 0.58, 0.04)
  head.scale.set(0.88, 1.05, 1.0)
  spine.add(head)
  const jaw = mesh(new SphereGeometry(0.07, 10, 8), skin, 0, 0.54, 0.1)
  jaw.scale.set(0.9, 0.55, 0.7)
  spine.add(jaw)
  const hairCap = mesh(new SphereGeometry(0.096, 12, 10), hair, 0, 0.63, 0.02)
  hairCap.scale.set(1, 0.62, 1.02)
  spine.add(hairCap)

  const legs: Group[] = []
  const rideArms: Group[] = []
  for (const side of [-1, 1]) {
    const leg = new Group()
    leg.position.set(side * 0.1, -0.02, side * 0.02)
    hips.add(leg)
    const thigh = limb(0.055, 0.18, suit)
    thigh.position.y = -0.14
    leg.add(thigh)
    const shin = new Group()
    shin.position.y = -0.3
    leg.add(shin)
    const calf = limb(0.042, 0.16, suit)
    calf.position.y = -0.12
    shin.add(calf)
    const foot = mesh(new BoxGeometry(0.07, 0.028, 0.16), suit, 0, -0.24, 0.03)
    shin.add(foot)
    legs.push(leg)
    legs.push(shin)

    const arm = new Group()
    arm.position.set(side * 0.22, 0.36, 0.02)
    spine.add(arm)
    const upper = limb(0.036, 0.16, skin)
    upper.position.y = -0.12
    arm.add(upper)
    const forearm = new Group()
    forearm.position.y = -0.26
    arm.add(forearm)
    const lower = limb(0.03, 0.15, skin)
    lower.position.y = -0.1
    forearm.add(lower)
    const hand = mesh(new SphereGeometry(0.03, 8, 6), skin, 0, -0.22, 0.02)
    hand.scale.set(0.75, 1.15, 0.65)
    forearm.add(hand)
    rideArms.push(arm)
    rideArms.push(forearm)
  }

  stand.visible = false
  root.add(stand)
  root.scale.setScalar(1.62)

  const shoulderL = mesh(new SphereGeometry(0.055, 10, 8), suit, -0.2, 0.34, 0.01)
  const shoulderR = mesh(new SphereGeometry(0.055, 10, 8), suit, 0.2, 0.34, 0.01)
  spine.add(shoulderL, shoulderR)
  const collar = mesh(new CylinderGeometry(0.05, 0.058, 0.04, 10), suit, 0, 0.44, 0.02)
  spine.add(collar)

  const pose = (state: SurferPose) => {
    const crouch = state.riding ? 1.05 + state.pumping * 0.35 + Math.abs(state.carve) * 0.28 : 0
    hips.position.y = 0.46 - crouch * 0.16
    hips.rotation.z = state.carve * 0.22
    hips.rotation.y = state.carve * 0.16
    spine.rotation.x = 0.42 + crouch * 0.18
    spine.rotation.z = -state.carve * 0.2
    spine.rotation.y = state.carve * 0.24

    legs[0].rotation.x = 0.82 + crouch * 0.28
    legs[1].rotation.x = -1.28 - crouch * 0.18
    legs[2].rotation.x = 0.7 + crouch * 0.22
    legs[3].rotation.x = -1.12 - crouch * 0.16
    legs[0].rotation.z = 0.22 + state.carve * 0.1
    legs[2].rotation.z = -0.2 + state.carve * 0.1

    rideArms[0].rotation.z = 0.62 + state.carve * 0.28
    rideArms[0].rotation.x = -0.55 - crouch * 0.12
    rideArms[1].rotation.x = -0.72
    rideArms[2].rotation.z = -0.7 + state.carve * 0.22
    rideArms[2].rotation.x = -0.42 - crouch * 0.1
    rideArms[3].rotation.x = -0.58

    if (state.diving) {
      prone.rotation.x = 0.35
    } else {
      prone.rotation.x = 0
      arms.forEach((arm, index) => {
        arm.rotation.x = state.stroke * (index === 0 ? 1 : -1)
      })
    }
  }

  return { root, prone, stand, arms, board, pose }
}
