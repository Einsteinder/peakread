import {
  Camera,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
} from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { gradeFragment, gradeVertex } from './shaders'

export type PostFx = {
  composer: EffectComposer
  bloom: UnrealBloomPass
  grade: ShaderPass
  setSize: (width: number, height: number, pixelRatio: number) => void
  setSun: (uv: Vector2, amount: number) => void
  setTime: (time: number) => void
  setQuality: (high: boolean) => void
  dispose: () => void
}

export function createPostFx(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  mobile: boolean,
): PostFx {
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))

  const bloom = new UnrealBloomPass(new Vector2(1, 1), mobile ? 0.12 : 0.16, 0.4, mobile ? 0.9 : 0.86)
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

  return {
    composer,
    bloom,
    grade,
    setSize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio)
      composer.setSize(width, height)
      bloom.setSize(width, height)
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
    },
    dispose() {
      composer.dispose()
      bloom.dispose()
      smaa.dispose()
      grade.dispose()
    },
  }
}
