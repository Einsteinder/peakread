import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three'

const spriteVertex = /* glsl */ `
attribute vec3 iPos;
attribute float iScale;
attribute float iAlpha;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vUv = uv;
  vAlpha = iAlpha;
  vec4 view = modelViewMatrix * vec4(iPos, 1.0);
  view.xy += position.xy * iScale;
  gl_Position = projectionMatrix * view;
}
`

const spriteFragment = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec4 texel = texture2D(uMap, vUv);
  float alpha = texel.a * vAlpha;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(uColor * texel.rgb * 1.35, alpha);
}
`

export function makeSprayTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128)
    // A burst of fine droplets in a faint mist, so spray never reads as soft balls.
    const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 60)
    gradient.addColorStop(0, 'rgba(255,255,255,0.1)')
    gradient.addColorStop(0.5, 'rgba(240,248,248,0.04)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
    let seed = 7
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 260; i += 1) {
      const angle = rand() * Math.PI * 2
      const reach = Math.pow(rand(), 0.8) * 58
      ctx.fillStyle = `rgba(255,255,255,${(1 - reach / 62) * (0.35 + rand() * 0.65)})`
      ctx.beginPath()
      ctx.arc(64 + Math.cos(angle) * reach, 64 + Math.sin(angle) * reach, 0.5 + rand() * rand() * 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const texture = new CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

export type SprayField = {
  mesh: Mesh
  pos: Float32Array
  vel: Float32Array
  scale: Float32Array
  alpha: Float32Array
  count: number
}

export function createSprayField(count: number, map: CanvasTexture, color: number, additive: boolean): SprayField {
  const plane = new PlaneGeometry(1, 1)
  const geometry = new InstancedBufferGeometry()
  geometry.index = plane.index
  geometry.setAttribute('position', plane.getAttribute('position'))
  geometry.setAttribute('uv', plane.getAttribute('uv'))
  geometry.instanceCount = count
  const pos = new Float32Array(count * 3)
  const vel = new Float32Array(count * 3)
  const scale = new Float32Array(count)
  const alpha = new Float32Array(count)
  for (let i = 0; i < count; i += 1) {
    pos[i * 3 + 1] = -40
    scale[i] = 0.2
  }
  geometry.setAttribute('iPos', new InstancedBufferAttribute(pos, 3).setUsage(DynamicDrawUsage))
  geometry.setAttribute('iScale', new InstancedBufferAttribute(scale, 1).setUsage(DynamicDrawUsage))
  geometry.setAttribute('iAlpha', new InstancedBufferAttribute(alpha, 1).setUsage(DynamicDrawUsage))
  const material = new ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uColor: { value: new Color(color) },
    },
    vertexShader: spriteVertex,
    fragmentShader: spriteFragment,
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return { mesh, pos, vel, scale, alpha, count }
}

export function syncSpray(field: SprayField) {
  const geo = field.mesh.geometry
  ;(geo.getAttribute('iPos') as BufferAttribute).needsUpdate = true
  ;(geo.getAttribute('iScale') as BufferAttribute).needsUpdate = true
  ;(geo.getAttribute('iAlpha') as BufferAttribute).needsUpdate = true
}

export function createLipCurtain() {
  const cols = 48
  const rows = 10
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array((cols + 1) * (rows + 1) * 3), 3))
  geo.setAttribute('uv', new BufferAttribute(new Float32Array((cols + 1) * (rows + 1) * 2), 2))
  const indices: number[] = []
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const a = row * (cols + 1) + col
      const b = a + 1
      const c = a + cols + 1
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  geo.setIndex(indices)
  const mesh = new Mesh(
    geo,
    new ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorld;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          vec2 q = vec2(vUv.x * 90.0, vUv.y * 5.0 - uTime * 7.0);
          vec2 i = floor(q);
          vec2 f = fract(q);
          f = f * f * (3.0 - 2.0 * f);
          float n = mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
          float sheet = smoothstep(0.0, 0.04, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
          float alpha = sheet * (0.12 + n * n * 0.75) * smoothstep(0.01, 0.06, vUv.x) * smoothstep(0.99, 0.94, vUv.x);
          if (alpha < 0.03) discard;
          gl_FragColor = vec4(vec3(1.25, 1.36, 1.42) * (0.75 + 0.5 * n), alpha);
        }
      `,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return { mesh, cols, rows }
}

export function writeCurtain(
  curtain: { mesh: Mesh; cols: number; rows: number },
  sample: (u: number, v: number) => Vector3,
) {
  const pos = curtain.mesh.geometry.getAttribute('position') as BufferAttribute
  const uv = curtain.mesh.geometry.getAttribute('uv') as BufferAttribute
  for (let row = 0; row <= curtain.rows; row += 1) {
    const v = row / curtain.rows
    for (let col = 0; col <= curtain.cols; col += 1) {
      const u = col / curtain.cols
      const p = sample(u, v)
      const i = row * (curtain.cols + 1) + col
      pos.setXYZ(i, p.x, p.y, p.z)
      uv.setXY(i, u, v)
    }
  }
  pos.needsUpdate = true
  uv.needsUpdate = true
}
