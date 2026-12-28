import {
  Camera,
  HalfFloatType,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { canUseComposer, needsSafeRenderer } from './device'
import { gradeFragment, gradeVertex } from './shaders'

export type PostFx = {
  setSize: (width: number, height: number, pixelRatio: number) => void
  setSun: (uv: Vector2, amount: number) => void
  setTime: (time: number) => void
  setQuality: (high: boolean) => void
  render: () => void
  dispose: () => void
}

/** Phones and WebKit draw straight to the screen; the renderer tone maps there. */
function createDirectPostFx(renderer: WebGLRenderer, scene: Scene, camera: Camera): PostFx {
  return {
    setSize() {},
    setSun() {},
    setTime() {},
    setQuality() {},
    render() {
      renderer.setRenderTarget(null)
      renderer.render(scene, camera)
    },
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
    return createComposerPostFx(renderer, scene, camera)
  } catch {
    return createDirectPostFx(renderer, scene, camera)
  }
}

function createComposerPostFx(renderer: WebGLRenderer, scene: Scene, camera: Camera): PostFx {
  // Half float keeps the sun and foam highlights above 1 for bloom and tone mapping.
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))

  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.22, 0.45, 1.4)
  composer.addPass(bloom)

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
      depthTest: false,
      depthWrite: false,
    }),
  )
  composer.addPass(grade)

  const smaa = new SMAAPass()
  composer.addPass(smaa)

  let failed = false
  const direct = createDirectPostFx(renderer, scene, camera)

  return {
    setSize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio)
      composer.setSize(width, height)
    },
    setSun(uv, amount) {
      grade.uniforms.uSunUv.value.set(uv.x, uv.y)
      grade.uniforms.uSunAmount.value = amount
    },
    setTime(time) {
      grade.uniforms.uTime.value = time
    },
    setQuality(high) {
      bloom.enabled = high
      smaa.enabled = high
    },
    render() {
      if (failed) return direct.render()
      try {
        composer.render()
        if (renderer.getContext().isContextLost()) throw new Error('context lost')
      } catch {
        failed = true
        direct.render()
      }
    },
    dispose() {
      composer.dispose()
      bloom.dispose()
      smaa.dispose()
      grade.dispose()
      target.dispose()
    },
  }
}
