import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  Object3D,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  RGBADepthPacking,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { OceanAudio } from './audio'
import { PLAY_X, PLAY_Z_MAX, PLAY_Z_MIN, guideBound, spawnCrestZ } from './bounds'
import { closeoutSmartPass, closeoutWipes, holdingOutside } from './closeout'
import { DIVE_CLEAR, DIVE_COOLDOWN, DIVE_DURATION, LATE_DIVE_GRACE, diveClearsWhitewater } from './duck'
import { stepRide } from './ride'
import { integrateSwell } from './swell'
import { breakerOrigin, breakerSpan, faceSample, faceWidth, lipPitch, lipThrow, loftPoint, visualShoulder } from './breaker'
import {
  createLipCurtain,
  createSprayField,
  makeSprayTexture,
  syncSpray,
  type SprayField,
} from './spray'
import { buildCoast } from './coast'
import { makeOceanGeometry } from './oceanMesh'
import { isConstrainedView, needsSafeRenderer, viewportSize } from './device'
import { createPostFx, type PostFx } from './postfx'
import { lipFragment, lipVertex, skyFragment, skyVertex, waterFragment, waterVertex } from './shaders'
import { buildSurferRig, type SurferRig } from './surferRig'
import {
  BREAK_Z,
  KIND_INDEX,
  LINEUP_Z,
  SPAWN_Z,
  baseAmp,
  brokenAlong,
  chopDisp,
  dailyKinds,
  isOpenShoulder,
  makeWave,
  oceanFoam,
  oceanNormal,
  oceanSurface,
  peakFor,
  pocketPoint,
  stepWave,
  waveTravelSpeed,
  type LiveWave,
  type WaveKind,
} from './waves'

export type GameMode = 'daily' | 'free'

export type WaveOutcome = 'ride' | 'pass' | 'wipeout' | 'miss'

export type WaveLog = {
  kind: WaveKind
  outcome: WaveOutcome
  flow: number
}

export type HudState = {
  score: number
  stamina: number
  readiness: number
  wave: number
  total: number
  phase: 'lineup' | 'ride' | 'wipeout' | 'debrief'
  action: 'paddle' | 'popup' | 'kickout'
  riding: boolean
  takeoffReady: boolean
  diving: boolean
  sprinting: boolean
  debrief: WaveLog | null
}

export type Toast = {
  id: number
  text: string
}

export type SessionResult = {
  score: number
  rides: number
  smartPasses: number
  wipeouts: number
  waves: number
  logs: WaveLog[]
}

export type Labels = {
  cleanRight: string
  cleanLeft: string
  cleanAframe: string
  closeoutWipe: string
  smartPass: string
  latePopup: string
  earlyPopup: string
  tooEarlyPocket: string
  cleanDrop: string
  missed: string
  kickout: string
}

type Options = {
  mode: GameMode
  hints: boolean
  sound: boolean
  labels: Labels
  onHud: (hud: HudState) => void
  onToast: (toast: Toast) => void
  onEnd: (result: SessionResult) => void
}

type RiderState = 'paddle' | 'ride' | 'wipeout' | 'debrief'

const MAX_WAVES = 4
const SUN_DIR = new Vector3(0.58, 0.62, -0.28).normalize()
const LIP_X = 176
const LIP_Y = 96
const LIP_SHELLS = 2
const PADDLE_X = PLAY_X
const PADDLE_Z_MIN = PLAY_Z_MIN
const PADDLE_Z_MAX = PLAY_Z_MAX
const RIDE_X = PLAY_X
const RIDE_Z_MIN = PLAY_Z_MIN
const RIDE_Z_MAX = PLAY_Z_MAX

export class SurferGame {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera: PerspectiveCamera
  private sky: Mesh
  private coast = new Group()
  private water: Mesh
  private material: ShaderMaterial
  private lip: Mesh
  private lipBreak: Float32Array
  private lipShow: Float32Array
  private lipFace: Float32Array
  private lipBand: Float32Array
  private post: PostFx
  private sunLight: DirectionalLight
  private envMap: Texture | null = null
  private sunUv = new Vector2(0.7, 0.78)
  private sunWorld = new Vector3()
  private rig: SurferRig | null = null
  private surfer = new Group()
  private prone = new Group()
  private stand = new Group()
  private frameMs = 16
  private spray: SprayField
  private sprayMapTex: CanvasTexture
  private bubbles = new Group()
  private bubbleMat: MeshBasicMaterial
  private lipSpray: SprayField
  private mist: SprayField
  private curtain: ReturnType<typeof createLipCurtain>
  private wake: Mesh
  private wakePts: Vector3[] = []
  private reflectTarget = new WebGLRenderTarget(512, 288, { type: UnsignedByteType, samples: 0 })
  private reflectCam = new PerspectiveCamera(52, 16 / 9, 0.1, 420)
  private reflectMatrix = new Matrix4()
  private audio = new OceanAudio()
  private waves: LiveWave[] = []
  private queue: WaveKind[] = []
  private mode: GameMode
  private hints: boolean
  private labels: Labels
  private onHud: Options['onHud']
  private onToast: Options['onToast']
  private onEnd: Options['onEnd']
  private raf = 0
  private last = 0
  private time = 0
  private running = false
  private ended = false
  private keys = new Set<string>()
  private stick = { x: 0, y: 0 }
  private paddleHeld = false
  private popupPressed = false
  private duckPressed = false
  private pumpPressed = false
  private kickPressed = false
  private shiftHeld = false
  private jHeld = false
  private x = 0
  private z = LINEUP_Z
  private vx = 0
  private vz = 0
  private heading = 0
  private stamina = 100
  private readiness = 0
  private state: RiderState = 'paddle'
  private rideWave: LiveWave | null = null
  private rideDir = 1
  private rideTime = 0
  private pocketTime = 0
  private wipeTimer = 0
  private shake = 0
  private score = 0
  private waveScoreMark = 0
  private rides = 0
  private smartPasses = 0
  private wipeouts = 0
  private resolvedCount = 0
  private spawnCooldown = 0.55
  private toastId = 1
  private hudClock = 0
  private paddleClock = 0
  private canvas: HTMLCanvasElement
  private constrained = false
  private safeGpu = false
  private look = new Vector3()
  private logs: WaveLog[] = []
  private debrief: WaveLog | null = null
  private debriefUntil = 0
  private lastResolved: LiveWave | null = null
  private popupBlend = 0
  private diveTimer = 0
  private diveCooldown = 0
  private diveClearLeft = 0
  private insideClock = 0
  private caughtInside = false
  private closeoutInside = false
  private pumpBlend = 0
  private lastPumpAt = -99
  private kickTimer = 0
  private sprinting = false
  private placed = false

