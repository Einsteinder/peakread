import {
  Camera,
  Data3DTexture,
  PerspectiveCamera,
  DepthTexture,
  LinearFilter,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { LUTPass } from 'three/addons/postprocessing/LUTPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { canUseComposer, needsSafeRenderer } from './device'
import { gradeFragment, gradeVertex } from './shaders'

export type PostFx = {
  composer: { render: () => void }
  bloom: UnrealBloomPass | null
  grade: ShaderPass | null
  setSize: (width: number, height: number, pixelRatio: number) => void
  setSun: (uv: Vector2, amount: number) => void
  setTime: (time: number) => void
  setQuality: (high: boolean) => void
  render: () => void
  dispose: () => void
}

function makeLut() {
  const size = 16
  const data = new Uint8Array(size * size * size * 4)
  let i = 0
  for (let b = 0; b < size; b += 1) {
    for (let g = 0; g < size; g += 1) {
      for (let r = 0; r < size; r += 1) {
        const rf = r / (size - 1)
        const gf = g / (size - 1)
        const bf = b / (size - 1)
        const luma = rf * 0.25 + gf * 0.6 + bf * 0.15
        const warm = Math.min(1, rf * 1.04 + 0.01)
        const cool = Math.min(1, bf * 0.96 + luma * 0.02)
        data[i] = Math.round(Math.min(1, warm * 0.92 + luma * 0.08) * 255)
        data[i + 1] = Math.round(Math.min(1, gf * 0.98 + 0.01) * 255)
        data[i + 2] = Math.round(Math.min(1, cool * 0.94 + 0.02) * 255)
        data[i + 3] = 255
        i += 4
      }
    }
  }
  const texture = new Data3DTexture(data, size, size, size)
  texture.format = RGBAFormat
  texture.type = UnsignedByteType
  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

const aoShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uResolution: { value: new Vector2(1, 1) },
    uAmount: { value: 0.42 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uAmount;
    varying vec2 vUv;
    float depthAt(vec2 uv) {
      return texture2D(tDepth, uv).r;
    }
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float depth = depthAt(vUv);
      vec2 texel = 1.0 / uResolution;
      float occ = 0.0;
      occ += step(depth + 0.0008, depthAt(vUv + vec2(texel.x * 2.0, 0.0)));
      occ += step(depth + 0.0008, depthAt(vUv - vec2(texel.x * 2.0, 0.0)));
      occ += step(depth + 0.0008, depthAt(vUv + vec2(0.0, texel.y * 2.0)));
      occ += step(depth + 0.0008, depthAt(vUv - vec2(0.0, texel.y * 2.0)));
      occ += step(depth + 0.0014, depthAt(vUv + texel * 4.0));
      occ += step(depth + 0.0014, depthAt(vUv - texel * 4.0));
      float ao = 1.0 - (occ / 6.0) * uAmount * smoothstep(0.98, 0.2, depth);
      gl_FragColor = vec4(color.rgb * ao, color.a);
    }
  `,
}

function drawDirect(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
  renderer.setRenderTarget(null)
  renderer.render(scene, camera)
}

function createDirectPostFx(renderer: WebGLRenderer, scene: Scene, camera: Camera): PostFx {
  const render = () => drawDirect(renderer, scene, camera)
  return {
    composer: { render },
    bloom: null,
    grade: null,
    setSize() {},
    setSun() {},
    setTime() {},
    setQuality() {},
    render,
    dispose() {},
  }
}

export function createPostFx(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  mobile: boolean,
): PostFx {
  if (mobile || needsSafeRenderer() || !canUseComposer(renderer)) return createDirectPostFx(renderer, scene, camera)

  try {
    return createComposerPostFx(renderer, scene, camera, mobile)
  } catch {
    return createDirectPostFx(renderer, scene, camera)
  }
}

function createComposerPostFx(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  mobile: boolean,
): PostFx {
  const depthTexture = new DepthTexture(1, 1)
  const target = new WebGLRenderTarget(1, 1, {
    depthTexture,
    type: UnsignedByteType,
    samples: 0,
  })
  const composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))

  const gtao = new ShaderPass(new ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      tDepth: { value: depthTexture },
      uResolution: { value: new Vector2(1, 1) },
      uNear: { value: 0.1 },
      uFar: { value: 420 },
      uAmount: { value: mobile ? 0.08 : 0.14 },
    },
    vertexShader: aoShader.vertexShader,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tDepth;
      uniform vec2 uResolution;
      uniform float uNear;
      uniform float uFar;
      uniform float uAmount;
      varying vec2 vUv;
      float linearDepth(vec2 uv) {
        float z = texture2D(tDepth, uv).r;
        float ndc = z * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / (uFar + uNear - ndc * (uFar - uNear));
      }
      void main() {
        vec4 color = texture2D(tDiffuse, vUv);
        float depth = linearDepth(vUv);
        vec2 texel = 1.0 / uResolution;
        float occ = 0.0;
        for (int i = 0; i < 8; i++) {
          float ang = float(i) * 0.785398;
          vec2 dir = vec2(cos(ang), sin(ang));
          float horizon = 0.0;
          for (int s = 1; s <= 3; s++) {
            float sampleDepth = linearDepth(vUv + dir * texel * float(s) * 2.4);
            float delta = depth - sampleDepth;
            horizon = max(horizon, delta / (float(s) * 0.55 + 0.2));
          }
          occ += clamp(horizon, 0.0, 1.0);
        }
        float ao = 1.0 - (occ / 8.0) * uAmount * smoothstep(48.0, 4.0, depth);
        gl_FragColor = vec4(color.rgb * ao, color.a);
      }
    `,
    depthTest: false,
    depthWrite: false,
  }))
  composer.addPass(gtao)

  const ao = new ShaderPass(new ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      tDepth: { value: depthTexture },
      uResolution: { value: new Vector2(1, 1) },
      uAmount: { value: mobile ? 0.12 : 0.16 },
    },
    vertexShader: aoShader.vertexShader,
    fragmentShader: aoShader.fragmentShader,
    depthTest: false,
    depthWrite: false,
  }))
  composer.addPass(ao)

  const bloom = new UnrealBloomPass(new Vector2(1, 1), mobile ? 0.05 : 0.07, 0.28, mobile ? 0.96 : 0.93)
  composer.addPass(bloom)

  const smaa = new SMAAPass()
  composer.addPass(smaa)

  const grade = new ShaderPass(
    new ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uExposure: { value: renderer.toneMappingExposure },
        uSunUv: { value: new Vector2(0.72, 0.78) },
        uSunAmount: { value: 1 },
      },
      vertexShader: gradeVertex,
      fragmentShader: gradeFragment,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    }),
  )
  composer.addPass(grade)

  const lut = makeLut()
  const lutPass = new LUTPass({ lut, intensity: 0.38 })
  composer.addPass(lutPass)

  let failed = false
  const render = () => {
    if (failed) {
      drawDirect(renderer, scene, camera)
      return
    }
    try {
      composer.render()
      const gl = renderer.getContext()
      if (gl.isContextLost()) throw new Error('context lost')
    } catch {
      failed = true
      drawDirect(renderer, scene, camera)
    }
  }

  return {
    composer: { render },
    bloom,
    grade,
    setSize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio)
      composer.setSize(width, height)
      bloom.setSize(width, height)
      ao.uniforms.uResolution.value.set(width * pixelRatio, height * pixelRatio)
      gtao.uniforms.uResolution.value.set(width * pixelRatio, height * pixelRatio)
      if (camera instanceof PerspectiveCamera) {
        gtao.uniforms.uNear.value = camera.near
        gtao.uniforms.uFar.value = camera.far
      }
    },
    setSun(uv, amount) {
      grade.uniforms.uSunUv.value.set(uv.x, uv.y)
      grade.uniforms.uSunAmount.value = amount
    },
    setTime(time) {
      grade.uniforms.uTime.value = time
      grade.uniforms.uExposure.value = renderer.toneMappingExposure
    },
    setQuality(high) {
      bloom.enabled = high
      smaa.enabled = high
      ao.enabled = high
      gtao.enabled = high
    },
    render,
    dispose() {
      composer.dispose()
      bloom.dispose()
      smaa.dispose()
      grade.dispose()
      lut.dispose()
      lutPass.dispose()
      ao.dispose()
      gtao.dispose()
      target.dispose()
    },
  }
}
