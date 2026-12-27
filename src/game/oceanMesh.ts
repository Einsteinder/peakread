import {
  BufferAttribute,
  MathUtils,
  PlaneGeometry,
} from 'three'

/** Denser vertices through the lineup and ride corridor, coarser toward the horizon. */
export function makeOceanGeometry(segmentsX: number, segmentsZ: number) {
  const geometry = new PlaneGeometry(340, 420, segmentsX, segmentsZ)
  geometry.rotateX(-Math.PI / 2)
  const pos = geometry.getAttribute('position') as BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const z = pos.getZ(i) + 18
    const nx = MathUtils.clamp(x / 170, -1, 1)
    const nz = MathUtils.clamp((z - 22) / 196, -1, 1)
    const wx = Math.sign(nx) * Math.pow(Math.abs(nx), 1.12) * 170
    const wz = 22 + Math.sign(nz) * Math.pow(Math.abs(nz), 1.12) * 196
    pos.setXYZ(i, wx, 0, wz)
  }
  pos.needsUpdate = true
  geometry.computeVertexNormals()
  return geometry
}
