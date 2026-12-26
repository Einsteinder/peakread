import * as THREE from 'three'

export type SurferRig = {
  root: THREE.Group
  prone: THREE.Group
  stand: THREE.Group
  arms: THREE.Object3D[]
  board: THREE.Mesh
}

export function buildSurferRig(): SurferRig {
  const root = new THREE.Group()
  const prone = new THREE.Group()
  const stand = new THREE.Group()
  const arms: THREE.Object3D[] = []

  const deck = new THREE.MeshStandardMaterial({ color: 0xf3ead4, roughness: 0.38, metalness: 0.03 })
  const rail = new THREE.MeshStandardMaterial({ color: 0xe7d7b4, roughness: 0.46 })
  const pad = new THREE.MeshStandardMaterial({ color: 0x1c3338, roughness: 0.78 })
  const finMat = new THREE.MeshStandardMaterial({ color: 0x16343c, roughness: 0.42 })
  const skin = new THREE.MeshStandardMaterial({ color: 0xc48a62, roughness: 0.58 })
  const suit = new THREE.MeshStandardMaterial({ color: 0x12282e, roughness: 0.68 })
  const hair = new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.82 })

  const boardShape = new THREE.Shape()
  boardShape.moveTo(0, 1.28)
  boardShape.bezierCurveTo(0.16, 1.18, 0.29, 0.78, 0.31, 0.18)
  boardShape.bezierCurveTo(0.32, -0.42, 0.24, -0.92, 0.14, -1.16)
  boardShape.quadraticCurveTo(0, -1.28, -0.14, -1.16)
  boardShape.bezierCurveTo(-0.24, -0.92, -0.32, -0.42, -0.31, 0.18)
  boardShape.bezierCurveTo(-0.29, 0.78, -0.16, 1.18, 0, 1.28)
  const boardGeo = new THREE.ExtrudeGeometry(boardShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 3,
  })
  boardGeo.rotateX(-Math.PI / 2)
  const board = new THREE.Mesh(boardGeo, deck)
  board.position.y = 0.03
  root.add(board)

  const railMesh = new THREE.Mesh(boardGeo.clone(), rail)
  railMesh.scale.set(1.02, 0.42, 1.01)
  railMesh.position.y = 0.012
  root.add(railMesh)

  const traction = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.42), pad)
  traction.position.set(0, 0.1, -0.42)
  root.add(traction)

  for (const [x, z, s] of [
    [0, -0.92, 1],
    [-0.12, -0.78, 0.82],
    [0.12, -0.78, 0.82],
  ] as const) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.035 * s, 0.16 * s, 5), finMat)
    fin.rotation.x = Math.PI
    fin.position.set(x, -0.05, z)
    root.add(fin)
  }

  const proneBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.7, 6, 10), suit)
  proneBody.rotation.x = Math.PI / 2
  proneBody.position.set(0, 0.2, 0.02)
  prone.add(proneBody)
  const proneHead = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), skin)
  proneHead.position.set(0, 0.26, 0.64)
  prone.add(proneHead)
  const proneHair = new THREE.Mesh(new THREE.SphereGeometry(0.128, 12, 10), hair)
  proneHair.scale.set(1, 0.72, 1)
  proneHair.position.set(0, 0.31, 0.62)
  prone.add(proneHair)
  for (const side of [-1, 1]) {
    const arm = new THREE.Group()
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.26, 4, 8), skin)
    upper.position.y = -0.15
    arm.add(upper)
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), skin)
    hand.position.y = -0.32
    arm.add(hand)
    arm.position.set(side * 0.2, 0.2, 0.3)
    arm.rotation.z = side * 0.95
    prone.add(arm)
    arms.push(arm)
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.34, 4, 8), suit)
    leg.rotation.x = Math.PI / 2
    leg.position.set(side * 0.08, 0.16, -0.52)
    prone.add(leg)
  }
  root.add(prone)

  const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.18, 4, 8), suit)
  hips.rotation.z = Math.PI / 2
  hips.position.set(0, 0.46, 0.02)
  stand.add(hips)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.38, 6, 10), suit)
  torso.position.set(0, 0.78, 0.02)
  torso.rotation.x = 0.12
  stand.add(torso)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 8), skin)
  neck.position.set(0, 1.04, 0.04)
  stand.add(neck)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), skin)
  head.position.set(0, 1.16, 0.05)
  stand.add(head)
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.128, 12, 10), hair)
  hairCap.scale.set(1.02, 0.7, 1.02)
  hairCap.position.set(0, 1.21, 0.03)
  stand.add(hairCap)

  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.22, 4, 8), suit)
    thigh.position.set(side * 0.11, 0.3, side * 0.05)
    thigh.rotation.z = side * 0.22
    thigh.rotation.x = side * 0.08
    stand.add(thigh)
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.2, 4, 8), suit)
    shin.position.set(side * 0.16, 0.12, side * 0.08)
    shin.rotation.z = side * 0.08
    stand.add(shin)
    const arm = new THREE.Group()
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.22, 4, 8), skin)
    upper.position.y = -0.13
    arm.add(upper)
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.2, 4, 8), skin)
    forearm.position.set(side * 0.04, -0.32, 0.04)
    forearm.rotation.z = side * 0.35
    arm.add(forearm)
    arm.position.set(side * 0.2, 0.9, 0.02)
    arm.rotation.z = side * 1.05
    arm.rotation.x = -0.18
    stand.add(arm)
  }
  stand.visible = false
  root.add(stand)
  root.scale.setScalar(1.32)
  return { root, prone, stand, arms, board }
}