  constructor(canvas: HTMLCanvasElement, options: Options) {
    this.canvas = canvas
    this.mode = options.mode
    this.hints = options.hints
    this.labels = options.labels
    this.onHud = options.onHud
    this.onToast = options.onToast
    this.onEnd = options.onEnd
    this.audio.setEnabled(options.sound)
    this.queue = options.mode === 'daily' ? dailyKinds() : this.freeQueue()
    if (import.meta.env.DEV) {
      const forced = new URLSearchParams(window.location.search).get('set')
      if (forced) {
        const kinds = forced
          .split(',')
          .filter((kind): kind is WaveKind => kind === 'right' || kind === 'left' || kind === 'aframe' || kind === 'closeout')
        if (kinds.length) this.queue = kinds
      }
    }

    this.constrained = isConstrainedView()
    this.safeGpu = needsSafeRenderer()
    const contextAttrs: WebGLContextAttributes = {
      antialias: !this.safeGpu,
      alpha: false,
      powerPreference: this.safeGpu ? 'default' : 'high-performance',
    }
    const context = canvas.getContext('webgl2', contextAttrs)
      ?? canvas.getContext('webgl', contextAttrs)
    if (!context) throw new Error('WebGL unavailable')
    this.renderer = new WebGLRenderer({ canvas, context, antialias: !this.safeGpu, powerPreference: contextAttrs.powerPreference })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.constrained ? 1 : 1.15))
    this.renderer.setClearColor(0x8aa8ae, 1)
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.toneMapping = NoToneMapping
    this.renderer.toneMappingExposure = 1.12
    this.renderer.shadowMap.enabled = !this.safeGpu
    this.renderer.shadowMap.type = PCFShadowMap
    this.renderer.debug.checkShaderErrors = true

    this.camera = new PerspectiveCamera(50, 1, 0.1, 420)
    this.camera.position.set(1.2, 2.4, LINEUP_Z - 7.6)
    this.look.set(0, 2.2, LINEUP_Z + 14)
    this.camera.lookAt(this.look)
    this.camera.updateMatrixWorld()

    this.scene.fog = new Fog(0xb7c9ce, 140, 460)
    this.scene.add(new HemisphereLight(0xfff4e4, 0x6d8c96, 2.45))
    const fill = new DirectionalLight(0xf2f6f4, 1.85)
    fill.position.set(-0.35, 0.62, 0.7)
    this.scene.add(fill)
    const rim = new DirectionalLight(0xfff1d6, 0.8)
    rim.position.set(0.7, 0.35, -0.4)
    this.scene.add(rim)
    const cliffFill = new DirectionalLight(0xffe2c4, 2.4)
    cliffFill.position.set(0.15, 0.55, -0.85)
    this.scene.add(cliffFill)
    this.sunLight = new DirectionalLight(0xffe0b0, 3.8)
    this.sunLight.position.copy(SUN_DIR).multiplyScalar(78)
    this.sunLight.castShadow = !this.safeGpu
    const shadowRes = this.constrained ? 1024 : 2048
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes)
    this.sunLight.shadow.camera.near = 2
    this.sunLight.shadow.camera.far = 180
    this.sunLight.shadow.camera.left = -54
    this.sunLight.shadow.camera.right = 54
    this.sunLight.shadow.camera.top = 54
    this.sunLight.shadow.camera.bottom = -54
    this.sunLight.shadow.bias = -0.00025
    this.sunLight.shadow.normalBias = 0.018
    this.sunLight.shadow.intensity = 1
    this.scene.add(this.sunLight)
    this.scene.add(this.sunLight.target)

    this.sky = new Mesh(
      new SphereGeometry(280, 48, 28),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        uniforms: { uSunDir: { value: SUN_DIR.clone() } },
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
      }),
    )
    this.scene.add(this.sky)
    this.buildEnvironment()

    const mobile = this.constrained
    const segmentsX = mobile ? 140 : 220
    const segmentsZ = mobile ? 160 : 250
    const geometry = makeOceanGeometry(segmentsX, segmentsZ)
    this.material = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCount: { value: 0 },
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
        uLoft: { value: 1 },
        uShadowMap: { value: null },
        uShadowMatrix: { value: new Matrix4() },
        uShadowOn: { value: 0 },
        uShadowMapSize: { value: new Vector2(2048, 2048) },
        uReflect: { value: null },
        uReflectOn: { value: 0 },
        uReflectMatrix: { value: new Matrix4() },
        uStroke: { value: 0 },
        uCoach: { value: options.hints ? 1 : 0 },
        uCoachX: { value: 0 },
        uCoachZ: { value: 0 },
        uCoachPeel: { value: 1 },
        uCoachKind: { value: 0 },
      },
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
    })
    this.material.toneMapped = true
    this.water = new Mesh(geometry, this.material)
    this.scene.add(this.water)

    const lipCount = (LIP_X + 1) * (LIP_Y + 1) * LIP_SHELLS
    const lipGeo = new BufferGeometry()
    lipGeo.setAttribute('position', new BufferAttribute(new Float32Array(lipCount * 3), 3))
    lipGeo.setAttribute('uv', new BufferAttribute(new Float32Array(lipCount * 2), 2))
    lipGeo.setAttribute('normal', new BufferAttribute(new Float32Array(lipCount * 3), 3))
    this.lipBreak = new Float32Array(lipCount)
    lipGeo.setAttribute('aBreak', new BufferAttribute(this.lipBreak, 1))
    this.lipShow = new Float32Array(lipCount)
    lipGeo.setAttribute('aShow', new BufferAttribute(this.lipShow, 1))
    this.lipFace = new Float32Array(lipCount)
    lipGeo.setAttribute('aFace', new BufferAttribute(this.lipFace, 1))
    this.lipBand = new Float32Array(lipCount)
    lipGeo.setAttribute('aLip', new BufferAttribute(this.lipBand, 1))
    lipGeo.setIndex(this.lipIndices())
    this.lip = new Mesh(
      lipGeo,
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSunDir: { value: SUN_DIR.clone() },
          uCameraPos: { value: new Vector3() },
          uShadowMap: { value: null },
          uShadowMatrix: { value: new Matrix4() },
          uShadowOn: { value: 0 },
          uShadowMapSize: { value: new Vector2(2048, 2048) },
        },
        vertexShader: lipVertex,
        fragmentShader: lipFragment,
        transparent: false,
        depthWrite: true,
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
    )
    this.lip.frustumCulled = false
    this.lip.castShadow = true
    this.lip.receiveShadow = true
    this.lip.customDepthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
    this.lip.renderOrder = 1
    this.scene.add(this.lip)

    this.coast = buildCoast()
    this.scene.add(this.coast)
    this.buildSurfer()
    this.scene.add(this.surfer)
    this.post = createPostFx(this.renderer, this.scene, this.camera, this.safeGpu)
    this.guardShaders()

    this.sprayMapTex = makeSprayTexture()
    this.spray = createSprayField(360, this.sprayMapTex, 0xf4fbf8, false)
    this.scene.add(this.spray.mesh)
    this.bubbleMat = new MeshBasicMaterial({
      color: 0xf4fbf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
    this.buildBubbles()
    this.scene.add(this.bubbles)

    this.lipSpray = createSprayField(560, this.sprayMapTex, 0xf7fbf8, false)
    this.scene.add(this.lipSpray.mesh)
    this.mist = createSprayField(320, this.sprayMapTex, 0xe7f2f0, true)
    this.scene.add(this.mist.mesh)
    this.curtain = createLipCurtain()
    this.scene.add(this.curtain.mesh)

    this.wake = new Mesh(
      new BufferGeometry(),
      new MeshBasicMaterial({
        color: 0xd7efe8,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: DoubleSide,
      }),
    )
    this.wake.frustumCulled = false
    this.scene.add(this.wake)

    this.bind()
    this.resize()
    if (import.meta.env.DEV) this.exposeDebug()
  }

  setHints(hints: boolean) {
    this.hints = hints
    this.material.uniforms.uCoach.value = hints ? 1 : 0
  }

  setSound(sound: boolean) {
    this.audio.setEnabled(sound)
  }

  setLabels(labels: Labels) {
    this.labels = labels
  }

  setStick(x: number, y: number) {
    this.stick.x = x
    this.stick.y = y
  }

  setPaddle(held: boolean) {
    this.paddleHeld = held
  }

  pressPopup() {
    if (this.state === 'debrief') {
      this.skipDebrief()
      return
    }
    this.popupPressed = true
  }

  pressDuck() {
    this.duckPressed = true
  }

  pressPump() {
    this.pumpPressed = true
  }

  pressKick() {
    this.kickPressed = true
  }

  start() {
    this.running = true
    this.last = performance.now()
    void this.audio.unlock()
    this.raf = requestAnimationFrame(this.tick)
    this.emitHud()
  }

  dispose() {
    this.running = false
    cancelAnimationFrame(this.raf)
    this.unbind()
    this.audio.dispose()
    this.renderer.dispose()
    this.post.dispose()
    this.envMap?.dispose()
    this.sunLight.shadow.map?.dispose()
    this.material.dispose()
    this.water.geometry.dispose()
    this.lip.geometry.dispose()
    ;(this.lip.material as Material).dispose()
    this.lip.customDepthMaterial?.dispose()
    this.sky.geometry.dispose()
    ;(this.sky.material as Material).dispose()
    this.disposeObject(this.coast)
    this.disposeObject(this.surfer)
    this.disposeObject(this.bubbles)
    this.bubbleMat.dispose()
    this.spray.mesh.geometry.dispose()
    this.lipSpray.mesh.geometry.dispose()
    this.mist.mesh.geometry.dispose()
    ;(this.spray.mesh.material as Material).dispose()
    ;(this.lipSpray.mesh.material as Material).dispose()
    ;(this.mist.mesh.material as Material).dispose()
    this.curtain.mesh.geometry.dispose()
    ;(this.curtain.mesh.material as Material).dispose()
    this.sprayMapTex.dispose()
    this.wake.geometry.dispose()
    ;(this.wake.material as Material).dispose()
    this.reflectTarget.dispose()
    const host = window as Window & { __peakread?: { owner?: SurferGame } }
    if (host.__peakread?.owner === this) delete host.__peakread
  }

  private disposeObject(root: Object3D) {
    root.traverse((child) => {
      const mesh = child as Mesh
      if (mesh.geometry) mesh.geometry.dispose()
      const material = mesh.material
      const disposeMaterial = (item: Material) => {
        const mapped = item as MeshStandardMaterial
        mapped.map?.dispose()
        mapped.normalMap?.dispose()
        mapped.roughnessMap?.dispose()
        item.dispose()
      }
      if (Array.isArray(material)) material.forEach(disposeMaterial)
      else if (material) disposeMaterial(material)
    })
  }

  endFree() {
    if (this.mode !== 'free' || this.ended) return
    this.finish()
  }

  skipDebrief() {
    if (this.state !== 'debrief') return
    this.debriefUntil = 0
  }

  private exposeDebug() {
    ;(window as Window & { __peakread?: unknown }).__peakread = {
      owner: this,
      snapshot: () => ({
        x: this.x,
        z: this.z,
        vx: this.vx,
        vz: this.vz,
        state: this.state,
        stamina: this.stamina,
        readiness: this.readiness,
        score: this.score,
        rides: this.rides,
        smartPasses: this.smartPasses,
        wipeouts: this.wipeouts,
        wave: this.resolvedCount + 1,
        logs: this.logs,
        diving: this.diveTimer > 0,
        sprinting: this.sprinting,
        takeoffReady: this.takeoffReady(),
        kickTimer: this.kickTimer,
        cam: { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z },
        debugRig: this.rig
          ? {
              root: this.surfer.position.toArray(),
              same: this.rig.root === this.surfer,
              board: this.rig.board.getWorldPosition(new Vector3()).toArray(),
              stand: this.stand.getWorldPosition(new Vector3()).toArray(),
              surface: oceanSurface(this.x, this.z, this.time, this.waves),
              placed: this.surfer.userData.placed ?? null,
              placeCount: this.surfer.userData.placeCount ?? 0,
              placeError: this.surfer.userData.placeError ?? null,
              updateCount: this.surfer.userData.updateCount ?? 0,
              rideError: this.surfer.userData.rideError ?? null,
              standVisible: this.stand.visible,
              proneVisible: this.prone.visible,
            }
          : null,
        waves: this.waves.map((wave) => ({ ...wave })),
      }),
      freeze: () => {
        this.running = false
      },
      resume: () => {
        if (this.running || this.ended) return
        this.running = true
        this.last = performance.now()
        this.raf = requestAnimationFrame(this.tick)
      },
      catchWave: () => this.debugCatch(),
      holdBack: () => this.debugHoldBack(),
      enterCloseout: () => this.debugEnterCloseout(),
      place: (x: number, z: number) => {
        this.x = x
        this.z = z
        this.vx = 0
        this.vz = 0
      },
      skipDebrief: () => this.skipDebrief(),
      popup: () => this.tryPopup(false),
      duck: () => this.startDuckDive(),
      pump: () => {
        this.pumpPressed = true
      },
      kick: () => {
        this.kickPressed = true
      },
    }
  }

  private debugCatch() {
    const wave = this.nearestWave()
    if (!wave) return
    this.x = wave.peakX + (wave.kind === 'left' ? -1.6 : 1.6)
    this.z = wave.crestZ - 0.62
    this.readiness = 100
    this.tryPopup(true)
  }

  private debugHoldBack() {
    const wave = this.nearestWave()
    this.z = Math.max(LINEUP_Z + 6, (wave?.crestZ ?? LINEUP_Z) + 7.5)
    this.x = 0
    this.vz = 0
    this.vx = 0
  }

  private debugEnterCloseout() {
    const wave = this.nearestWave()
    if (!wave) return
    this.x = wave.peakX
    this.z = wave.crestZ - 0.6
  }

  private freeQueue(): WaveKind[] {
    const kinds: WaveKind[] = ['right', 'left', 'aframe', 'closeout']
    return Array.from({ length: 8 }, (_, i) => kinds[(i + 1) % kinds.length])
  }

  private buildEnvironment() {
    try {
      const pmrem = new PMREMGenerator(this.renderer)
      const envScene = new Scene()
      const envSky = this.sky.clone()
      envSky.material = (this.sky.material as Material).clone()
      envSky.geometry = this.sky.geometry.clone()
      envScene.add(envSky)
      const target = pmrem.fromScene(envScene, 0.02)
      this.envMap = target.texture
      this.scene.environment = this.envMap
      envSky.geometry.dispose()
      ;(envSky.material as Material).dispose()
      pmrem.dispose()
    } catch {
      this.scene.environment = null
      this.envMap = null
    }
  }

  private guardShaders() {
    try {
      this.renderer.compile(this.scene, this.camera)
    } catch {
      this.renderer.shadowMap.enabled = false
      this.material.uniforms.uShadowOn.value = 0
      ;(this.lip.material as ShaderMaterial).uniforms.uShadowOn.value = 0
      return
    }
    const gl = this.renderer.getContext()
    const materials = [this.material, this.lip.material as ShaderMaterial, this.sky.material as ShaderMaterial]
    const failed = materials.some((material) => {
      const program = (this.renderer.properties.get(material) as { currentProgram?: { program?: WebGLProgram } }).currentProgram?.program
      return program != null && !gl.getProgramParameter(program, gl.LINK_STATUS)
    })
    if (failed) {
      this.renderer.shadowMap.enabled = false
      this.material.uniforms.uShadowOn.value = 0
      ;(this.lip.material as ShaderMaterial).uniforms.uShadowOn.value = 0
    }
  }

  private narrowView() {
    const { width, height } = viewportSize(this.canvas)
    return this.constrained || width < 760 || height < 520
  }

  private lipIndices() {
    const cols = LIP_X + 1
    const rows = LIP_Y + 1
    const indices: number[] = []
    for (let shell = 0; shell < LIP_SHELLS; shell += 1) {
      const base = shell * cols * rows
      const lipRow = Math.round(LIP_Y * 0.56)
      for (let row = 0; row < LIP_Y; row += 1) {
        // The heightfield is the ride face. The loft mesh only indexes the thrown crest.
        if (row < lipRow) continue
        if (shell === 1 && row < lipRow) continue
        for (let col = 0; col < LIP_X; col += 1) {
          const a = base + row * cols + col
          const b = a + 1
          const c = a + cols
          const d = c + 1
          if (shell === 0) indices.push(a, c, b, b, c, d)
          else indices.push(a, b, c, b, d, c)
        }
      }
    }
    return indices
  }

  private buildSurfer() {
    const rig = buildSurferRig()
    this.rig = rig
    this.surfer = rig.root
    this.prone = rig.prone
    this.stand = rig.stand
  }

  private bind() {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('resize', this.resize)
    window.addEventListener('orientationchange', this.resize)
    window.visualViewport?.addEventListener('resize', this.resize)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
  }

  private unbind() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('resize', this.resize)
    window.removeEventListener('orientationchange', this.resize)
    window.visualViewport?.removeEventListener('resize', this.resize)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
  }

  private onKeyDown = (event: KeyboardEvent) => {
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase()
    const code = event.code
    if (
      ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd', 'shift', 'j', 'k', 'e', 'c', 'q', 'x'].includes(
        key,
      ) ||
      ['Space', 'ShiftLeft', 'ShiftRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'KeyE', 'KeyC', 'KeyQ', 'KeyX'].includes(
        code,
      )
    ) {
      event.preventDefault()
    }
    this.keys.add(key)
    if (code === 'KeyW' || code === 'ArrowUp') this.keys.add('w')
    if (code === 'KeyS' || code === 'ArrowDown') this.keys.add('s')
    if (code === 'KeyA' || code === 'ArrowLeft') this.keys.add('a')
    if (code === 'KeyD' || code === 'ArrowRight') this.keys.add('d')
    if (event.repeat) {
      void this.audio.unlock()
      return
    }
    if (key === 'shift' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.shiftHeld = true
      this.onSprintDown()
    }
    if (key === 'j' || code === 'KeyJ') {
      this.jHeld = true
      this.onSprintDown()
    }
    if (key === ' ' || key === 'k' || code === 'Space' || code === 'KeyK') this.pressPopup()
    if (key === 'e' || key === 'c' || code === 'KeyE' || code === 'KeyC') this.pressDuck()
    if (key === 'q' || key === 'x' || code === 'KeyQ' || code === 'KeyX') this.pressKick()
    void this.audio.unlock()
  }

  private onKeyUp = (event: KeyboardEvent) => {
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase()
    const code = event.code
    this.keys.delete(key)
    if (code === 'KeyW' || code === 'ArrowUp') this.keys.delete('w')
    if (code === 'KeyS' || code === 'ArrowDown') this.keys.delete('s')
    if (code === 'KeyA' || code === 'ArrowLeft') this.keys.delete('a')
    if (code === 'KeyD' || code === 'ArrowRight') this.keys.delete('d')
    if (key === 'shift' || code === 'ShiftLeft' || code === 'ShiftRight') this.shiftHeld = false
    if (key === 'j' || code === 'KeyJ') this.jHeld = false
    this.syncPaddleHold()
  }

  private onSprintDown() {
    if (this.state === 'ride') this.pressPump()
    else this.syncPaddleHold()
  }

  private syncPaddleHold() {
    this.paddleHeld = this.state !== 'ride' && (this.shiftHeld || this.jHeld)
  }

  private onPointerDown = () => {
    if (this.state === 'debrief') this.skipDebrief()
    void this.audio.unlock()
  }

  private resize = () => {
    const { width, height } = viewportSize(this.canvas)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / Math.max(1, height)
    this.camera.updateProjectionMatrix()
    this.post.setSize(width, height, this.renderer.getPixelRatio())
  }

  private tick = (now: number) => {
    if (!this.running) return
    const raw = Math.max(0, (now - this.last) / 1000)
    this.frameMs = this.frameMs * 0.9 + raw * 1000 * 0.1
    this.last = now
    this.adaptQuality()
    let remaining = Math.min(0.5, raw)
    while (remaining > 0) {
      const dt = Math.min(1 / 30, remaining)
      this.time += dt
      this.update(dt, now)
      remaining -= dt
    }
    this.syncUniforms()
    this.updateLip()
    this.updateWake()
    this.updateSunScreen()
    this.post.setTime(this.time)
    if (!this.safeGpu) this.renderReflection()
    this.post.render()
    this.raf = requestAnimationFrame(this.tick)
  }

  private adaptQuality() {
    const mobile = this.constrained
    const cap = mobile ? 1 : 1.15
    const floor = mobile ? 0.7 : 0.75
    const current = this.renderer.getPixelRatio()
    let next = current
    if (this.frameMs > 24 && current > floor) next = Math.max(floor, current - 0.1)
    else if (this.frameMs < 17 && current < cap) next = Math.min(cap, current + 0.04)
    this.post.setQuality(this.frameMs < 42)
    this.renderer.shadowMap.enabled = !this.safeGpu
    if (Math.abs(next - current) > 0.01) {
      this.renderer.setPixelRatio(next)
      this.resize()
    }
  }

  private updateSunScreen() {
    this.sunWorld.copy(this.camera.position).addScaledVector(SUN_DIR, 180)
    this.sunWorld.project(this.camera)
    this.sunUv.set(this.sunWorld.x * 0.5 + 0.5, this.sunWorld.y * 0.5 + 0.5)
    const visible = this.sunWorld.z < 1 && this.sunUv.x > -0.1 && this.sunUv.x < 1.1 && this.sunUv.y > -0.1 && this.sunUv.y < 1.1
    this.post.setSun(this.sunUv, visible ? 1 : 0.15)
    this.sunLight.target.position.set(this.x, 0, this.z)
    this.sunLight.position.copy(this.sunLight.target.position).addScaledVector(SUN_DIR, 64)
    this.sunLight.shadow.camera.updateProjectionMatrix()
    this.sky.position.copy(this.camera.position)
    const shadow = this.sunLight.shadow
    const shadowMap = shadow.map?.depthTexture ?? shadow.map?.texture ?? null
    if (shadowMap) {
      this.material.uniforms.uShadowMap.value = shadowMap
      this.material.uniforms.uShadowMatrix.value.copy(shadow.matrix)
      this.material.uniforms.uShadowOn.value = 1
      this.material.uniforms.uShadowMapSize.value.set(shadow.mapSize.x, shadow.mapSize.y)
      const lipMat = this.lip.material as ShaderMaterial
      lipMat.uniforms.uShadowMap.value = shadowMap
      lipMat.uniforms.uShadowMatrix.value.copy(shadow.matrix)
      lipMat.uniforms.uShadowOn.value = 1
      lipMat.uniforms.uShadowMapSize.value.set(shadow.mapSize.x, shadow.mapSize.y)
    }
  }

  private renderReflection() {
    const waterY = 0.2
    this.reflectCam.fov = this.camera.fov
    this.reflectCam.aspect = this.camera.aspect
    this.reflectCam.position.set(this.camera.position.x, waterY * 2 - this.camera.position.y, this.camera.position.z)
    this.reflectCam.up.set(0, -1, 0)
    this.reflectCam.lookAt(this.look.x, waterY * 2 - this.look.y, this.look.z)
    this.reflectCam.updateMatrixWorld()
    this.reflectCam.updateProjectionMatrix()
    const lipWas = this.lip.visible
    const shadowWas = this.material.uniforms.uShadowOn.value
    const reflectWas = this.material.uniforms.uReflectOn.value
    this.material.uniforms.uShadowOn.value = 0
    this.material.uniforms.uReflectOn.value = 0
    this.water.visible = false
    this.lip.visible = false
    this.renderer.setRenderTarget(this.reflectTarget)
    this.renderer.clear()
    this.renderer.render(this.scene, this.reflectCam)
    this.renderer.setRenderTarget(null)
    this.water.visible = true
    this.lip.visible = lipWas
    this.material.uniforms.uShadowOn.value = shadowWas
    this.material.uniforms.uReflectOn.value = reflectWas
    this.reflectMatrix.multiplyMatrices(this.reflectCam.projectionMatrix, this.reflectCam.matrixWorldInverse)
    this.material.uniforms.uReflect.value = this.reflectTarget.texture
    this.material.uniforms.uReflectMatrix.value.copy(this.reflectMatrix)
    this.material.uniforms.uReflectOn.value = this.safeGpu ? 0.0 : 1.0
  }

  private stepOcean(dt: number) {
    for (const wave of this.waves) {
      stepWave(wave, dt)
      if (wave.resolved) {
        wave.amp = Math.max(0, wave.amp - dt * 2.6)
        if (wave.amp < 0.18 || wave.crestZ < Math.min(this.z - 10, 2)) wave.active = false
      }
    }
    this.waves = this.waves.filter((wave) => wave.active && wave.crestZ > -8)
  }

  private update(dt: number, now: number) {
    this.shake = Math.max(0, this.shake - dt * 1.8)
    this.stepOcean(dt)

    if (this.state === 'debrief') {
      this.floatSurfer(dt)
      this.placeSurfer(dt)
      this.updateBubbles()
      this.updateCamera(dt)
      this.updateSpray(this.spray, dt, 1.15)
      this.updateLipSpray(dt)
      this.updateMist(dt)
      if (now >= this.debriefUntil) this.advanceAfterDebrief()
      this.hudClock += dt
      if (this.hudClock > 0.08) {
        this.hudClock = 0
        this.emitHud()
      }
      return
    }

    this.spawnCooldown -= dt
    if (this.spawnCooldown <= 0 && this.waves.length === 0) {
      this.spawnNext()
    }

    this.surfer.userData.updateCount = (this.surfer.userData.updateCount ?? 0) + 1
    try {
      if (this.state === 'wipeout') this.updateWipeout(dt)
      else if (this.state === 'ride') this.updateRide(dt)
      else this.updatePaddle(dt)
    } catch (error) {
      this.surfer.userData.rideError = error instanceof Error ? error.stack ?? error.message : String(error)
    }

    this.resolvePasses()
    this.placeSurfer(dt)
    this.updateBubbles()
    this.updateCamera(dt)
    this.updateSpray(this.spray, dt, 1.15)
    this.updateLipSpray(dt)
    this.updateMist(dt)
    this.audio.setRush(this.state === 'ride' ? 0.08 + Math.hypot(this.vx, this.vz) * 0.01 : 0.015)

    this.popupPressed = false
    this.duckPressed = false
    this.pumpPressed = false
    this.kickPressed = false
    this.hudClock += dt
    if (this.hudClock > 0.08) {
      this.hudClock = 0
      this.emitHud()
    }
  }

  private floatSurfer(dt: number) {
    this.applySwellForces(dt, 0.85)
    this.vx *= Math.max(0, 1 - dt * 1.4)
    this.vz *= Math.max(0, 1 - dt * 1.4)
    const guidedX = guideBound(this.x, this.vx, -PADDLE_X, PADDLE_X, dt)
    const guidedZ = guideBound(this.z, this.vz, PADDLE_Z_MIN, PADDLE_Z_MAX, dt)
    this.x = guidedX.pos
    this.vx = guidedX.vel
    this.z = guidedZ.pos
    this.vz = guidedZ.vel
  }

  private spawnNext() {
    if (this.mode === 'daily' && this.resolvedCount >= this.queue.length) {
      this.finish()
      return
    }
    const index = this.resolvedCount
    const kind = this.queue[index % this.queue.length]
    const wave = makeWave(kind, peakFor(kind, index))
    wave.amp = baseAmp(kind) * 0.7
    wave.crestZ = spawnCrestZ(this.z, SPAWN_Z)
    this.waves.push(wave)
    this.spawnCooldown = 99
    if (!this.placed) {
      this.x = wave.peakX * 0.42
      this.z = LINEUP_Z
      this.vx = 0
      this.vz = 0
      this.heading = 0
      this.placed = true
    }
    this.readiness = 0
    this.waveScoreMark = this.score
    this.lastResolved = null
    this.diveTimer = 0
    this.diveCooldown = 0
    this.diveClearLeft = 0
    this.insideClock = 0
    this.caughtInside = false
    this.closeoutInside = false
    this.pumpBlend = 0
    this.kickTimer = 0
    this.sprinting = false
    this.paddleHeld = this.shiftHeld || this.jHeld
  }

  private inputVector() {
    let ax = this.stick.x
    let ay = this.stick.y
    if (this.keys.has('a') || this.keys.has('arrowleft')) ax -= 1
    if (this.keys.has('d') || this.keys.has('arrowright')) ax += 1
    if (this.keys.has('w') || this.keys.has('arrowup')) ay += 1
    if (this.keys.has('s') || this.keys.has('arrowdown')) ay -= 1
    const len = Math.hypot(ax, ay)
    if (len > 1) {
      ax /= len
      ay /= len
    }
    return { x: ax, y: ay }
  }

  /** Screen-right and screen-forward on the water, from the active camera. */
  private screenMove(strafe: number, thrust: number) {
    const forward = new Vector3()
    this.camera.getWorldDirection(forward)
    forward.y = 0
    if (forward.lengthSq() < 1e-5) {
      forward.set(this.look.x - this.camera.position.x, 0, this.look.z - this.camera.position.z)
    }
    if (forward.lengthSq() < 1e-5) forward.set(0, 0, 1)
    forward.normalize()
    const rightX = -forward.z
    const rightZ = forward.x
    return {
      x: rightX * strafe + forward.x * thrust,
      z: rightZ * strafe + forward.z * thrust,
    }
  }

  private updatePaddle(dt: number) {
    this.diveCooldown = Math.max(0, this.diveCooldown - dt)
    if (this.diveTimer > 0) this.diveTimer = Math.max(0, this.diveTimer - dt)
    if (this.diveClearLeft > 0) this.diveClearLeft = Math.max(0, this.diveClearLeft - dt)
    if (this.duckPressed) this.startDuckDive()

    const input = this.inputVector()
    const diving = this.diveTimer > 0
    this.sprinting = this.paddleHeld && this.stamina > 1 && !diving
    if (this.sprinting && Math.hypot(input.x, input.y) < 0.18) input.y = 1
    const move = this.screenMove(input.x, input.y)
    const speed = diving ? 3.4 : this.sprinting ? 10.6 : 6.6
    const idle = Math.hypot(input.x, input.y) < 0.08 && !this.sprinting
    const accel = Math.min(1, dt * (idle ? 2.4 : 8.5))
    this.vx += (move.x * speed - this.vx) * accel
    this.vz += (move.z * speed - this.vz) * accel
    this.applySwellForces(dt, idle ? 1.05 : 0.72)
    if (idle && !diving) {
      this.vx *= Math.max(0, 1 - dt * 1.6)
      this.vz *= Math.max(0, 1 - dt * 1.6)
    }
    const holdingWave = this.nearestWave()
    const paddlingIn = input.y < -0.18
    if (holdingWave?.kind === 'closeout' && this.z >= 34.6 && !paddlingIn && !diving) {
      // Holding outside around z=38 stays safe even after the sprint stops and the swell drifts.
      if (this.vz < 0.45) this.vz *= 0.02
      if (this.z < 38.6) this.vz += (38.6 - this.z) * dt * 8.2
      this.z = Math.max(this.z, 37.4)
    }
    const guidedX = guideBound(this.x, this.vx, -PADDLE_X, PADDLE_X, dt)
    const guidedZ = guideBound(this.z, this.vz, PADDLE_Z_MIN, PADDLE_Z_MAX, dt)
    this.x = guidedX.pos
    this.vx = guidedX.vel
    this.z = guidedZ.pos
    this.vz = guidedZ.vel
    if (Math.hypot(this.vx, this.vz) > 0.4) this.heading = Math.atan2(this.vx, this.vz)

    if (diving) {
      this.paddleClock += dt
      if (this.paddleClock > 0.12) {
        this.paddleClock = 0
        this.burstBubbles()
      }
    } else if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 16)
      this.paddleClock += dt
      if (this.paddleClock > 0.18) {
        this.paddleClock = 0
        this.audio.paddle()
      }
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 7)
    }

    const wave = this.nearestWave()
    if (wave) {
      const nearPeak = Math.hypot(this.x - wave.peakX, this.z - wave.crestZ) < 4.6
      const approaching = wave.crestZ - this.z < 8.4 && wave.crestZ - this.z > -1.2
      if (nearPeak && approaching) this.readiness = Math.min(100, this.readiness + dt * (this.sprinting ? 46 : 22))
      else this.readiness = Math.max(0, this.readiness - dt * 10)
    }

    this.checkCaughtInside(dt)
    if (this.popupPressed) this.tryPopup(false)
  }

  private applySwellForces(dt: number, scale = 1) {
    const body = { x: this.x, z: this.z, vx: this.vx, vz: this.vz }
    integrateSwell(body, this.time, this.waves, dt, scale)
    this.vx = body.vx
    this.vz = body.vz
  }

  private startDuckDive() {
    if (this.state !== 'paddle' || this.diveTimer > 0 || this.diveCooldown > 0 || this.stamina < 8) return
    this.diveTimer = DIVE_DURATION
    this.diveCooldown = DIVE_COOLDOWN
    this.diveClearLeft = DIVE_CLEAR
    this.stamina = Math.max(0, this.stamina - 11)
    this.vz *= 0.82
    this.vx *= 0.86
    this.audio.dive()
    this.burstBubbles()
  }

  private checkCaughtInside(dt: number) {
    const wave = this.nearestWave()
    if (!wave) return
    if (this.duckPressed) this.startDuckDive()
    const diving = diveClearsWhitewater(this.diveClearLeft)
    const distCrest = Math.abs(wave.crestZ - this.z)
    const foam = oceanFoam(this.x, this.z, this.waves)
    const closeoutOpts = {
      surferZ: this.z,
      crestZ: wave.crestZ,
      jack: wave.jack,
      breakT: wave.breakT,
      diving,
    }
    const closeoutCaught = wave.kind === 'closeout' && closeoutWipes(closeoutOpts)
    // A hitch can carry the crest past a surfer who was inside on the previous sample.
    const sweptCaught =
      wave.kind === 'closeout' &&
      closeoutWipes({ ...closeoutOpts, crestZ: wave.crestZ + waveTravelSpeed(wave) * dt })
    const foamCaught = foam > 0.72 && wave.breakT > 0.18 && distCrest < 2.5
    if (diving) {
      this.insideClock = 0
      this.caughtInside = false
      this.closeoutInside = false
      return
    }
    if (wave.kind === 'closeout' && holdingOutside(this.z, wave.crestZ)) {
      this.insideClock = 0
      this.caughtInside = false
      this.closeoutInside = false
      // A stopped hold outside should not drift into the pitch on the next swell pulse.
      if (this.z >= 37.2 && this.vz < 0) this.vz *= 0.35
      return
    }
    if (closeoutCaught || sweptCaught) this.closeoutInside = true
    if (this.takeoffReady() || (!closeoutCaught && !foamCaught)) {
      this.insideClock = 0
      return
    }
    this.caughtInside = true
    // A short grace lets a late duck under the lip start before the wipe lands.
    this.insideClock += dt
    if (this.insideClock <= LATE_DIVE_GRACE) return
    this.wipe(closeoutCaught ? this.labels.closeoutWipe : this.labels.latePopup)
  }

  private takeoffReady() {
    const wave = this.nearestWave()
    if (!wave || wave.kind === 'closeout' || this.state !== 'paddle') return false
    const distCrest = wave.crestZ - this.z
    const distPeak = Math.abs(this.x - wave.peakX)
    return distCrest < 5.4 && distCrest > -0.9 && wave.jack > 0.4 && distPeak <= 5.6
  }

  private tryPopup(force: boolean) {
    const wave = this.nearestWave()
    if (!wave || this.state !== 'paddle') return
    if (this.diveTimer > 0 && !force) return
    if (wave.kind === 'closeout') {
      if (force || (wave.jack > 0.45 && Math.abs(wave.crestZ - this.z) < 5)) this.wipe(this.labels.closeoutWipe)
      return
    }
    const distPeak = Math.abs(this.x - wave.peakX)
    const distCrest = wave.crestZ - this.z
    const inWindow = this.takeoffReady()
    if (!force && !inWindow) {
      this.toast(this.labels.tooEarlyPocket)
      this.vx *= 0.62
      this.vz *= 0.62
      this.stamina = Math.max(0, this.stamina - 4)
      return
    }
    if (!force && distPeak > 5.4) {
      this.toast(this.labels.tooEarlyPocket)
      this.vx *= 0.62
      this.vz *= 0.62
      return
    }
    // A late popup from just behind the peak still drops onto the face.
    if (this.z > wave.crestZ - 0.45) this.z = wave.crestZ - 0.62
    const sweet =
      force ||
      (distCrest < 3.2 && distCrest > 0.15 && distPeak < 3.1 && wave.jack > 0.52 && this.readiness >= 18)
    this.state = 'ride'
    this.rideWave = wave
    this.rideDir = wave.kind === 'left' ? -1 : wave.kind === 'aframe' ? (this.x >= wave.peakX ? 1 : -1) : 1
    this.heading = Math.atan2(this.rideDir * 0.72, -1)
    this.vx = this.rideDir * 1.6
    this.vz = -3.2
    const takeoff = oceanSurface(this.x, this.z, this.time, this.waves)
    const narrowTakeoff = this.narrowView()
    const lens = this.rideLens(takeoff, wave, narrowTakeoff)
    this.camera.position.set(lens.x, lens.y, lens.z)
    this.look.set(lens.lookX, lens.lookY, lens.lookZ)
    this.camera.lookAt(this.look)
    this.rideTime = 0
    this.pocketTime = 0
    this.popupBlend = 0
    this.diveTimer = 0
    this.kickTimer = 0
    this.pumpBlend = 0
    this.paddleHeld = false
    this.sprinting = false
    const readyScore = this.readiness
    this.readiness = 0
    this.score += 40 + Math.round(readyScore * 0.35) + (sweet ? 80 : 0)
    this.shake = 0.28
    this.audio.whoosh()
    this.audio.chime()
    this.burstSpray(0.7)
    if (sweet) this.toast(this.labels.cleanDrop)
    this.emitHud()
  }

  private updateRide(dt: number) {
    const wave = this.rideWave
    if (!wave) {
      this.state = 'paddle'
      return
    }
    this.rideTime += dt
    this.popupBlend = Math.min(1, this.popupBlend + dt * 4.4)
    this.pumpBlend = Math.max(0, this.pumpBlend - dt * 3.4)
    const input = this.inputVector()
    const pocket = pocketPoint(wave, this.rideDir)
    const slope = oceanNormal(this.x, this.z, this.time, this.waves)
    const cameraForward = new Vector3()
    this.camera.getWorldDirection(cameraForward)
    const prevX = this.x
    const prevZ = this.z
    const next = stepRide(
      { x: this.x, z: this.z, vx: this.vx, vz: this.vz, heading: this.heading },
      { strafe: input.x, thrust: input.y },
      { x: cameraForward.x, z: cameraForward.z },
      { x: slope.x, z: slope.z },
      wave.crestZ,
      dt,
      -waveTravelSpeed(wave),
      pocket.x,
    )
    this.vx = next.vx
    this.vz = next.vz
    this.heading = next.heading
    this.x = prevX
    this.z = prevZ
    if (this.pumpPressed) this.applyPump()
    if (this.kickPressed && this.kickTimer <= 0) {
      this.kickTimer = 0.46
      this.audio.whoosh()
    }
    if (this.kickTimer > 0) {
      this.kickTimer = Math.max(0, this.kickTimer - dt)
      this.vz += 9.5 * dt
      this.heading += (Math.PI - this.heading) * Math.min(1, dt * 6)
      if (this.kickTimer <= 0) {
        this.finishRide(true)
        return
      }
    }
    const guidedX = guideBound(this.x, this.vx, -RIDE_X, RIDE_X, dt)
    const guidedZ = guideBound(this.z, this.vz, RIDE_Z_MIN, RIDE_Z_MAX, dt)
    this.x = guidedX.pos
    this.vx = guidedX.vel
    this.z = guidedZ.pos
    this.vz = guidedZ.vel

    const foam = oceanFoam(this.x, this.z, this.waves)
    const pocketDist = Math.hypot(this.x - pocket.x, this.z - pocket.z)
    const open = isOpenShoulder(wave, this.x, this.rideDir)
    if (pocketDist < 3.4 && open && foam < 0.5) {
      this.pocketTime += dt
      this.score += dt * (36 + Math.min(28, this.pocketTime * 8))
      if (Math.random() < dt * 8) this.audio.carve()
      this.emitRailSpray()
    }
    const carving = Math.abs(this.inputVector().x) > 0.2
    // A short rail carve can brush the shoulder without the lip immediately pitching the rider.
    const lipLimit = carving && this.rideTime < 1.8 ? 0.9 : 0.78
    if (foam > lipLimit || (!open && this.rideTime > (carving ? 2.15 : 1.15) && foam > 0.34)) {
      this.wipe(wave.kind === 'closeout' ? this.labels.closeoutWipe : this.labels.latePopup)
      return
    }
    const shoulderEnd = wave.kind === 'aframe' ? 16 : 20
    if (Math.abs(this.x - wave.peakX) > shoulderEnd || this.rideTime > 8.6 || wave.crestZ < 6) this.finishRide(false)
  }

  private finishRide(kick: boolean) {
    const wave = this.rideWave
    const gained = Math.round(90 + this.pocketTime * 52)
    this.score += gained
    this.rides += 1
    if (wave) {
      wave.resolved = true
      this.lastResolved = wave
    }
    const label =
      wave?.kind === 'left' ? this.labels.cleanLeft : wave?.kind === 'aframe' ? this.labels.cleanAframe : this.labels.cleanRight
    this.kickTimer = 0
    this.toast(`${kick ? this.labels.kickout : label} +${gained}`)
    this.audio.chime()
    this.state = 'paddle'
    this.rideWave = null
    this.beginDebrief('ride')
  }

  private wipe(reason: string) {
    if (this.state === 'wipeout' || this.state === 'debrief') return
    this.state = 'wipeout'
    this.wipeTimer = 1.45
    this.diveTimer = 0
    this.kickTimer = 0
    this.sprinting = false
    this.shake = 0.7
    this.wipeouts += 1
    this.stamina = Math.max(20, this.stamina - 18)
    const wave = this.rideWave ?? this.nearestWave()
    if (wave && !wave.resolved) {
      wave.resolved = true
      this.lastResolved = wave
    }
    this.rideWave = null
    this.toast(reason)
    this.audio.crash()
    this.burstSpray(1)
    this.emitHud()
  }

  private updateWipeout(dt: number) {
    this.wipeTimer -= dt
    this.z -= 2.4 * dt
    this.x += Math.sin(this.time * 14) * dt * 1.5
    if (this.wipeTimer <= 0) {
      this.state = 'paddle'
      const guidedX = guideBound(this.x, 0, -PADDLE_X, PADDLE_X, 1)
      const guidedZ = guideBound(this.z, 0, PADDLE_Z_MIN, PADDLE_Z_MAX, 1)
      this.x = guidedX.pos
      this.z = guidedZ.pos
      this.vz = 0
      this.vx = 0
      this.beginDebrief('wipeout')
    }
  }

  private resolvePasses() {
    if (this.state === 'ride' || this.state === 'wipeout' || this.state === 'debrief') return
    for (const wave of this.waves) {
      if (!wave.active || wave.resolved) continue
      const passed = wave.crestZ < this.z - 1.6 || (wave.crestZ < BREAK_Z - 2.2 && wave.breakT > 0.7)
      if (!passed) continue
      wave.resolved = true
      this.lastResolved = wave
      if (wave.kind === 'closeout' && (this.caughtInside || this.closeoutInside) && this.diveClearLeft <= 0 && this.diveTimer <= 0) {
        this.wipe(this.labels.closeoutWipe)
      } else if (
        wave.kind === 'closeout' &&
        closeoutSmartPass({ surferZ: this.z, crestZ: wave.crestZ, diving: this.diveClearLeft > 0 || this.diveTimer > 0 })
      ) {
        this.score += 150
        this.smartPasses += 1
        this.stamina = Math.min(100, this.stamina + 12)
        this.toast(`${this.labels.smartPass} +150`)
        this.audio.passChime()
        this.beginDebrief('pass')
      } else {
        this.toast(this.labels.missed)
        this.beginDebrief('miss')
      }
    }
  }

  private beginDebrief(outcome: WaveOutcome) {
    const current = this.queue[this.resolvedCount]
    const log: WaveLog = {
      kind: this.lastResolved?.kind ?? current ?? 'right',
      outcome,
      flow: Math.max(0, Math.round(this.score - this.waveScoreMark)),
    }
    this.logs.push(log)
    this.resolvedCount += 1
    this.debrief = log
    this.state = 'debrief'
    this.diveTimer = 0
    this.kickTimer = 0
    this.sprinting = false
    this.paddleHeld = false
    this.debriefUntil = performance.now() + 4200
    this.emitHud()
  }

  private advanceAfterDebrief() {
    this.debrief = null
    this.state = 'paddle'
    this.stamina = Math.min(100, this.stamina + 16)
    if (this.mode === 'daily' && this.resolvedCount >= this.queue.length) {
      this.finish()
      return
    }
    this.spawnCooldown = 0.45
    this.emitHud()
  }

  private nearestWave() {
    let best: LiveWave | null = null
    let bestDist = 999
    for (const wave of this.waves) {
      if (!wave.active || wave.resolved) continue
      const dist = Math.abs(wave.crestZ - this.z)
      if (dist < bestDist) {
        best = wave
        bestDist = dist
      }
    }
    return best
  }

  private placeSurfer(dt: number) {
    try {
      this.placeSurferInner(dt)
      this.surfer.userData.placeCount = (this.surfer.userData.placeCount ?? 0) + 1
      this.surfer.userData.placeError = null
    } catch (error) {
      this.surfer.userData.placeError = error instanceof Error ? error.message : String(error)
    }
  }

  private placeSurferInner(dt: number) {
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    const n = oceanNormal(this.x, this.z, this.time, this.waves)
    const diving = this.diveTimer > 0
    const plunge = diving ? Math.sin((1 - this.diveTimer / DIVE_DURATION) * Math.PI) : 0
    this.surfer.position.set(surface.x, surface.y + 0.09 - plunge * 0.72, surface.z)
    this.surfer.userData.placed = { x: surface.x, y: surface.y, z: surface.z, px: this.x, pz: this.z }
    this.surfer.rotation.y = this.heading
    const riding = this.state === 'ride' || (this.state === 'debrief' && this.popupBlend > 0.5)
    this.prone.visible = !riding
    this.stand.visible = riding
    this.stand.position.y = riding ? (1 - this.popupBlend) * -0.08 - this.pumpBlend * 0.1 : 0
    this.stand.scale.set(1, 1, 1)
    const strokeRate = this.sprinting ? 16.8 : 9.2
    const strokeAmp = this.sprinting ? 1.08 : 0.68
    const stroke = this.state === 'paddle' && !diving ? Math.sin(this.time * strokeRate) * strokeAmp : 0
    this.rig?.pose({
      riding,
      diving,
      pumping: this.pumpBlend,
      popup: this.popupBlend,
      carve: riding ? this.inputVector().x : 0,
      stroke,
      time: this.time,
    })
    this.rig?.plantFeet()
    if (this.state === 'wipeout') {
      this.surfer.rotation.z = Math.sin(this.time * 16) * 0.95
      this.surfer.rotation.x = Math.sin(this.time * 11) * 0.4
    } else if (diving) {
      this.surfer.rotation.z = n.x * 0.12
      this.surfer.rotation.x = -1.15 * plunge
      this.surfer.rotation.z = 0.28 * plunge
    } else if (this.kickTimer > 0) {
      this.surfer.rotation.z = this.rideDir * 0.22
      this.surfer.rotation.x = 0.38
    } else {
      this.surfer.rotation.z = riding ? this.inputVector().x * -0.28 - this.vx * 0.02 : n.x * 0.22
      this.surfer.rotation.x = riding ? -0.04 - n.z * 0.16 - this.pumpBlend * 0.1 : -n.z * 0.28
    }
    void dt
  }

  private updateCamera(dt: number) {
    const incoming = this.waves.find((wave) => wave.active && (!wave.resolved || wave.amp > 0.6))
    const riding = this.state === 'ride'
    const waveZ = incoming ? incoming.crestZ : this.z + 18
    const diving = this.diveTimer > 0
    const narrow = this.narrowView()
    const landscape = this.camera.aspect > 1.35 && viewportSize(this.canvas).height < 520
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    const debrief = this.state === 'debrief'
    const rideWave = this.rideWave ?? incoming
    const lens = riding ? this.rideLens(surface, rideWave, narrow) : null
    const lookZ = riding && lens
      ? lens.lookZ
      : diving
        ? surface.z + 0.4
        : debrief
          ? surface.z + 6
          : this.z * 0.18 + waveZ * 0.82
    const lookX = riding && lens
      ? lens.lookX
      : diving
        ? surface.x
        : debrief
          ? surface.x
          : this.x
    const lineupZ = Math.min(this.z - (narrow ? 5.4 : 6.8), waveZ - (narrow ? 14.5 : 17.2))
    const rideZ = riding && lens
      ? lens.z
      : diving
        ? surface.z - 6.2
        : debrief
          ? surface.z - 13
          : lineupZ
    const target = new Vector3(
      riding && lens ? lens.x : this.x + (narrow ? 0.15 : 0.45),
      riding && lens ? lens.y : diving ? 2.8 : debrief ? 5.4 : landscape ? 2.28 : narrow ? 2.05 : 2.15,
      rideZ,
    )
    this.camera.position.lerp(target, 1 - Math.pow(riding ? 0.0004 : 0.0008, dt))
    this.keepCameraClear(rideWave, riding)
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.55
      this.keepCameraClear(rideWave, riding)
    }
    this.look.lerp(
      new Vector3(
        lookX,
        riding && lens ? lens.lookY : diving ? surface.y - 0.15 : debrief ? 1.4 : narrow ? 1.85 : 2.35,
        lookZ,
      ),
      1 - Math.pow(0.001, dt),
    )
    this.camera.lookAt(this.look)
    const targetFov = (riding ? (narrow ? 58 : 46) : narrow ? 56 : 48) + (landscape ? 6 : 0)
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 3)
    this.camera.updateProjectionMatrix()
  }

  /** Channel camera, outside the thrown lip, looking back up the face at the rider. */
  private rideLens(
    surface: { x: number; y: number; z: number },
    wave: LiveWave | null | undefined,
    narrow: boolean,
  ) {
    const pitch = wave ? lipPitch(wave, surface.x - wave.peakX) : 0
    const amp = wave ? wave.amp * Math.max(0.4, visualShoulder(wave, surface.x - wave.peakX)) : 0
    const reach = wave ? lipThrow(wave, amp, pitch) : 0
    const faceW = wave ? faceWidth(wave) : 8
    // Stay in the trough, shoreward of the lip, far enough back that the rider and board stay in frame.
    const side = narrow ? 3.1 : 5.4
    const x = surface.x - this.rideDir * side
    const lipClear = wave ? wave.crestZ - Math.max(reach, faceW * 0.35) - (narrow ? 8.5 : 10.5) : surface.z - 14
    const z = Math.min(surface.z - (narrow ? 12.4 : 15.2), lipClear)
    const water = oceanSurface(x, z, this.time, this.waves).y
    return {
      x,
      y: Math.max(water + (narrow ? 2.6 : 3.1), surface.y + (narrow ? 1.7 : 2.15)),
      z,
      lookX: surface.x + this.rideDir * (narrow ? 0.4 : 1.2),
      lookY: surface.y + 0.35,
      lookZ: surface.z,
    }
  }

  /** Keep the lens above the water. Ride camera stays in the channel, outside the lip. */
  private keepCameraClear(incoming: LiveWave | null | undefined, riding: boolean) {
    const cam = this.camera.position
    if (incoming && !riding) {
      const faceFront = incoming.crestZ - faceWidth(incoming) - incoming.amp * 0.55 - 8.5
      if (cam.z > faceFront) cam.z = faceFront
    }
    const waterY = oceanSurface(cam.x, cam.z, this.time, this.waves).y
    const floor = riding ? waterY + 1.05 : waterY + 1.35
    if (cam.y < floor) cam.y = floor
    if (riding && incoming) {
      const dx = cam.x - incoming.peakX
      const pitch = lipPitch(incoming, dx)
      const amp = incoming.amp * Math.max(0.35, visualShoulder(incoming, dx))
      const reach = lipThrow(incoming, amp, pitch)
      const lipZ = incoming.crestZ - reach - 1.6
      if (cam.z > lipZ) cam.z = lipZ
      const faceY = oceanSurface(cam.x, cam.z, this.time, this.waves).y
      // Stay just above the local water. Lifting to the rider's height looks down onto the back of the wave.
      if (cam.y < faceY + 0.9) cam.y = faceY + 0.9
    }
  }

  private buildBubbles() {
    for (let i = 0; i < 14; i += 1) {
      const bubble = new Mesh(new SphereGeometry(0.035 + (i % 4) * 0.012, 8, 6), this.bubbleMat)
      bubble.userData.phase = i * 0.45
      this.bubbles.add(bubble)
    }
    this.bubbles.visible = false
  }

  private updateBubbles() {
    const diving = this.diveTimer > 0
    this.bubbles.visible = diving
    if (!diving) return
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    this.bubbles.children.forEach((child, index) => {
      const phase = (this.time * 2.4 + index * 0.37) % 1
      child.position.set(
        surface.x + Math.sin(index * 1.7) * 0.55,
        surface.y + 0.15 + phase * 1.15,
        surface.z + Math.cos(index * 1.3) * 0.45,
      )
      child.scale.setScalar(0.7 + phase * 0.8)
    })
  }

  private burstBubbles() {
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    for (let i = 0; i < this.spray.count; i += 1) {
      this.spray.pos[i * 3] = surface.x + (Math.random() - 0.5) * 1.6
      this.spray.pos[i * 3 + 1] = surface.y + 0.25 + Math.random() * 0.55
      this.spray.pos[i * 3 + 2] = surface.z + (Math.random() - 0.5) * 1.6
      this.spray.vel[i * 3] = (Math.random() - 0.5) * 2.2
      this.spray.vel[i * 3 + 1] = 1.8 + Math.random() * 3.2
      this.spray.vel[i * 3 + 2] = (Math.random() - 0.5) * 2.2
      this.spray.scale[i] = 0.18 + Math.random() * 0.2
      this.spray.alpha[i] = 0.74
    }
    syncSpray(this.spray)
  }

  private burstSpray(power: number) {
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    for (let i = 0; i < this.spray.count; i += 1) {
      const rail = (i % 2 === 0 ? -1 : 1) * 0.28
      this.spray.pos[i * 3] = surface.x + Math.cos(this.heading) * rail
      this.spray.pos[i * 3 + 1] = surface.y + 0.18
      this.spray.pos[i * 3 + 2] = surface.z - Math.sin(this.heading) * rail
      this.spray.vel[i * 3] = Math.cos(this.heading) * rail * 6 * power + (Math.random() - 0.5) * 1.4
      this.spray.vel[i * 3 + 1] = 1.4 + Math.random() * 3.2 * power
      this.spray.vel[i * 3 + 2] = -Math.sin(this.heading) * rail * 6 * power - 1.2 - Math.random() * 1.6
      this.spray.scale[i] = 0.16 + Math.random() * 0.22
      this.spray.alpha[i] = 0.78
    }
    syncSpray(this.spray)
  }

  private emitRailSpray() {
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    const i = Math.floor(Math.random() * this.spray.count)
    const rail = (Math.random() > 0.5 ? 1 : -1) * 0.3
    this.spray.pos[i * 3] = surface.x + Math.cos(this.heading) * rail - Math.sin(this.heading) * 0.7
    this.spray.pos[i * 3 + 1] = surface.y + 0.12
    this.spray.pos[i * 3 + 2] = surface.z - Math.sin(this.heading) * rail - Math.cos(this.heading) * 0.7
    this.spray.vel[i * 3] = Math.cos(this.heading) * rail * 3.2 - Math.sin(this.heading) * 1.1
    this.spray.vel[i * 3 + 1] = 0.8 + Math.random() * 1.4
    this.spray.vel[i * 3 + 2] = -Math.sin(this.heading) * rail * 3.2 - Math.cos(this.heading) * 1.1
    this.spray.scale[i] = 0.12
    this.spray.alpha[i] = 0.62
    syncSpray(this.spray)
  }

  private updateWake() {
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    const speed = Math.hypot(this.vx, this.vz)
    if (speed > 0.45) {
      this.wakePts.unshift(new Vector3(surface.x, surface.y + 0.04, surface.z))
      if (this.wakePts.length > 28) this.wakePts.pop()
    } else if (this.wakePts.length) {
      this.wakePts.pop()
    }
    const positions: number[] = []
    for (let i = 0; i < this.wakePts.length - 1; i += 1) {
      const a = this.wakePts[i]
      const b = this.wakePts[i + 1]
      const dir = new Vector3().subVectors(b, a)
      const side = new Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(0.16 + i * 0.012)
      positions.push(a.x + side.x, a.y, a.z + side.z, a.x - side.x, a.y, a.z - side.z)
      positions.push(b.x + side.x, b.y, b.z + side.z, b.x - side.x, b.y, b.z - side.z)
    }
    const geo = this.wake.geometry
    geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
    const indices: number[] = []
    for (let i = 0; i < Math.max(0, this.wakePts.length - 1); i += 1) {
      const o = i * 4
      indices.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
    }
    geo.setIndex(indices)
    this.wake.visible = false
    ;(this.wake.material as MeshBasicMaterial).opacity = 0
  }

  private updateSpray(field: SprayField, dt: number, fade: number) {
    for (let i = 0; i < field.count; i += 1) {
      if (field.alpha[i] <= 0.02) continue
      field.vel[i * 3 + 1] -= 8.4 * dt
      field.pos[i * 3] += field.vel[i * 3] * dt
      field.pos[i * 3 + 1] += field.vel[i * 3 + 1] * dt
      field.pos[i * 3 + 2] += field.vel[i * 3 + 2] * dt
      field.alpha[i] = Math.max(0, field.alpha[i] - dt * fade)
      field.scale[i] += dt * 0.08
    }
    syncSpray(field)
  }

  private updateLipSpray(dt: number) {
    const wave = this.waves.find((item) => item.active && item.jack > 0.2)
    if (!wave || wave.breakT < 0.05) {
      for (let i = 0; i < this.lipSpray.count; i += 1) this.lipSpray.alpha[i] = Math.max(0, this.lipSpray.alpha[i] - dt * 1.6)
      syncSpray(this.lipSpray)
      this.curtain.mesh.visible = false
      return
    }
    const peelX =
      wave.kind === 'right'
        ? wave.peakX - 1 + wave.peel * 16
        : wave.kind === 'left'
          ? wave.peakX + 1 - wave.peel * 16
          : wave.peakX + Math.sin(this.time * 2.2) * wave.peel * 10
    for (let i = 0; i < this.lipSpray.count; i += 1) {
      if (this.lipSpray.pos[i * 3 + 1] < -1 || this.lipSpray.alpha[i] < 0.08 || Math.random() < dt * 1.1) {
        const spread = wave.kind === 'closeout' ? (Math.random() - 0.5) * 28 : (Math.random() - 0.5) * 9.5
        const lip = loftPoint(wave, peelX + spread, 0.68 + Math.random() * 0.18)
        const chop = chopDisp(lip.x, lip.z, this.time)
        this.lipSpray.pos[i * 3] = lip.x + chop.x
        this.lipSpray.pos[i * 3 + 1] = chop.y + lip.y + Math.random() * 0.45
        this.lipSpray.pos[i * 3 + 2] = lip.z + chop.z
        this.lipSpray.vel[i * 3] = 0.4 + (Math.random() - 0.5) * 2.2
        this.lipSpray.vel[i * 3 + 1] = 1.4 + Math.random() * 3.1
        this.lipSpray.vel[i * 3 + 2] = -2.1 - Math.random() * 2.8
        this.lipSpray.scale[i] = 0.16 + Math.random() * 0.22
        this.lipSpray.alpha[i] = 0.55 + Math.random() * 0.3
      } else {
        this.lipSpray.vel[i * 3 + 1] -= 6.2 * dt
        this.lipSpray.pos[i * 3] += this.lipSpray.vel[i * 3] * dt
        this.lipSpray.pos[i * 3 + 1] += this.lipSpray.vel[i * 3 + 1] * dt
        this.lipSpray.pos[i * 3 + 2] += this.lipSpray.vel[i * 3 + 2] * dt
        this.lipSpray.alpha[i] = Math.max(0, this.lipSpray.alpha[i] - dt * 0.55)
        this.lipSpray.scale[i] += dt * 0.12
      }
    }
    syncSpray(this.lipSpray)
    // The hanging curtain used to sheet a second white face over the heightfield.
    this.curtain.mesh.visible = false
  }

  private updateMist(dt: number) {
    const wave = this.waves.find((item) => item.active && item.jack > 0.28)
    if (!wave) {
      for (let i = 0; i < this.mist.count; i += 1) this.mist.alpha[i] = Math.max(0, this.mist.alpha[i] - dt * 0.5)
      syncSpray(this.mist)
      return
    }
    for (let i = 0; i < this.mist.count; i += 1) {
      if (this.mist.pos[i * 3 + 1] < 0.05 || this.mist.alpha[i] < 0.06 || Math.random() < dt * 0.35) {
        const along = (Math.random() - 0.5) * (wave.kind === 'closeout' ? 34 : 18)
        const lip = loftPoint(wave, wave.peakX + along, 0.64 + Math.random() * 0.24)
        const chop = chopDisp(lip.x, lip.z, this.time)
        this.mist.pos[i * 3] = lip.x + chop.x
        this.mist.pos[i * 3 + 1] = chop.y + lip.y + 0.15 + Math.random() * 1.1
        this.mist.pos[i * 3 + 2] = lip.z + chop.z + (Math.random() - 0.5) * 1.4
        this.mist.vel[i * 3] = 0.6 + Math.random() * 1.2
        this.mist.vel[i * 3 + 1] = 0.12 + Math.random() * 0.35
        this.mist.vel[i * 3 + 2] = -0.5 - Math.random() * 0.8
        this.mist.scale[i] = 0.55 + Math.random() * 0.7
        this.mist.alpha[i] = 0.12 + wave.jack * 0.08
      } else {
        this.mist.pos[i * 3] += this.mist.vel[i * 3] * dt
        this.mist.pos[i * 3 + 1] += this.mist.vel[i * 3 + 1] * dt
        this.mist.pos[i * 3 + 2] += this.mist.vel[i * 3 + 2] * dt
      }
    }
    syncSpray(this.mist)
  }

  private updateLip() {
    const wave = this.waves.find((item) => item.active && item.jack > 0.18)
    const material = this.lip.material as ShaderMaterial
    material.uniforms.uTime.value = this.time
    material.uniforms.uCameraPos.value.copy(this.camera.position)
    if (!wave || this.state === 'wipeout') {
      this.lip.visible = false
      return
    }
    // The loft still sheets over the ride wall, so the heightfield stays the only drawn face.
    this.lip.visible = false
    const pos = this.lip.geometry.getAttribute('position') as BufferAttribute
    const uv = this.lip.geometry.getAttribute('uv') as BufferAttribute
    const brkAttr = this.lip.geometry.getAttribute('aBreak') as BufferAttribute
    const showAttr = this.lip.geometry.getAttribute('aShow') as BufferAttribute
    const faceAttr = this.lip.geometry.getAttribute('aFace') as BufferAttribute
    const lipAttr = this.lip.geometry.getAttribute('aLip') as BufferAttribute
    const cols = LIP_X + 1
    const rows = LIP_Y + 1
    const span = breakerSpan(wave)
    const origin = breakerOrigin(wave)
    for (let shell = 0; shell < LIP_SHELLS; shell += 1) {
      const inset = shell === 0 ? 0 : 1
      for (let row = 0; row < rows; row += 1) {
        const v = row / LIP_Y
        for (let col = 0; col < cols; col += 1) {
          const u = col / LIP_X
          const x = origin + u * span
          const dx = x - wave.peakX
          const env = Math.max(0.04, visualShoulder(wave, dx))
          const along = brokenAlong(dx, wave)
          const lipBand = v >= 0.56
          const loft = loftPoint(wave, x, v, inset > 0 && lipBand ? 1 : 0)
          const chop = chopDisp(loft.x, loft.z, this.time)
          const index = shell * cols * rows + row * cols + col
          const edge = Math.min(1, Math.max(0, u / 0.22), Math.max(0, (1 - u) / 0.22))
          const backFade = v < 0.06 ? Math.min(1, v / 0.06) : 1
          const frontFade = 1
          const chopScale = lipBand ? 0.18 : 0.26
          let y = loft.y
          if (lipBand && inset === 0 && v < 0.62) {
            const root = faceSample(wave, loft.x, wave.crestZ)
            if (root != null) y = root * 0.35 + loft.y * 0.65
          }
          pos.setXYZ(index, loft.x + chop.x * chopScale, chop.y * chopScale + y, loft.z + chop.z * chopScale)
          uv.setXY(index, u, v)
          brkAttr.setX(index, Math.max(along, wave.breakT * 0.45) * env)
          faceAttr.setX(index, loft.face)
          lipAttr.setX(index, loft.lip)
          const pitch = lipPitch(wave, dx)
          // Keep the pitching crest. Fade the lower throw before it sheets over the ride face.
          const lipT = lipBand ? (v - 0.56) / 0.44 : 1
          const curl = lipBand ? 1 - Math.min(1, Math.max(0, (lipT - 0.16) / 0.18)) : 0
          const lipShow = lipBand ? Math.min(1, Math.max(0, (pitch - 0.04) / 0.16)) * Math.min(1, Math.max(0, (wave.breakT - 0.02) / 0.14)) * curl * curl * (3 - 2 * curl) : 0
          const shoulderFade = Math.min(1, Math.max(0, (env - 0.04) / 0.22))
          showAttr.setX(index, shell === 1 && !lipBand ? 0 : shoulderFade * edge * backFade * frontFade * Math.min(1, (wave.jack - 0.02) * 2.4) * lipShow)
        }
      }
    }
    pos.needsUpdate = true
    uv.needsUpdate = true
    brkAttr.needsUpdate = true
    showAttr.needsUpdate = true
    faceAttr.needsUpdate = true
    lipAttr.needsUpdate = true
    this.writeLipNormals(pos, cols, rows)
    const normals = this.lip.geometry.getAttribute('normal') as BufferAttribute
    // The rideable shell must face upward so the wave is lit as water, not a dark underside.
    let up = 0
    const bodyRows = Math.round(rows * 0.4)
    for (let row = 0; row < bodyRows; row += 1) {
      for (let col = 0; col < cols; col += 8) {
        up += normals.getY(row * cols + col)
      }
    }
    if (up < 0) {
      for (let i = 0; i < cols * rows; i += 1) {
        normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i))
      }
      normals.needsUpdate = true
    }
  }

  private writeLipNormals(pos: BufferAttribute, cols: number, rows: number) {
    const normals = this.lip.geometry.getAttribute('normal') as BufferAttribute
    for (let shell = 0; shell < LIP_SHELLS; shell += 1) {
      const base = shell * cols * rows
      const sign = shell === 0 ? 1 : -1
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const i = base + row * cols + col
          const left = base + row * cols + Math.max(0, col - 1)
          const right = base + row * cols + Math.min(cols - 1, col + 1)
          const up = base + Math.min(rows - 1, row + 1) * cols + col
          const prev = base + Math.max(0, row - 1) * cols + col
          const tx = pos.getX(right) - pos.getX(left)
          const ty = pos.getY(right) - pos.getY(left)
          const tz = pos.getZ(right) - pos.getZ(left)
          const bx = pos.getX(up) - pos.getX(prev)
          const by = pos.getY(up) - pos.getY(prev)
          const bz = pos.getZ(up) - pos.getZ(prev)
          let nx = ty * bz - tz * by
          let ny = tz * bx - tx * bz
          let nz = tx * by - ty * bx
          const len = Math.hypot(nx, ny, nz) || 1
          normals.setXYZ(i, (nx / len) * sign, (ny / len) * sign, (nz / len) * sign)
        }
      }
    }
    normals.needsUpdate = true
  }

  private syncUniforms() {
    const active = this.waves.filter((wave) => wave.active).slice(0, MAX_WAVES)
    this.material.uniforms.uTime.value = this.time
    this.material.uniforms.uCount.value = active.length
    const peak = this.material.uniforms.uPeakX.value as number[]
    const crest = this.material.uniforms.uCrestZ.value as number[]
    const amp = this.material.uniforms.uAmp.value as number[]
    const kind = this.material.uniforms.uKind.value as number[]
    const jack = this.material.uniforms.uJack.value as number[]
    const brk = this.material.uniforms.uBreak.value as number[]
    const peel = this.material.uniforms.uPeel.value as number[]
    for (let i = 0; i < MAX_WAVES; i += 1) {
      const wave = active[i]
      peak[i] = wave?.peakX ?? 0
      crest[i] = wave?.crestZ ?? 0
      amp[i] = wave?.amp ?? 0
      kind[i] = wave ? KIND_INDEX[wave.kind] : 0
      jack[i] = wave?.jack ?? 0
      brk[i] = wave?.breakT ?? 0
      peel[i] = wave?.peel ?? 0
    }
    this.material.uniforms.uCameraPos.value.copy(this.camera.position)
    this.material.uniforms.uSurfer.value.set(this.x, this.z)
    this.material.uniforms.uHeading.value = this.heading
    this.material.uniforms.uSpeed.value = Math.hypot(this.vx, this.vz)
    const paddling = this.state === 'paddle' && Math.hypot(this.vx, this.vz) > 0.4
    this.material.uniforms.uStroke.value = this.diveTimer > 0 ? 0.2 : this.sprinting ? 1 : paddling ? 0.7 : 0.08
    const coach = this.waves.find((wave) => wave.active && !wave.resolved)
    this.material.uniforms.uCoach.value = this.hints && coach && this.state !== 'debrief' ? 1 : 0
    this.material.uniforms.uCoachX.value = coach?.peakX ?? 0
    this.material.uniforms.uCoachZ.value = coach?.crestZ ?? 0
    this.material.uniforms.uCoachPeel.value = coach?.kind === 'left' ? -1 : 1
    this.material.uniforms.uCoachKind.value = coach ? KIND_INDEX[coach.kind] : 0
  }

  private currentAction(): HudState['action'] {
    if (this.state === 'ride') return 'kickout'
    if (this.takeoffReady()) return 'popup'
    return 'paddle'
  }

  private applyPump() {
    const interval = this.time - this.lastPumpAt
    const rhythm = interval >= 0.22 && interval <= 0.58
    this.lastPumpAt = this.time
    this.pumpBlend = 1
    const boost = rhythm ? 3.8 : 2
    this.vz -= boost
    this.score += rhythm ? 16 : 7
    this.stamina = Math.max(0, this.stamina - (rhythm ? 2.5 : 4.5))
    this.audio.pump()
    this.emitRailSpray()
  }

  private emitHud() {
    const total = this.mode === 'daily' ? this.queue.length : Math.max(this.queue.length, this.resolvedCount + 1)
    this.onHud({
      score: Math.round(this.score),
      stamina: Math.round(this.stamina),
      readiness: Math.round(this.readiness),
      wave: Math.min(total, this.resolvedCount + (this.state === 'debrief' ? 0 : 1)),
      total,
      phase: this.state === 'ride' ? 'ride' : this.state === 'wipeout' ? 'wipeout' : this.state === 'debrief' ? 'debrief' : 'lineup',
      action: this.currentAction(),
      riding: this.state === 'ride',
      takeoffReady: this.takeoffReady(),
      diving: this.diveTimer > 0,
      sprinting: this.sprinting,
      debrief: this.debrief,
    })
  }

  private toast(text: string) {
    this.onToast({ id: this.toastId, text })
    this.toastId += 1
  }

  private finish() {
    if (this.ended) return
    this.ended = true
    this.running = false
    this.onEnd({
      score: Math.round(this.score),
      rides: this.rides,
      smartPasses: this.smartPasses,
      wipeouts: this.wipeouts,
      waves: this.logs.length,
      logs: this.logs,
    })
  }
}
