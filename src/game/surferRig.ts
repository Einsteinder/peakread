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
  Vector3,
  ShapeGeometry,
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
  plantFeet: () => void
}

function mesh(geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0) {
  const item = new Mesh(geo, mat)
  item.position.set(x, y, z)
  item.castShadow = true
  item.receiveShadow = true
  return item
}

function limb(radius: number, length: number, mat: Material) {
  return mesh(new CapsuleGeometry(radius, length, 8, 12), mat)
}

export function buildSurferRig(): SurferRig {
  const root = new Group()
  const prone = new Group()
  const stand = new Group()
  const arms: Object3D[] = []

  const deck = new MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.18, metalness: 0.05, envMapIntensity: 0.95 })
  const rail = new MeshStandardMaterial({ color: 0xc4ae86, roughness: 0.3, metalness: 0.06, envMapIntensity: 0.75 })
  const pad = new MeshStandardMaterial({ color: 0x121c20, roughness: 0.82, envMapIntensity: 0.22 })
  const finMat = new MeshStandardMaterial({ color: 0x0d2228, roughness: 0.24, metalness: 0.16, envMapIntensity: 0.6 })
  const skin = new MeshStandardMaterial({ color: 0xc9956e, roughness: 0.46, metalness: 0.02, envMapIntensity: 0.48 })
  const suit = new MeshStandardMaterial({ color: 0x101c22, roughness: 0.4, metalness: 0.1, envMapIntensity: 0.58 })
  const suitDark = new MeshStandardMaterial({ color: 0x0a1418, roughness: 0.46, metalness: 0.08, envMapIntensity: 0.4 })
  const hair = new MeshStandardMaterial({ color: 0x1a120c, roughness: 0.72, envMapIntensity: 0.18 })
  const eye = new MeshStandardMaterial({ color: 0x1c1612, roughness: 0.28, metalness: 0.04, envMapIntensity: 0.4 })

  const boardShape = new Shape()
  boardShape.moveTo(0, 1.08)
  boardShape.bezierCurveTo(0.12, 0.98, 0.24, 0.64, 0.26, 0.14)
  boardShape.bezierCurveTo(0.265, -0.34, 0.2, -0.78, 0.1, -0.98)
  boardShape.quadraticCurveTo(0, -1.1, -0.1, -0.98)
  boardShape.bezierCurveTo(-0.2, -0.78, -0.265, -0.34, -0.26, 0.14)
  boardShape.bezierCurveTo(-0.24, 0.64, -0.12, 0.98, 0, 1.08)
  const boardGeo = new ExtrudeGeometry(boardShape, {
    depth: 0.046,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 5,
    curveSegments: 22,
  })
  boardGeo.rotateX(-Math.PI / 2)
  const pos = boardGeo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const z = pos.getZ(i)
    const rocker = z * z * 0.055 + Math.max(0, z - 0.58) * 0.06
    pos.setY(i, pos.getY(i) + rocker)
  }
  boardGeo.computeVertexNormals()
  const board = new Mesh(boardGeo, deck)
  board.position.y = 0.028
  board.castShadow = true
  board.receiveShadow = true
  root.add(board)

  const railMesh = new Mesh(boardGeo.clone(), rail)
  railMesh.scale.set(1.03, 0.4, 1.012)
  railMesh.position.y = 0.002
  railMesh.castShadow = true
  root.add(railMesh)

  const deckGeo = new ShapeGeometry(boardShape.clone(), 28)
  deckGeo.rotateX(-Math.PI / 2)
  const deckPos = deckGeo.getAttribute('position') as BufferAttribute
  for (let i = 0; i < deckPos.count; i += 1) {
    const z = deckPos.getZ(i)
    deckPos.setY(i, z * z * 0.055 + Math.max(0, z - 0.58) * 0.06)
  }
  deckGeo.computeVertexNormals()
  const deckMesh = new Mesh(deckGeo, deck)
  deckMesh.position.y = 0.078
  deckMesh.castShadow = true
  deckMesh.receiveShadow = true
  root.add(deckMesh)
  root.add(mesh(new BoxGeometry(0.016, 0.005, 1.92), rail, 0, 0.084, 0.02))
  root.add(mesh(new BoxGeometry(0.24, 0.01, 0.42), pad, 0, 0.096, -0.34))

  for (const [x, z, s] of [
    [0, -0.78, 1],
    [-0.1, -0.64, 0.84],
    [0.1, -0.64, 0.84],
  ] as const) {
    const fin = mesh(new ConeGeometry(0.026 * s, 0.17 * s, 7), finMat, x, -0.05, z)
    fin.rotation.x = Math.PI
    fin.scale.z = 1.35
    root.add(fin)
  }

  const proneHips = mesh(new SphereGeometry(0.12, 16, 12), suit, 0, 0.2, -0.06)
  proneHips.scale.set(1.18, 0.68, 0.92)
  prone.add(proneHips)
  const proneTorso = limb(0.125, 0.4, suit)
  proneTorso.rotation.x = Math.PI / 2
  proneTorso.position.set(0, 0.22, 0.18)
  prone.add(proneTorso)
  const proneChest = mesh(new SphereGeometry(0.14, 16, 12), suit, 0, 0.23, 0.36)
  proneChest.scale.set(1.22, 0.68, 0.82)
  prone.add(proneChest)
  const proneNeck = mesh(new CylinderGeometry(0.036, 0.044, 0.08, 10), skin, 0, 0.27, 0.54)
  proneNeck.rotation.x = 1.12
  prone.add(proneNeck)
  const proneHead = mesh(new SphereGeometry(0.1, 18, 14), skin, 0, 0.3, 0.68)
  proneHead.scale.set(0.9, 1.08, 1.05)
  prone.add(proneHead)
  prone.add(mesh(new SphereGeometry(0.016, 8, 6), eye, -0.032, 0.315, 0.76))
  prone.add(mesh(new SphereGeometry(0.016, 8, 6), eye, 0.032, 0.315, 0.76))
  const proneHair = mesh(new SphereGeometry(0.104, 14, 10), hair, 0, 0.35, 0.66)
  proneHair.scale.set(1, 0.58, 1.02)
  prone.add(proneHair)

  for (const side of [-1, 1]) {
    const arm = new Group()
    const upper = limb(0.036, 0.2, skin)
    upper.position.y = -0.12
    arm.add(upper)
    const forearm = limb(0.03, 0.18, skin)
    forearm.position.set(0, -0.32, 0.02)
    arm.add(forearm)
    const hand = mesh(new SphereGeometry(0.032, 10, 8), skin, 0, -0.46, 0.03)
    hand.scale.set(0.72, 1.15, 0.62)
    arm.add(hand)
    arm.position.set(side * 0.17, 0.2, 0.34)
    arm.rotation.x = 0.92
    arm.rotation.z = side * 0.38
    prone.add(arm)
    arms.push(arm)

    const thigh = limb(0.048, 0.22, suit)
    thigh.rotation.x = Math.PI / 2
    thigh.position.set(side * 0.07, 0.16, -0.38)
    prone.add(thigh)
    const shin = limb(0.038, 0.2, suit)
    shin.rotation.x = Math.PI / 2
    shin.position.set(side * 0.075, 0.15, -0.64)
    prone.add(shin)
    prone.add(mesh(new BoxGeometry(0.055, 0.026, 0.15), suit, side * 0.075, 0.14, -0.8))
  }
  root.add(prone)

  const hips = new Group()
  hips.position.set(0, 0.78, 0.02)
  stand.add(hips)
  const pelvis = mesh(new SphereGeometry(0.125, 16, 12), suit)
  pelvis.scale.set(1.22, 0.68, 0.8)
  hips.add(pelvis)

  const spine = new Group()
  spine.position.set(0, 0.08, 0)
  hips.add(spine)
  const torso = limb(0.112, 0.28, suit)
  torso.position.y = 0.2
  spine.add(torso)
  const chest = mesh(new SphereGeometry(0.138, 16, 12), suit, 0, 0.34, 0.02)
  chest.scale.set(1.3, 0.76, 0.72)
  spine.add(mesh(new BoxGeometry(0.15, 0.22, 0.018), suitDark, 0, 0.22, 0.12))
  spine.add(chest)
  spine.add(mesh(new SphereGeometry(0.052, 10, 8), suit, -0.2, 0.34, 0.01))
  spine.add(mesh(new SphereGeometry(0.052, 10, 8), suit, 0.2, 0.34, 0.01))
  spine.add(mesh(new CylinderGeometry(0.046, 0.054, 0.04, 12), suit, 0, 0.44, 0.02))
  spine.add(mesh(new CylinderGeometry(0.034, 0.042, 0.08, 10), skin, 0, 0.49, 0.03))
  const head = mesh(new SphereGeometry(0.09, 18, 14), skin, 0, 0.6, 0.035)
  head.scale.set(0.88, 1.08, 0.98)
  spine.add(head)
  const jaw = mesh(new SphereGeometry(0.066, 12, 8), skin, 0, 0.555, 0.09)
  jaw.scale.set(0.88, 0.52, 0.68)
  spine.add(jaw)
  spine.add(mesh(new SphereGeometry(0.014, 8, 6), eye, -0.03, 0.615, 0.11))
  spine.add(mesh(new SphereGeometry(0.014, 8, 6), eye, 0.03, 0.615, 0.11))
  const hairCap = mesh(new SphereGeometry(0.094, 14, 10), hair, 0, 0.65, 0.015)
  hairCap.scale.set(1, 0.58, 1.02)
  spine.add(hairCap)

  const legs: Group[] = []
  const feet: Mesh[] = []
  const rideArms: Group[] = []
  const footPoint = new Vector3()
  for (const side of [-1, 1]) {
    const leg = new Group()
    leg.position.set(side * 0.1, -0.02, side * 0.015)
    hips.add(leg)
    const thigh = limb(0.05, 0.24, suit)
    thigh.position.y = -0.16
    leg.add(thigh)
    const shin = new Group()
    shin.position.y = -0.36
    leg.add(shin)
    const calf = limb(0.038, 0.22, suitDark)
    calf.position.y = -0.14
    shin.add(calf)
    const foot = mesh(new BoxGeometry(0.062, 0.024, 0.18), skin, 0, -0.28, 0.04)
    shin.add(foot)
    feet.push(foot)
    legs.push(leg)
    legs.push(shin)

    const arm = new Group()
    arm.position.set(side * 0.22, 0.36, 0.02)
    spine.add(arm)
    const upper = limb(0.034, 0.18, skin)
    upper.position.y = -0.12
    arm.add(upper)
    const forearm = new Group()
    forearm.position.y = -0.28
    arm.add(forearm)
    const lower = limb(0.028, 0.16, skin)
    lower.position.y = -0.1
    forearm.add(lower)
    const hand = mesh(new SphereGeometry(0.028, 10, 8), skin, 0, -0.22, 0.02)
    hand.scale.set(0.7, 1.2, 0.58)
    forearm.add(hand)
    rideArms.push(arm)
    rideArms.push(forearm)
  }

  stand.visible = false
  root.add(stand)

  const pose = (state: SurferPose) => {
    const crouch = state.riding ? 0.48 + state.pumping * 0.16 + Math.abs(state.carve) * 0.12 : 0
    hips.position.y = 0.78 - crouch * 0.16
    hips.rotation.z = state.carve * 0.26
    hips.rotation.y = state.carve * 0.18
    spine.rotation.x = 0.42 + crouch * 0.2
    spine.rotation.z = -state.carve * 0.22
    spine.rotation.y = state.carve * 0.24

    legs[0].rotation.x = 0.92 + crouch * 0.28
    legs[1].rotation.x = -1.48 - crouch * 0.2
    legs[2].rotation.x = 0.82 + crouch * 0.24
    legs[3].rotation.x = -1.34 - crouch * 0.18
    legs[0].rotation.z = 0.22 + state.carve * 0.12
    legs[2].rotation.z = -0.2 + state.carve * 0.12

    rideArms[0].rotation.z = 0.42 + state.carve * 0.16
    rideArms[0].rotation.x = -0.55 - crouch * 0.08
    rideArms[0].rotation.y = 0.18
    rideArms[1].rotation.x = -0.85
    rideArms[2].rotation.z = -0.46 + state.carve * 0.12
    rideArms[2].rotation.x = -0.5 - crouch * 0.06
    rideArms[2].rotation.y = -0.16
    rideArms[3].rotation.x = -0.8

    if (state.diving) {
      prone.rotation.x = 0.38
    } else {
      prone.rotation.x = 0.02
      arms.forEach((arm, index) => {
        const side = index === 0 ? -1 : 1
        arm.rotation.x = 0.92 + state.stroke * (index === 0 ? 1 : -1) * 0.62
        arm.rotation.z = side * 0.36
      })
    }
  }

  const plantFeet = () => {
    if (!stand.visible) {
      stand.position.y = 0
      return
    }
    stand.updateWorldMatrix(true, true)
    let lowest = Infinity
    for (const foot of feet) {
      foot.getWorldPosition(footPoint)
      root.worldToLocal(footPoint)
      lowest = Math.min(lowest, footPoint.y)
    }
    if (Number.isFinite(lowest)) stand.position.y += 0.078 - lowest
  }

  return { root, prone, stand, arms, board, pose, plantFeet }
}
