import {
  BufferAttribute,
  MathUtils,
  PlaneGeometry,
} from 'three'

/** Denser vertices through the lineup and ride corridor, coarser toward the horizon. */
export function makeOceanGeometry(segmentsX: number, segmentsZ: number) {
  const geometry = new PlaneGeometry(220, 250, segmentsX, segmentsZ)
  geometry.rotateX(-Math.PI / 2)
  const pos = geometry.getAttribute('position') as BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const z = pos.getZ(i) + 8
    const nx = MathUtils.clamp(x / 110, -1, 1)
    const nz = MathUtils.clamp((z - 24) / 118, -1, 1)
    const wx = Math.sign(nx) * Math.pow(Math.abs(nx), 1.18) * 110
    const wz = 24 + Math.sign(nz) * Math.pow(Math.abs(nz), 1.16) * 118
    pos.setXYZ(i, wx, 0, wz)
  }
  pos.needsUpdate = true
  geometry.computeVertexNormals()
  return geometry
}
