import * as THREE from 'three'
import { OceanAudio } from './audio'
import { PLAY_X, PLAY_Z_MAX, PLAY_Z_MIN, guideBound, spawnCrestZ } from './bounds'
import { closeoutSmartPass, closeoutWipes } from './closeout'
import { stepRide } from './ride'
import { lipFragment, lipVertex, skyFragment, skyVertex, waterFragment, waterVertex } from './shaders'
import { buildSurferRig } from './surferRig'
import {
  BREAK_Z,
  KIND_INDEX,
  LINEUP_Z,
  SPAWN_Z,
  baseAmp,
  brokenAlong,
  dailyKinds,
  envelope,
  isOpenShoulder,
  makeWave,
  oceanFoam,
  oceanNormal,
  oceanSurface,
  peakFor,
  pocketPoint,
  stepWave,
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
const SUN_DIR = new THREE.Vector3(-0.28, 0.42, 0.76).normalize()
const LIP_X = 72
const LIP_Y = 16
const PADDLE_X = PLAY_X
const PADDLE_Z_MIN = PLAY_Z_MIN
const PADDLE_Z_MAX = PLAY_Z_MAX
const RIDE_X = PLAY_X
const RIDE_Z_MIN = PLAY_Z_MIN
const RIDE_Z_MAX = PLAY_Z_MAX

export class SurferGame {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private sky: THREE.Mesh
  private coast = new THREE.Group()
  private water: THREE.Mesh
  private material: THREE.ShaderMaterial
  private lip: THREE.Mesh
  private lipBreak: Float32Array
  private surfer = new THREE.Group()
  private prone = new THREE.Group()
  private stand = new THREE.Group()
  private arms: THREE.Object3D[] = []
  private spray: THREE.Points
  private sprayVel: Float32Array
  private sprayMapTex: THREE.CanvasTexture
  private bubbles = new THREE.Group()
  private bubbleMat: THREE.MeshBasicMaterial
  private lipSpray: THREE.Points
  private lipVel: Float32Array
  private wake: THREE.Mesh
  private wakePts: THREE.Vector3[] = []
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
  private look = new THREE.Vector3()
  private logs: WaveLog[] = []
  private debrief: WaveLog | null = null
  private debriefUntil = 0
  private lastResolved: LiveWave | null = null
  private popupBlend = 0
  private diveTimer = 0
  private diveCooldown = 0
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

    const context = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })
      ?? canvas.getContext('webgl', { antialias: true, powerPreference: 'high-performance' })
    if (!context) throw new Error('WebGL unavailable')
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.25 : 1.55))
    this.renderer.setClearColor(0x7eafb8, 1)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 360)
    this.camera.position.set(1.6, 5.4, LINEUP_Z - 11.6)
    this.look.set(0, 1.7, LINEUP_Z + 16)
    this.camera.lookAt(this.look)
    this.camera.updateMatrixWorld()

    this.scene.fog = new THREE.Fog(0x86a8ae, 70, 188)
    this.scene.add(new THREE.HemisphereLight(0xf4ead8, 0x16343a, 1.12))
    const sun = new THREE.DirectionalLight(0xffe4b8, 1.85)
    sun.position.copy(SUN_DIR).multiplyScalar(52)
    this.scene.add(sun)

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(260, 40, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uSunDir: { value: SUN_DIR.clone() } },
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
      }),
    )
    this.scene.add(this.sky)

    const mobile = window.innerWidth < 760
    const segmentsX = mobile ? 128 : 196
    const segmentsZ = mobile ? 148 : 220
    const geometry = new THREE.PlaneGeometry(220, 240, segmentsX, segmentsZ)
    geometry.rotateX(-Math.PI / 2)
    this.material = new THREE.ShaderMaterial({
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
        uCameraPos: { value: new THREE.Vector3() },
        uSurfer: { value: new THREE.Vector2() },
        uHeading: { value: 0 },
        uSpeed: { value: 0 },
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
    this.water = new THREE.Mesh(geometry, this.material)
    this.scene.add(this.water)

    const lipGeo = new THREE.PlaneGeometry(1, 1, LIP_X, LIP_Y)
    this.lipBreak = new Float32Array((LIP_X + 1) * (LIP_Y + 1))
    lipGeo.setAttribute('aBreak', new THREE.BufferAttribute(this.lipBreak, 1))
    lipGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((LIP_X + 1) * (LIP_Y + 1) * 3), 3))
    this.lip = new THREE.Mesh(
      lipGeo,
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSunDir: { value: SUN_DIR.clone() },
          uCameraPos: { value: new THREE.Vector3() },
        },
        vertexShader: lipVertex,
        fragmentShader: lipFragment,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    )
    this.lip.frustumCulled = false
    this.scene.add(this.lip)

    this.buildCoast()
    this.buildSurfer()
    this.scene.add(this.surfer)

    this.sprayMapTex = this.sprayMap()
    const spray = this.makeSpray(220, 0.09)
    this.spray = spray.points
    this.sprayVel = spray.vel
    this.scene.add(this.spray)
    this.bubbleMat = new THREE.MeshBasicMaterial({
      color: 0xf4fbf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
    this.buildBubbles()
    this.scene.add(this.bubbles)

    const lip = this.makeSpray(260, 0.11)
    this.lipSpray = lip.points
    this.lipVel = lip.vel
    this.scene.add(this.lipSpray)

    this.wake = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: 0xd7efe8,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide,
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
    this.material.dispose()
    this.water.geometry.dispose()
    this.lip.geometry.dispose()
    ;(this.lip.material as THREE.Material).dispose()
    this.sky.geometry.dispose()
    ;(this.sky.material as THREE.Material).dispose()
    this.disposeObject(this.coast)
    this.disposeObject(this.surfer)
    this.disposeObject(this.bubbles)
    this.bubbleMat.dispose()
    this.spray.geometry.dispose()
    this.lipSpray.geometry.dispose()
    ;(this.spray.material as THREE.Material).dispose()
    ;(this.lipSpray.material as THREE.Material).dispose()
    this.sprayMapTex.dispose()
    this.wake.geometry.dispose()
    ;(this.wake.material as THREE.Material).dispose()
    const host = window as Window & { __peakread?: { owner?: SurferGame } }
    if (host.__peakread?.owner === this) delete host.__peakread
  }

  private disposeObject(root: THREE.Object3D) {
    root.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (mesh.geometry) mesh.geometry.dispose()
      const material = mesh.material
      if (Array.isArray(material)) material.forEach((item) => item.dispose())
      else if (material) material.dispose()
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
        waves: this.waves.map((wave) => ({ ...wave })),
      }),
      catchWave: () => this.debugCatch(),
      holdBack: () => this.debugHoldBack(),
      enterCloseout: () => this.debugEnterCloseout(),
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
    this.x = wave.peakX
    this.z = wave.crestZ + 0.4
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

  private sprayMap() {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
      gradient.addColorStop(0, 'rgba(255,255,255,0.95)')
      gradient.addColorStop(0.45, 'rgba(236,246,244,0.55)')
      gradient.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 64, 64)
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.needsUpdate = true
    return texture
  }

  private makeSpray(count: number, size: number) {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const vel = new Float32Array(count * 3)
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xf4fbf8,
        size,
        map: this.sprayMapTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: true,
        sizeAttenuation: true,
      }),
    )
    return { points, vel }
  }

  private buildCoast() {
    const sandGeo = new THREE.PlaneGeometry(280, 72, 48, 18)
    sandGeo.rotateX(-Math.PI / 2)
    const sandPos = sandGeo.getAttribute('position') as THREE.BufferAttribute
    const sandCol = new Float32Array(sandPos.count * 3)
    for (let i = 0; i < sandPos.count; i += 1) {
      const x = sandPos.getX(i)
      const z = sandPos.getZ(i)
      const dune = Math.sin(x * 0.04) * 0.18 + Math.sin(z * 0.11 + x * 0.03) * 0.12
      sandPos.setY(i, dune)
      const wet = THREE.MathUtils.clamp((z + 18) / 16, 0, 1)
      sandCol[i * 3] = 0.72 - wet * 0.18
      sandCol[i * 3 + 1] = 0.62 - wet * 0.16
      sandCol[i * 3 + 2] = 0.44 - wet * 0.1
    }
    sandGeo.setAttribute('color', new THREE.BufferAttribute(sandCol, 3))
    sandGeo.computeVertexNormals()
    const sand = new THREE.Mesh(
      sandGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 }),
    )
    sand.position.set(0, -1.55, -42)
    this.coast.add(sand)

    const wet = new THREE.Mesh(
      new THREE.PlaneGeometry(280, 16, 24, 4),
      new THREE.MeshStandardMaterial({ color: 0x7d6a4c, roughness: 0.28, metalness: 0.08 }),
    )
    wet.rotation.x = -Math.PI / 2
    wet.position.set(0, -1.25, -16)
    this.coast.add(wet)

    this.coast.add(this.makeHill(-86, 38, 28, 16, 0x3f4d46))
    this.coast.add(this.makeHill(-112, 72, 24, 12, 0x4a5850))
    this.coast.add(this.makeHill(98, 78, 30, 13, 0x4e5a52))
    this.coast.add(this.makeHill(128, 112, 34, 9, 0x5a655c))

    const rock = new THREE.MeshStandardMaterial({ color: 0x46524c, roughness: 0.9 })
    for (let i = 0; i < 9; i += 1) {
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5 + (i % 3) * 0.5, 1), rock)
      mesh.position.set(-48 - (i % 3) * 1.9, 0.35 + (i % 3) * 0.32, 6 + i * 4.8)
      mesh.scale.set(1.5, 0.75 + (i % 2) * 0.28, 1.45)
      mesh.rotation.set(0.2, i * 0.5, 0.1)
      this.coast.add(mesh)
    }
    this.scene.add(this.coast)
  }

  private makeHill(x: number, z: number, radius: number, height: number, color: number) {
    const geo = new THREE.PlaneGeometry(radius * 2.2, radius * 2.2, 28, 28)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const base = new THREE.Color(color)
    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i)
      const pz = pos.getZ(i)
      const dist = Math.hypot(px, pz) / radius
      const fall = Math.max(0, 1 - dist * dist)
      const ridge = Math.sin(px * 0.18) * 0.8 + Math.sin(pz * 0.22 + 1.4) * 0.55
      pos.setY(i, fall * height + ridge * fall)
      const shade = 0.78 + fall * 0.28 + Math.sin(px * 0.3) * 0.04
      colors[i * 3] = base.r * shade
      colors[i * 3 + 1] = base.g * shade
      colors[i * 3 + 2] = base.b * shade
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, flatShading: false }),
    )
    mesh.position.set(x, -0.4, z)
    return mesh
  }

  private buildSurfer() {
    const rig = buildSurferRig()
    this.surfer = rig.root
    this.prone = rig.prone
    this.stand = rig.stand
    this.arms = rig.arms
  }

  private bind() {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('resize', this.resize)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
  }

  private unbind() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('resize', this.resize)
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
    const width = this.canvas.clientWidth || window.innerWidth
    const height = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / Math.max(1, height)
    this.camera.updateProjectionMatrix()
  }

  private tick = (now: number) => {
    if (!this.running) return
    const raw = Math.max(0, (now - this.last) / 1000)
    this.last = now
    let remaining = Math.min(0.25, raw)
    while (remaining > 0) {
      const dt = Math.min(1 / 30, remaining)
      this.time += dt
      this.update(dt, now)
      remaining -= dt
    }
    this.syncUniforms()
    this.updateLip()
    this.updateWake()
    this.renderer.render(this.scene, this.camera)
    this.raf = requestAnimationFrame(this.tick)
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
      this.updateSpray(this.spray, this.sprayVel, 220, dt, 1.6)
      this.updateLipSpray(dt)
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

    if (this.state === 'wipeout') this.updateWipeout(dt)
    else if (this.state === 'ride') this.updateRide(dt)
    else this.updatePaddle(dt)

    this.resolvePasses()
    this.placeSurfer(dt)
    this.updateBubbles()
    this.updateCamera(dt)
    this.updateSpray(this.spray, this.sprayVel, 220, dt, 1.6)
    this.updateLipSpray(dt)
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
    this.applySwellForces(dt * 0.65)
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
    const forward = new THREE.Vector3()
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
    if (this.duckPressed) this.startDuckDive()

    const input = this.inputVector()
    const diving = this.diveTimer > 0
    this.sprinting = this.paddleHeld && this.stamina > 1 && !diving
    if (this.sprinting && Math.hypot(input.x, input.y) < 0.18) input.y = 1
    const move = this.screenMove(input.x, input.y)
    const speed = diving ? 3.4 : this.sprinting ? 10.6 : 6.6
    const accel = Math.min(1, dt * 8.5)
    this.vx += (move.x * speed - this.vx) * accel
    this.vz += (move.z * speed - this.vz) * accel
    this.applySwellForces(dt)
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

    if (!diving) this.checkCaughtInside()
    if (this.popupPressed) this.tryPopup(false)
  }

  private applySwellForces(dt: number) {
    for (const wave of this.waves) {
      if (!wave.active) continue
      const dz = this.z - wave.crestZ
      const env = envelope(this.x - wave.peakX, wave.kind)
      const reach = Math.exp(-(dz * dz) / 26)
      const draw = dz > 0.4 ? -1 : dz < -0.6 ? 0.42 : -0.15
      this.vz += draw * wave.amp * env * reach * 0.48 * dt
      this.vx += (wave.peakX - this.x) * env * reach * 0.06 * dt
      this.vz += Math.sin(this.time * 1.7 + dz * 0.35) * 0.18 * env * reach * dt
    }
  }

  private startDuckDive() {
    if (this.state !== 'paddle' || this.diveTimer > 0 || this.diveCooldown > 0 || this.stamina < 8) return
    this.diveTimer = 1.05
    this.diveCooldown = 1.2
    this.stamina = Math.max(0, this.stamina - 11)
    this.vz *= 0.82
    this.vx *= 0.86
    this.audio.dive()
    this.burstBubbles()
  }

  private checkCaughtInside() {
    const wave = this.nearestWave()
    if (!wave) return
    const distCrest = Math.abs(wave.crestZ - this.z)
    const foam = oceanFoam(this.x, this.z, this.waves)
    if (
      wave.kind === 'closeout' &&
      closeoutWipes({
        surferZ: this.z,
        crestZ: wave.crestZ,
        jack: wave.jack,
        breakT: wave.breakT,
        diving: this.diveTimer > 0,
      })
    ) {
      this.wipe(this.labels.closeoutWipe)
      return
    }
    if (this.takeoffReady()) return
    if (foam > 0.72 && wave.breakT > 0.18 && distCrest < 2.5) this.wipe(this.labels.latePopup)
  }

  private takeoffReady() {
    const wave = this.nearestWave()
    if (!wave || wave.kind === 'closeout' || this.state !== 'paddle') return false
    const distCrest = wave.crestZ - this.z
    const distPeak = Math.abs(this.x - wave.peakX)
    return distCrest < 5.1 && distCrest > -0.9 && wave.jack > 0.46 && distPeak <= 5.4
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
    const sweet =
      force ||
      (distCrest < 3.2 && distCrest > 0.15 && distPeak < 3.1 && wave.jack > 0.52 && this.readiness >= 18)
    this.state = 'ride'
    this.rideWave = wave
    this.rideDir = wave.kind === 'left' ? -1 : wave.kind === 'aframe' ? (this.x >= wave.peakX ? 1 : -1) : 1
    this.heading = Math.atan2(this.rideDir * 0.72, -1)
    this.vx = this.rideDir * 1.6
    this.vz = -3.2
    this.camera.position.set(
      this.x - Math.sin(this.heading) * 7.4,
      oceanSurface(this.x, this.z, this.time, this.waves).y + 2.2,
      this.z - Math.cos(this.heading) * 7.4,
    )
    this.look.set(this.x + Math.sin(this.heading) * 4.4, oceanSurface(this.x, this.z, this.time, this.waves).y + 0.9, this.z + Math.cos(this.heading) * 4.4)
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
    const next = stepRide(
      { x: this.x, z: this.z, vx: this.vx, vz: this.vz, heading: this.heading },
      { strafe: input.x, thrust: input.y },
      { x: Math.sin(this.heading), z: Math.cos(this.heading) },
      { x: slope.x, z: slope.z },
      wave.crestZ,
      dt,
    )
    this.x = next.x
    this.z = next.z
    this.vx = next.vx
    this.vz = next.vz
    this.heading = next.heading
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
    if (foam > 0.58 || (!open && this.rideTime > 0.7)) {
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
      if (
        wave.kind === 'closeout' &&
        closeoutSmartPass({ surferZ: this.z, crestZ: wave.crestZ, diving: this.diveTimer > 0 })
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
    this.debriefUntil = performance.now() + 1800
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
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    const n = oceanNormal(this.x, this.z, this.time, this.waves)
    const diving = this.diveTimer > 0
    const plunge = diving ? Math.sin((1 - this.diveTimer / 1.05) * Math.PI) : 0
    this.surfer.position.set(surface.x, surface.y + 0.02 - plunge * 0.72, surface.z)
    this.surfer.rotation.y = this.heading
    const riding = this.state === 'ride' || (this.state === 'debrief' && this.popupBlend > 0.5)
    this.prone.visible = !riding
    this.stand.visible = riding
    this.stand.position.y = riding ? (1 - this.popupBlend) * -0.22 - this.pumpBlend * 0.14 : 0
    this.stand.scale.set(1, riding ? 0.62 + this.popupBlend * 0.38 - this.pumpBlend * 0.16 : 1, 1)
    const strokeRate = this.sprinting ? 16.8 : 9.2
    const strokeAmp = this.sprinting ? 1.08 : 0.68
    const stroke = this.state === 'paddle' && !diving ? Math.sin(this.time * strokeRate) * strokeAmp : 0
    this.arms.forEach((arm, index) => {
      arm.rotation.x = diving ? 0.85 : stroke * (index === 0 ? 1 : -1)
    })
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
      this.surfer.rotation.z = riding ? this.inputVector().x * -0.46 - this.vx * 0.035 : n.x * 0.32
      this.surfer.rotation.x = riding ? -0.1 - n.z * 0.34 - this.pumpBlend * 0.18 - this.vz * 0.02 : -n.z * 0.42
    }
    void dt
  }

  private updateCamera(dt: number) {
    const incoming = this.waves.find((wave) => wave.active && !wave.resolved)
    const riding = this.state === 'ride'
    const focusX = incoming ? this.x * 0.35 + incoming.peakX * 0.65 : this.x
    const waveZ = incoming ? incoming.crestZ : this.z + 18
    const diving = this.diveTimer > 0
    const narrow = window.innerWidth < 760
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    const lookZ = riding
      ? surface.z + Math.cos(this.heading) * 4.4
      : diving
        ? surface.z + 0.4
        : narrow
          ? surface.z + 1.1
          : waveZ * 0.34 + surface.z * 0.66
    const lookX = riding
      ? surface.x + Math.sin(this.heading) * 4.4
      : diving
        ? surface.x
        : narrow
          ? surface.x
          : surface.x * 0.72 + focusX * 0.28
    const side = diving ? 4.8 : narrow ? 0 : 0.8
    const lineupZ = narrow ? surface.z - 13.6 : Math.max(surface.z - 15.5, Math.min(surface.z - 12.2, waveZ - 22))
    const rideBack = narrow ? 8.6 : 7.2
    const target = new THREE.Vector3(
      riding ? surface.x - Math.sin(this.heading) * rideBack - this.rideDir * 0.8 : surface.x + side,
      riding ? surface.y + (narrow ? 2.3 : 1.85) : diving ? 5.8 : narrow ? 8.6 : 7.1,
      riding ? surface.z - Math.cos(this.heading) * rideBack : diving ? surface.z - 7.4 : lineupZ,
    )
    if (incoming && incoming.crestZ < this.z + 4) {
      target.y = Math.max(target.y, incoming.amp + (riding ? 1.5 : 4.1))
    }
    this.camera.position.lerp(target, 1 - Math.pow(0.0008, dt))
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.55
    }
    this.look.lerp(
      new THREE.Vector3(
        lookX,
        riding ? surface.y + 0.95 : diving ? surface.y - 0.15 : narrow ? 0.85 : 1.55,
        lookZ,
      ),
      1 - Math.pow(0.001, dt),
    )
    this.camera.lookAt(this.look)
    this.camera.fov += ((riding ? (narrow ? 62 : 58) : narrow ? 54 : 50) - this.camera.fov) * Math.min(1, dt * 3)
    this.camera.updateProjectionMatrix()
  }

  private buildBubbles() {
    for (let i = 0; i < 14; i += 1) {
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.08 + (i % 4) * 0.035, 8, 6), this.bubbleMat)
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
    const pos = this.spray.geometry.getAttribute('position') as THREE.BufferAttribute
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    for (let i = 0; i < 220; i += 1) {
      pos.setXYZ(
        i,
        surface.x + (Math.random() - 0.5) * 1.6,
        surface.y + 0.25 + Math.random() * 0.55,
        surface.z + (Math.random() - 0.5) * 1.6,
      )
      this.sprayVel[i * 3] = (Math.random() - 0.5) * 2.2
      this.sprayVel[i * 3 + 1] = 1.8 + Math.random() * 3.2
      this.sprayVel[i * 3 + 2] = (Math.random() - 0.5) * 2.2
    }
    pos.needsUpdate = true
    ;(this.spray.material as THREE.PointsMaterial).opacity = 0.98
    ;(this.spray.material as THREE.PointsMaterial).size = 0.16
  }

  private burstSpray(power: number) {
    const pos = this.spray.geometry.getAttribute('position') as THREE.BufferAttribute
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    for (let i = 0; i < 220; i += 1) {
      const rail = (i % 2 === 0 ? -1 : 1) * 0.28
      pos.setXYZ(
        i,
        surface.x + Math.cos(this.heading) * rail,
        surface.y + 0.18,
        surface.z - Math.sin(this.heading) * rail,
      )
      this.sprayVel[i * 3] = Math.cos(this.heading) * rail * 6 * power + (Math.random() - 0.5) * 1.4
      this.sprayVel[i * 3 + 1] = 1.4 + Math.random() * 3.2 * power
      this.sprayVel[i * 3 + 2] = -Math.sin(this.heading) * rail * 6 * power - 1.2 - Math.random() * 1.6
    }
    pos.needsUpdate = true
    ;(this.spray.material as THREE.PointsMaterial).opacity = 0.82
    ;(this.spray.material as THREE.PointsMaterial).size = 0.1
  }

  private emitRailSpray() {
    const material = this.spray.material as THREE.PointsMaterial
    if (material.opacity < 0.2) material.opacity = 0.5
    const pos = this.spray.geometry.getAttribute('position') as THREE.BufferAttribute
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    const i = Math.floor(Math.random() * 220)
    const rail = (Math.random() > 0.5 ? 1 : -1) * 0.3
    pos.setXYZ(
      i,
      surface.x + Math.cos(this.heading) * rail - Math.sin(this.heading) * 0.7,
      surface.y + 0.12,
      surface.z - Math.sin(this.heading) * rail - Math.cos(this.heading) * 0.7,
    )
    this.sprayVel[i * 3] = Math.cos(this.heading) * rail * 3.2 - Math.sin(this.heading) * 1.1
    this.sprayVel[i * 3 + 1] = 0.8 + Math.random() * 1.4
    this.sprayVel[i * 3 + 2] = -Math.sin(this.heading) * rail * 3.2 - Math.cos(this.heading) * 1.1
    pos.needsUpdate = true
  }

  private updateWake() {
    const surface = oceanSurface(this.x, this.z, this.time, this.waves)
    const speed = Math.hypot(this.vx, this.vz)
    if (speed > 0.45) {
      this.wakePts.unshift(new THREE.Vector3(surface.x, surface.y + 0.04, surface.z))
      if (this.wakePts.length > 28) this.wakePts.pop()
    } else if (this.wakePts.length) {
      this.wakePts.pop()
    }
    const positions: number[] = []
    for (let i = 0; i < this.wakePts.length - 1; i += 1) {
      const a = this.wakePts[i]
      const b = this.wakePts[i + 1]
      const dir = new THREE.Vector3().subVectors(b, a)
      const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(0.16 + i * 0.012)
      positions.push(a.x + side.x, a.y, a.z + side.z, a.x - side.x, a.y, a.z - side.z)
      positions.push(b.x + side.x, b.y, b.z + side.z, b.x - side.x, b.y, b.z - side.z)
    }
    const geo = this.wake.geometry
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    const indices: number[] = []
    for (let i = 0; i < Math.max(0, this.wakePts.length - 1); i += 1) {
      const o = i * 4
      indices.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
    }
    geo.setIndex(indices)
    ;(this.wake.material as THREE.MeshBasicMaterial).opacity = Math.min(0.34, speed * 0.04)
  }

  private updateSpray(points: THREE.Points, vel: Float32Array, count: number, dt: number, fade: number) {
    const material = points.material as THREE.PointsMaterial
    if (material.opacity <= 0.02) return
    const pos = points.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < count; i += 1) {
      vel[i * 3 + 1] -= 9 * dt
      pos.setXYZ(i, pos.getX(i) + vel[i * 3] * dt, pos.getY(i) + vel[i * 3 + 1] * dt, pos.getZ(i) + vel[i * 3 + 2] * dt)
    }
    pos.needsUpdate = true
    material.opacity = Math.max(0, material.opacity - dt * fade)
  }

  private updateLipSpray(dt: number) {
    const wave = this.waves.find((item) => item.active && item.breakT > 0.08)
    const material = this.lipSpray.material as THREE.PointsMaterial
    if (!wave) {
      material.opacity = Math.max(0, material.opacity - dt)
      return
    }
    material.opacity = Math.min(0.42, material.opacity + dt * 1.1)
    const pos = this.lipSpray.geometry.getAttribute('position') as THREE.BufferAttribute
    const peelX =
      wave.kind === 'right'
        ? wave.peakX - 1 + wave.peel * 16
        : wave.kind === 'left'
          ? wave.peakX + 1 - wave.peel * 16
          : wave.peakX + Math.sin(this.time * 2.2) * wave.peel * 10
    for (let i = 0; i < 260; i += 1) {
      if (pos.getY(i) < -1 || Math.random() < dt * 1.8) {
        const spread = wave.kind === 'closeout' ? (Math.random() - 0.5) * 40 : (Math.random() - 0.5) * 4.6
        pos.setXYZ(i, peelX + spread, wave.amp * 0.88, wave.crestZ + (Math.random() - 0.5) * 0.8)
        this.lipVel[i * 3] = (Math.random() - 0.5) * 1.6
        this.lipVel[i * 3 + 1] = 0.8 + Math.random() * 2.2
        this.lipVel[i * 3 + 2] = -1.8 - Math.random() * 2.6
      } else {
        this.lipVel[i * 3 + 1] -= 7 * dt
        pos.setXYZ(
          i,
          pos.getX(i) + this.lipVel[i * 3] * dt,
          pos.getY(i) + this.lipVel[i * 3 + 1] * dt,
          pos.getZ(i) + this.lipVel[i * 3 + 2] * dt,
        )
      }
    }
    pos.needsUpdate = true
  }

  private updateLip() {
    const wave = this.waves.find((item) => item.active && (item.jack > 0.72 || item.breakT > 0.12))
    const material = this.lip.material as THREE.ShaderMaterial
    material.uniforms.uTime.value = this.time
    material.uniforms.uCameraPos.value.copy(this.camera.position)
    if (!wave) {
      this.lip.visible = false
      return
    }
    this.lip.visible = true
    const pos = this.lip.geometry.getAttribute('position') as THREE.BufferAttribute
    const brkAttr = this.lip.geometry.getAttribute('aBreak') as THREE.BufferAttribute
    const cols = LIP_X + 1
    const rows = LIP_Y + 1
    const span =
      wave.kind === 'closeout' ? 34 : wave.kind === 'aframe' ? 16 : 22
    const origin =
      wave.kind === 'right' ? wave.peakX - 4 : wave.kind === 'left' ? wave.peakX + 4 - span : wave.peakX - span * 0.5
    for (let row = 0; row < rows; row += 1) {
      const v = row / LIP_Y
      for (let col = 0; col < cols; col += 1) {
        const u = col / LIP_X
        const x = origin + u * span
        const dx = x - wave.peakX
        const along = brokenAlong(dx, wave)
        const jackLip = Math.max(0, wave.jack - 0.5)
        const localBreak = Math.max(along, jackLip * 0.45)
        const crestY = oceanSurface(x, wave.crestZ, this.time, this.waves).y
        const curl = 0.34 + localBreak * 0.8 + wave.breakT * 0.28
        const theta = v * Math.PI * (0.55 + curl * 0.7)
        const radius = wave.amp * (0.08 + curl * 0.12)
        const y = crestY + Math.sin(theta) * radius * 0.62 - (1 - Math.cos(theta)) * radius * 0.7
        const z = wave.crestZ - Math.sin(theta) * radius * 0.92
        const index = row * cols + col
        pos.setXYZ(index, x, y, z)
        brkAttr.setX(index, Math.max(localBreak, wave.kind === 'closeout' ? wave.breakT * 0.85 : 0) * (0.28 + v * 0.82))
      }
    }
    pos.needsUpdate = true
    brkAttr.needsUpdate = true
    this.writeLipNormals(pos, cols, rows)
  }

  private writeLipNormals(pos: THREE.BufferAttribute, cols: number, rows: number) {
    const normals = this.lip.geometry.getAttribute('normal') as THREE.BufferAttribute
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const i = row * cols + col
        const left = pos.getX(Math.max(0, col - 1) + row * cols)
        const right = pos.getX(Math.min(cols - 1, col + 1) + row * cols)
        const up = Math.min(rows - 1, row + 1) * cols + col
        const prev = Math.max(0, row - 1) * cols + col
        const tx = right - left
        const ty = pos.getY(row * cols + Math.min(cols - 1, col + 1)) - pos.getY(row * cols + Math.max(0, col - 1))
        const tz = pos.getZ(row * cols + Math.min(cols - 1, col + 1)) - pos.getZ(row * cols + Math.max(0, col - 1))
        const bx = pos.getX(up) - pos.getX(prev)
        const by = pos.getY(up) - pos.getY(prev)
        const bz = pos.getZ(up) - pos.getZ(prev)
        let nx = ty * bz - tz * by
        let ny = tz * bx - tx * bz
        let nz = tx * by - ty * bx
        const len = Math.hypot(nx, ny, nz) || 1
        nx /= len
        ny /= len
        nz /= len
        normals.setXYZ(i, nx, ny, nz)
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
