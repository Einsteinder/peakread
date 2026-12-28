import { useEffect, useRef } from 'react'
import {
  ACESFilmicToneMapping,
  BackSide,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Texture,
  PCFShadowMap,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { buildCoast } from './coast'
import { isConstrainedView, needsSafeRenderer, releaseContext, viewportSize } from './device'
import { applySky, createSkyUniforms, makeFoamTexture, makeRippleTexture, sunDirection } from './look'
import { makeOceanGeometry } from './oceanMesh'
import { createPostFx } from './postfx'
import { skyFragment, skyVertex, waterFragment, waterVertex } from './shaders'
import { KIND_INDEX, LINEUP_Z, jackAtCrest, makeWave, stepWave, type LiveWave } from './waves'

const SUN_DIR = sunDirection()

export function HomeOcean() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const constrained = isConstrainedView()
    const safeGpu = needsSafeRenderer()
    const contextAttrs: WebGLContextAttributes = {
      antialias: !safeGpu,
      alpha: false,
      powerPreference: safeGpu ? 'default' : 'high-performance',
    }
    const context =
      canvas.getContext('webgl2', contextAttrs) ??
      canvas.getContext('webgl', contextAttrs)
    if (!context) return

    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({
        canvas,
        context,
        antialias: !safeGpu,
        powerPreference: contextAttrs.powerPreference,
      })
    } catch {
      // The backdrop is decoration; the menu must still load without it.
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, constrained ? 1 : 1.1))
    renderer.outputColorSpace = SRGBColorSpace
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.82
    renderer.shadowMap.enabled = !safeGpu
    renderer.shadowMap.type = PCFShadowMap
    renderer.debug.checkShaderErrors = true

    const scene = new Scene()
    scene.fog = new Fog(0xaebfd0, 130, 520)
    scene.add(new HemisphereLight(0xcfe2ff, 0x5b5348, 0.55))
    const sun = new DirectionalLight(0xfff0d8, 3.4)
    sun.position.copy(SUN_DIR).multiplyScalar(78)
    sun.castShadow = !safeGpu
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 4
    sun.shadow.camera.far = 140
    sun.shadow.camera.left = -36
    sun.shadow.camera.right = 36
    sun.shadow.camera.top = 36
    sun.shadow.camera.bottom = -36
    scene.add(sun)
    scene.add(sun.target)

    const camera = new PerspectiveCamera(46, 1, 0.1, 420)
    camera.position.set(1.8, 3.8, LINEUP_Z - 10.5)
    camera.lookAt(-1.2, 2.1, LINEUP_Z + 14)

    const skyUniforms = createSkyUniforms()
    const sky = new Mesh(
      new SphereGeometry(280, 40, 24),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        uniforms: skyUniforms,
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
      }),
    )
    scene.add(sky)

    const disposeSky = applySky(renderer, scene, sky.material as ShaderMaterial, skyUniforms)

    const mobile = constrained
    const water = new Mesh(
      makeOceanGeometry(mobile ? 80 : 120, mobile ? 96 : 140),
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uCount: { value: 1 },
          uPeakX: { value: [0, 0, 0, 0] },
          uCrestZ: { value: [0, 0, 0, 0] },
          uAmp: { value: [0, 0, 0, 0] },
          uKind: { value: [0, 0, 0, 0] },
          uJack: { value: [0, 0, 0, 0] },
          uBreak: { value: [0, 0, 0, 0] },
          uPeel: { value: [0, 0, 0, 0] },
          uSunDir: { value: SUN_DIR.clone() },
          uCameraPos: { value: new Vector3() },
          uSurfer: { value: new Vector2() },
          uHeading: { value: 0 },
          uSpeed: { value: 0 },
          uLoft: { value: 0 },
          uShadowMap: { value: null },
          uShadowMatrix: { value: new Matrix4() },
          uShadowOn: { value: 0 },
          uShadowMapSize: { value: new Vector2(1024, 1024) },
          uStroke: { value: 0 },
          uCoach: { value: 0 },
          uCoachX: { value: 0 },
          uCoachZ: { value: 0 },
          uCoachPeel: { value: 1 },
          uCoachKind: { value: 0 },
        },
        vertexShader: waterVertex,
        fragmentShader: waterFragment,
      }),
    )
    const waterUniforms = (water.material as ShaderMaterial).uniforms
    Object.assign(waterUniforms, skyUniforms, {
      uRipple: { value: makeRippleTexture() },
      uFoamMap: { value: makeFoamTexture() },
    })
    scene.add(water)
    const coast = buildCoast()
    scene.add(coast)

    const post = createPostFx(renderer, scene, camera, safeGpu)
    try {
      renderer.compile(scene, camera)
    } catch {
      renderer.shadowMap.enabled = false
    }
    const wave: LiveWave = makeWave('right', -4.2)
    wave.amp = 4.5
    wave.crestZ = 36

    const resize = () => {
      const { width, height } = viewportSize(canvas)
      renderer.setSize(width, height, false)
      camera.aspect = width / Math.max(1, height)
      camera.fov = height < 520 && width > height ? 54 : 46
      camera.updateProjectionMatrix()
      post.setSize(width, height, renderer.getPixelRatio())
    }
    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('orientationchange', resize)
    window.visualViewport?.addEventListener('resize', resize)

    let raf = 0
    let last = performance.now()
    let time = 0
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      time += dt
      stepWave(wave, dt)
      if (wave.crestZ < 8) {
        wave.crestZ = 58
        wave.breakT = 0
        wave.peel = 0
        wave.jack = jackAtCrest(wave.crestZ)
      }
      const material = water.material as ShaderMaterial
      material.uniforms.uTime.value = time
      material.uniforms.uPeakX.value[0] = wave.peakX
      material.uniforms.uCrestZ.value[0] = wave.crestZ
      material.uniforms.uAmp.value[0] = wave.amp
      material.uniforms.uKind.value[0] = KIND_INDEX[wave.kind]
      material.uniforms.uJack.value[0] = wave.jack
      material.uniforms.uBreak.value[0] = wave.breakT
      material.uniforms.uPeel.value[0] = wave.peel
      material.uniforms.uCameraPos.value.copy(camera.position)
      sky.position.copy(camera.position)
      sun.target.position.set(0, 0, wave.crestZ)
      sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 64)
      const sunWorld = camera.position.clone().addScaledVector(SUN_DIR, 180).project(camera)
      post.setSun(new Vector2(sunWorld.x * 0.5 + 0.5, sunWorld.y * 0.5 + 0.5), 1)
      post.setTime(time)
      post.render()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('orientationchange', resize)
      window.visualViewport?.removeEventListener('resize', resize)
      post.dispose()
      disposeSky()
      waterUniforms.uRipple.value.dispose()
      waterUniforms.uFoamMap.value.dispose()
      renderer.dispose()
      releaseContext(renderer, canvas)
      water.geometry.dispose()
      ;(water.material as ShaderMaterial).dispose()
      sky.geometry.dispose()
      ;(sky.material as ShaderMaterial).dispose()
      coast.traverse((child) => {
        const mesh = child as Mesh
        mesh.geometry?.dispose()
        for (const material of [mesh.material].flat()) {
          if (!material) continue
          const mapped = material as MeshStandardMaterial
          mapped.map?.dispose()
          mapped.normalMap?.dispose()
          mapped.roughnessMap?.dispose()
          for (const texture of (material.userData.textures ?? []) as Texture[]) texture.dispose()
          material.dispose()
        }
      })
    }
  }, [])

  return <canvas ref={canvasRef} className="home-ocean" />
}
