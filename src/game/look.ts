import {
  DataTexture,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  TextureLoader,
  UnsignedByteType,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

/** The sun's place in the sky photo, and where we want it: ahead of the lineup, so faces glow. */
const PHOTO_SUN_AZIMUTH = 34.2
const SUN_AZIMUTH = 58
const SUN_ELEVATION = 47.9

export const SKY_TURN = (SUN_AZIMUTH - PHOTO_SUN_AZIMUTH) / 360

export function sunDirection() {
  const az = (SUN_AZIMUTH * Math.PI) / 180
  const el = (SUN_ELEVATION * Math.PI) / 180
  return new Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az))
}

function random(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

function tiled(data: Uint8Array<ArrayBuffer>, size: number) {
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

/** Wind ripples as a sum of whole-number wave vectors, so the tile has no seam. */
function rippleData(size: number) {
  const rand = random(91)
  const waves = Array.from({ length: 70 }, () => {
    const k = 3 + Math.pow(rand(), 1.6) * 40
    const angle = -Math.PI / 2 + (rand() - 0.5) * 2.4
    const kx = Math.round(Math.cos(angle) * k)
    const ky = Math.round(Math.sin(angle) * k) || 1
    return { kx, ky, amp: Math.pow(Math.hypot(kx, ky), -1.25), phase: rand() * Math.PI * 2 }
  })
  const slope = new Float32Array(size * size * 2)
  let peak = 0
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let dx = 0
      let dy = 0
      for (const w of waves) {
        const c = Math.cos(((w.kx * x + w.ky * y) / size) * Math.PI * 2 + w.phase) * w.amp
        dx += c * w.kx
        dy += c * w.ky
      }
      const i = (y * size + x) * 2
      slope[i] = dx
      slope[i + 1] = dy
      peak = Math.max(peak, Math.abs(dx), Math.abs(dy))
    }
  }
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i += 1) {
    data[i * 4] = 128 + (slope[i * 2] / peak) * 127
    data[i * 4 + 1] = 128 + (slope[i * 2 + 1] / peak) * 127
    data[i * 4 + 2] = 255
    data[i * 4 + 3] = 255
  }
  return data
}

/** Foam: red is the lacy cell walls, green is broad clumps, blue is fine bubbles. */
function foamData(size: number) {
  const rand = random(17)
  const cells = (count: number) => {
    const points = Array.from({ length: count * count }, (_, i) => [
      ((i % count) + rand()) / count,
      (Math.floor(i / count) + rand()) / count,
    ])
    return (u: number, v: number) => {
      const cx = Math.floor(u * count)
      const cy = Math.floor(v * count)
      let first = 9
      let second = 9
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          const gx = cx + ox
          const gy = cy + oy
          const p = points[((gy + count) % count) * count + ((gx + count) % count)]
          const du = p[0] + Math.floor(gx / count) - u
          const dv = p[1] + Math.floor(gy / count) - v
          const d = Math.hypot(du, dv) * count
          if (d < first) {
            second = first
            first = d
          } else if (d < second) second = d
        }
      }
      return { first, edge: second - first }
    }
  }
  const big = cells(7)
  const mid = cells(17)
  const fine = cells(48)
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size
      const v = y / size
      const wu = u + Math.sin(v * Math.PI * 6) * 0.018 + Math.sin(v * Math.PI * 14) * 0.008
      const wv = v + Math.sin(u * Math.PI * 8) * 0.018 + Math.sin(u * Math.PI * 18) * 0.007
      const a = big(wu, wv)
      const b = mid(wu, wv)
      const c = fine(u, v)
      const lace = Math.max(Math.max(0, 1 - a.edge * 2.6), Math.max(0, 1 - b.edge * 2.2) * 0.8)
      const clump = Math.min(1, Math.max(0, (1.1 - a.first) * 0.7 + (1.1 - b.first) * 0.45))
      const i = (y * size + x) * 4
      data[i] = lace * 255
      data[i + 1] = clump * 255
      data[i + 2] = Math.min(1, c.first) * 255
      data[i + 3] = 255
    }
  }
  return data
}

let ripple: Uint8Array<ArrayBuffer> | null = null
let foam: Uint8Array<ArrayBuffer> | null = null

export function makeRippleTexture() {
  ripple ??= rippleData(256)
  return tiled(ripple, 256)
}

export function makeFoamTexture() {
  foam ??= foamData(512)
  return tiled(foam, 512)
}

/** A dim sky-blue pixel until the photo arrives. */
export function placeholderSky() {
  const data = new Uint16Array([13500, 14600, 15500, 15360])
  const texture = new DataTexture(data, 1, 1, RGBAFormat, HalfFloatType)
  texture.needsUpdate = true
  return texture
}

let skyRequest: Promise<DataTexture> | null = null

/** Each renderer gets its own clone, so disposing one game leaves the download cached. */
export function loadSky(): Promise<Texture> {
  skyRequest ??= new HDRLoader().loadAsync(asset('env/sky.hdr')).catch((error: unknown) => {
    skyRequest = null
    throw error
  })
  return skyRequest.then((source) => {
    const texture = source.clone()
    texture.wrapS = RepeatWrapping
    texture.minFilter = LinearFilter
    texture.magFilter = LinearFilter
    texture.generateMipmaps = false
    texture.needsUpdate = true
    return texture
  })
}

export function loadMap(name: string, color: boolean) {
  const texture = new TextureLoader().load(asset(`textures/${name}.jpg`))
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 8
  if (color) texture.colorSpace = SRGBColorSpace
  return texture
}

export type SkyUniforms = {
  uSkyMap: { value: Texture }
  uSkyTurn: { value: number }
}

export function createSkyUniforms(): SkyUniforms {
  return { uSkyMap: { value: placeholderSky() }, uSkyTurn: { value: SKY_TURN } }
}

/**
 * Loads the sky photo into the shared uniforms and lights the scene with it.
 * Returns the cleanup, which is safe to call while the download is still running.
 */
export function applySky(renderer: WebGLRenderer, scene: Scene, skyMaterial: ShaderMaterial, uniforms: SkyUniforms) {
  let disposed = false
  let environment: WebGLRenderTarget | null = null
  void loadSky()
    .then((texture) => {
      if (disposed) {
        texture.dispose()
        return
      }
      uniforms.uSkyMap.value.dispose()
      uniforms.uSkyMap.value = texture
      try {
        const pmrem = new PMREMGenerator(renderer)
        const envScene = new Scene()
        const dome = new SphereGeometry(50, 48, 28)
        envScene.add(new Mesh(dome, skyMaterial))
        environment = pmrem.fromScene(envScene, 0, 0.1, 100)
        scene.environment = environment.texture
        dome.dispose()
        pmrem.dispose()
      } catch {
        scene.environment = null
      }
    })
    .catch((error: unknown) => console.warn('Sky photo failed to load', error))
  return () => {
    disposed = true
    environment?.dispose()
    uniforms.uSkyMap.value.dispose()
  }
}
