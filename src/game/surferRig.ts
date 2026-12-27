import * as THREE from 'three'

export type SurferRig = {
  root: THREE.Group
  prone: THREE.Group
  stand: THREE.Group
  arms: THREE.Object3D[]
  board: THREE.Mesh
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const item = new THREE.Mesh(geo, mat)
  item.position.set(x, y, z)
  item.castShadow = false
  return item
}

export function buildSurferRig(): SurferRig {
  const root = new THREE.Group()
  const prone = new THREE.Group()
  const stand = new THREE.Group()
  const arms: THREE.Object3D[] = []

  const deck = new THREE.MeshStandardMaterial({ color: 0xf4ead6, roughness: 0.32, metalness: 0.04 })
  const rail = new THREE.MeshStandardMaterial({ color: 0xe4d0aa, roughness: 0.4 })
  const pad = new THREE.MeshStandardMaterial({ color: 0x1a3036, roughness: 0.76 })
  const finMat = new THREE.MeshStandardMaterial({ color: 0x123038, roughness: 0.38, metalness: 0.08 })
  const skin = new THREE.MeshStandardMaterial({ color: 0xc48a62, roughness: 0.54 })
  const suit = new THREE.MeshStandardMaterial({ color: 0x1a3c46, roughness: 0.58 })
  const hair = new THREE.MeshStandardMaterial({ color: 0x241810, roughness: 0.8 })

  const boardShape = new THREE.Shape()
  boardShape.moveTo(0, 1.34)
  boardShape.bezierCurveTo(0.15, 1.22, 0.3, 0.8, 0.325, 0.16)
  boardShape.bezierCurveTo(0.33, -0.46, 0.25, -0.96, 0.13, -1.2)
  boardShape.quadraticCurveTo(0, -1.34, -0.13, -1.2)
  boardShape.bezierCurveTo(-0.25, -0.96, -0.33, -0.46, -0.325, 0.16)
  boardShape.bezierCurveTo(-0.3, 0.8, -0.15, 1.22, 0, 1.34)
  const boardGeo = new THREE.ExtrudeGeometry(boardShape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 4,
    curveSegments: 16,
  })
  boardGeo.rotateX(-Math.PI / 2)
  const pos = boardGeo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const z = pos.getZ(i)
    const rocker = z * z * 0.045 + Math.max(0, z - 0.7) * 0.04
    pos.setY(i, pos.getY(i) + rocker)
  }
  boardGeo.computeVertexNormals()
  const board = new THREE.Mesh(boardGeo, deck)
  board.position.y = 0.03
  root.add(board)

  const railMesh = new THREE.Mesh(boardGeo.clone(), rail)
  railMesh.scale.set(1.025, 0.38, 1.012)
  railMesh.position.y = 0.01
  root.add(railMesh)

  const traction = mesh(new THREE.BoxGeometry(0.3, 0.012, 0.46), pad, 0, 0.108, -0.44)
  root.add(traction)

  for (const [x, z, s] of [
    [0, -0.96, 1],
    [-0.125, -0.8, 0.84],
    [0.125, -0.8, 0.84],
  ] as const) {
    const fin = mesh(new THREE.ConeGeometry(0.032 * s, 0.18 * s, 6), finMat, x, -0.055, z)
    fin.rotation.x = Math.PI
    fin.scale.z = 1.35
    root.add(fin)
  }

  const proneBody = mesh(new THREE.CapsuleGeometry(0.15, 0.62, 6, 12), suit, 0, 0.21, 0.0)
  proneBody.rotation.x = Math.PI / 2
  prone.add(proneBody)
  const proneChest = mesh(new THREE.SphereGeometry(0.16, 14, 10), suit, 0, 0.22, 0.28)
  proneChest.scale.set(1.15, 0.72, 0.9)
  prone.add(proneChest)
  const proneHead = mesh(new THREE.SphereGeometry(0.118, 16, 12), skin, 0, 0.27, 0.66)
  prone.add(proneHead)
  const proneHair = mesh(new THREE.SphereGeometry(0.122, 12, 10), hair, 0, 0.32, 0.64)
  proneHair.scale.set(1, 0.7, 1)
  prone.add(proneHair)
  for (const side of [-1, 1]) {
    const arm = new THREE.Group()
    const upper = mesh(new THREE.CapsuleGeometry(0.04, 0.24, 4, 8), skin, 0, -0.14, 0)
    arm.add(upper)
    const hand = mesh(new THREE.SphereGeometry(0.038, 8, 6), skin, 0, -0.32, 0)
    arm.add(hand)
    arm.position.set(side * 0.22, 0.2, 0.3)
    arm.rotation.z = side * 0.98
    prone.add(arm)
    arms.push(arm)
    const thigh = mesh(new THREE.CapsuleGeometry(0.052, 0.22, 4, 8), suit, side * 0.08, 0.16, -0.42)
    thigh.rotation.x = Math.PI / 2
    prone.add(thigh)
    const shin = mesh(new THREE.CapsuleGeometry(0.042, 0.2, 4, 8), suit, side * 0.09, 0.15, -0.68)
    shin.rotation.x = Math.PI / 2
    prone.add(shin)
  }
  root.add(prone)

  const hips = mesh(new THREE.SphereGeometry(0.15, 12, 10), suit, 0, 0.5, 0.02)
  hips.scale.set(1.15, 0.72, 0.85)
  stand.add(hips)
  const torso = mesh(new THREE.CapsuleGeometry(0.155, 0.34, 6, 12), suit, 0, 0.8, 0.0)
  torso.rotation.x = 0.22
  stand.add(torso)
  const shoulders = mesh(new THREE.SphereGeometry(0.17, 12, 10), suit, 0, 0.96, 0.02)
  shoulders.scale.set(1.45, 0.55, 0.8)
  stand.add(shoulders)
  const neck = mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.08, 8), skin, 0, 1.08, 0.05)
  stand.add(neck)
  const head = mesh(new THREE.SphereGeometry(0.12, 16, 12), skin, 0, 1.2, 0.06)
  stand.add(head)
  const hairCap = mesh(new THREE.SphereGeometry(0.124, 12, 10), hair, 0, 1.25, 0.04)
  hairCap.scale.set(1.02, 0.68, 1.02)
  stand.add(hairCap)

  for (const side of [-1, 1]) {
    const thigh = mesh(new THREE.CapsuleGeometry(0.06, 0.2, 4, 8), suit, side * 0.12, 0.34, side * 0.06)
    thigh.rotation.z = side * 0.28
    thigh.rotation.x = 0.35
    stand.add(thigh)
    const shin = mesh(new THREE.CapsuleGeometry(0.046, 0.2, 4, 8), suit, side * 0.16, 0.14, side * 0.02)
    shin.rotation.x = -0.42
    stand.add(shin)
    const foot = mesh(new THREE.BoxGeometry(0.08, 0.03, 0.16), suit, side * 0.16, 0.04, 0.04)
    stand.add(foot)
    const arm = new THREE.Group()
    const upper = mesh(new THREE.CapsuleGeometry(0.04, 0.2, 4, 8), skin, 0, -0.12, 0)
    arm.add(upper)
    const forearm = mesh(new THREE.CapsuleGeometry(0.034, 0.18, 4, 8), skin, side * 0.05, -0.32, 0.05)
    forearm.rotation.z = side * 0.42
    forearm.rotation.x = -0.35
    arm.add(forearm)
    const hand = mesh(new THREE.SphereGeometry(0.034, 8, 6), skin, side * 0.08, -0.44, 0.08)
    arm.add(hand)
    arm.position.set(side * 0.24, 0.94, 0.02)
    arm.rotation.z = side * 0.92
    arm.rotation.x = -0.28
    stand.add(arm)
  }
  stand.visible = false
  root.add(stand)
  root.scale.setScalar(1.34)
  return { root, prone, stand, arms, board }
}
