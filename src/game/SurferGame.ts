import * as THREE from 'three'
import { OceanAudio } from './audio'
import { skyFragment, skyVertex, waterFragment, waterVertex } from './shaders'
import {
  BREAK_Z,
  KIND_INDEX,
  LINEUP_Z,
  baseAmp,
  dailyKinds,
  makeWave,
  oceanFoam,
  oceanHeight,
  peakFor,
  type LiveWave,
  type WaveKind,
} from './waves'

export type GameMode = 'daily' | 'free'

export type HudState = {
  score: number
  stamina: number
  wave: number
  total: number
  phase: 'lineup' | 'ride' | 'wipeout'
  action: 'paddle' | 'popup' | 'kickout'
  riding: boolean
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
}

export type Labels = {
  cleanRight: string
  cleanLeft: string
  cleanAframe: string
  closeoutWipe: string
  smartPass: string
  latePopup: string
  earlyPopup: string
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

type RiderState = 'paddle' | 'ride' | 'wipeout'

const MAX_WAVES = 4
const SUN_DIR = new THREE.Vector3(-0.42, 0.62, 0.38).normalize()

export class SurferGame {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private water: THREE.Mesh
  private material: THREE.ShaderMaterial
  private surfer = new THREE.Group()
  private prone = new THREE.Group()
  private stand = new THREE.Group()
  private arms: THREE.Object3D[] = []
  private spray: THREE.Points
  private sprayVel: Float32Array
  private lipSpray: THREE.Points
  private lipVel: Float32Array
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
  private actionHeld = false
  private actionPressed = false
  private actionBuffer = 0
  private x = 0
  private z = LINEUP_Z
  private vx = 0
  private vz = 0
  private heading = 0
  private stamina = 100
  private state: RiderState = 'paddle'
  private rideWave: LiveWave | null = null
  private rideDir = 1
  private rideTime = 0
  private pocketTime = 0
  private wipeTimer = 0
  private shake = 0
  private score = 0
  private rides = 0
  private smartPasses = 0
  private wipeouts = 0
  private resolvedCount = 0
  private spawnCooldown = 0.8
  private toastId = 1
  private hudClock = 0
  private paddleClock = 0
  private canvas: HTMLCanvasElement
  private pointerId: number | null = null
  private stickOrigin = { x: 0, y: 0 }
  private look = new THREE.Vector3()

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
        const kinds = forced.split(',').filter((kind): kind is WaveKind => kind === 'right' || kind === 'left' || kind === 'aframe' || kind === 'closeout')
        if (kinds.length) this.queue = kinds
      }
    }

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8))
    this.renderer.setClearColor(0x7eacb8, 1)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.9

    this.camera = new THREE.PerspectiveCamera(54, 1, 0.1, 320)
    this.camera.position.set(3.8, 5.2, LINEUP_Z - 10.5)
    this.look.set(0, 1.8, LINEUP_Z + 10)

    this.scene.fog = new THREE.Fog(0x8eb8c0, 78, 190)
    this.scene.add(new THREE.HemisphereLight(0xe7f4f6, 0x16343a, 1.15))
    const sun = new THREE.DirectionalLight(0xfff1d2, 1.55)
    sun.position.copy(SUN_DIR).multiplyScalar(40)
    this.scene.add(sun)

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(240, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uSunDir: { value: SUN_DIR.clone() } },
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
      }),
    )
    this.scene.add(sky)

    const mobile = window.innerWidth < 760
    const segmentsX = mobile ? 128 : 210
    const segmentsZ = mobile ? 148 : 236
    const geometry = new THREE.PlaneGeometry(140, 164, segmentsX, segmentsZ)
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
      },
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
    })
    this.material.toneMapped = true
    this.water = new THREE.Mesh(geometry, this.material)
    this.scene.add(this.water)

    this.buildCoast()
    this.buildSurfer()
    this.scene.add(this.surfer)

    const spray = this.makeSpray(140, 0.22)
    this.spray = spray.points
    this.sprayVel = spray.vel
    this.scene.add(this.spray)

    const lip = this.makeSpray(180, 0.34)
    this.lipSpray = lip.points
    this.lipVel = lip.vel
    this.scene.add(this.lipSpray)

    this.bind()
    this.resize()
    this.exposeDebug()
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

  setAction(held: boolean) {
    if (held && !this.actionHeld) {
      this.actionPressed = true
      this.actionBuffer = 0.32
    }
    this.actionHeld = held
  }

  start() {
    this.running = true
    this.last = performance.now()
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
    this.spray.geometry.dispose()
    this.lipSpray.geometry.dispose()
    if (import.meta.env.DEV) {
      const host = window as Window & { __peakread?: { owner?: SurferGame } }
      if (host.__peakread?.owner === this) delete host.__peakread
    }
  }

  endFree() {
    if (this.mode !== 'free' || this.ended) return
    this.finish()
  }

  private exposeDebug() {
    if (!import.meta.env.DEV) return
    ;(window as Window & { __peakread?: unknown }).__peakread = {
      owner: this,
      snapshot: () => ({
        x: this.x,
        z: this.z,
        vx: this.vx,
        vz: this.vz,
        state: this.state,
        stamina: this.stamina,
        score: this.score,
        waves: this.waves.map((wave) => ({ ...wave })),
      }),
    }
  }

  private freeQueue(): WaveKind[] {
    const kinds: WaveKind[] = ['right', 'left', 'aframe', 'closeout']
    return Array.from({ length: 8 }, (_, i) => kinds[(i + 1) % kinds.length])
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
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    )
    return { points, vel }
  }

  private buildCoast() {
    const sand = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 48),
      new THREE.MeshStandardMaterial({ color: 0xcbb892, roughness: 0.96 }),
    )
    sand.rotation.x = -Math.PI / 2
    sand.position.set(0, -0.08, -28)
    this.scene.add(sand)

    const wet = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 10),
      new THREE.MeshStandardMaterial({ color: 0x8d7a58, roughness: 0.55, metalness: 0.05 }),
    )
    wet.rotation.x = -Math.PI / 2
    wet.position.set(0, -0.02, -8)
    this.scene.add(wet)

    const rock = new THREE.MeshStandardMaterial({ color: 0x4d5854, roughness: 0.92 })
    const cliff = new THREE.MeshStandardMaterial({ color: 0x6a7368, roughness: 0.88 })
    for (let i = 0; i < 7; i += 1) {
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4 + (i % 3), 0), i % 2 ? rock : cliff)
      mesh.position.set(-46 - (i % 3) * 2.4, 1.2 + (i % 4) * 0.8, 8 + i * 7.5)
      mesh.scale.set(1.4, 1.1 + (i % 3) * 0.35, 1.8)
      mesh.rotation.set(0.2, i * 0.4, 0.1)
      this.scene.add(mesh)
    }
    const headland = new THREE.Mesh(new THREE.ConeGeometry(16, 18, 7), cliff)
    headland.position.set(-58, 6, 42)
    headland.rotation.z = 0.18
    this.scene.add(headland)

    const far = new THREE.Mesh(new THREE.ConeGeometry(22, 14, 6), new THREE.MeshStandardMaterial({ color: 0x6d7d78, roughness: 1 }))
    far.position.set(62, 3.5, 78)
    this.scene.add(far)
  }

  private buildSurfer() {
    const boardShape = new THREE.Shape()
    boardShape.moveTo(0, 1.28)
    boardShape.quadraticCurveTo(0.34, 0.7, 0.32, 0)
    boardShape.quadraticCurveTo(0.3, -0.85, 0.16, -1.22)
    boardShape.quadraticCurveTo(0, -1.34, -0.16, -1.22)
    boardShape.quadraticCurveTo(-0.3, -0.85, -0.32, 0)
    boardShape.quadraticCurveTo(-0.34, 0.7, 0, 1.28)
    const boardGeo = new THREE.ExtrudeGeometry(boardShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 })
    boardGeo.rotateX(-Math.PI / 2)
    const board = new THREE.Mesh(
      boardGeo,
      new THREE.MeshStandardMaterial({ color: 0xf3ead4, roughness: 0.38, metalness: 0.04 }),
    )
    board.position.y = 0.02
    board.rotation.y = Math.PI
    this.surfer.add(board)

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.02, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x1f7a74, roughness: 0.4 }),
    )
    stripe.position.set(0, 0.12, 0)
    this.surfer.add(stripe)

    const finMat = new THREE.MeshStandardMaterial({ color: 0x1b3b40, roughness: 0.5 })
    for (const side of [-0.12, 0.12]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.18), finMat)
      fin.position.set(side, -0.06, -0.95)
      this.surfer.add(fin)
    }

    const suit = new THREE.MeshStandardMaterial({ color: 0x142c33, roughness: 0.62 })
    const skin = new THREE.MeshStandardMaterial({ color: 0xd7b08a, roughness: 0.55 })

    const proneTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.62, 4, 8), suit)
    proneTorso.rotation.x = Math.PI / 2
    proneTorso.position.set(0, 0.22, 0.05)
    this.prone.add(proneTorso)
    const proneHead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skin)
    proneHead.position.set(0, 0.28, 0.52)
    this.prone.add(proneHead)
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.38, 3, 6), suit)
      arm.position.set(side * 0.26, 0.16, 0.18)
      arm.rotation.z = side * 1.15
      this.prone.add(arm)
      this.arms.push(arm)
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 3, 6), suit)
      leg.rotation.x = Math.PI / 2
      leg.position.set(side * 0.1, 0.16, -0.55)
      this.prone.add(leg)
    }
    this.surfer.add(this.prone)

    const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.18, 3, 8), suit)
    hips.position.set(0, 0.42, 0)
    this.stand.add(hips)
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.42, 4, 8), suit)
    torso.position.set(0, 0.78, 0.02)
    torso.rotation.x = 0.18
    this.stand.add(torso)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skin)
    head.position.set(0, 1.16, 0.06)
    this.stand.add(head)
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.4, 3, 6), suit)
      arm.position.set(side * 0.28, 0.82, 0.04)
      arm.rotation.z = side * 0.95
      this.stand.add(arm)
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.28, 3, 6), suit)
      thigh.position.set(side * 0.1, 0.28, 0.04)
      thigh.rotation.x = 0.45
      this.stand.add(thigh)
    }
    this.stand.visible = false
    this.surfer.add(this.stand)
    this.surfer.scale.setScalar(1.55)
  }

  private bind() {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('resize', this.resize)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    this.canvas.addEventListener('pointermove', this.onPointerMove)
    this.canvas.addEventListener('pointerup', this.onPointerUp)
    this.canvas.addEventListener('pointercancel', this.onPointerUp)
  }

  private unbind() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('resize', this.resize)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointercancel', this.onPointerUp)
  }

  private onKeyDown = (event: KeyboardEvent) => {
    this.keys.add(event.code)
    if (event.code === 'Space') {
      event.preventDefault()
      if (!event.repeat) {
        this.actionPressed = true
        this.actionBuffer = 0.32
      }
      this.actionHeld = true
      void this.audio.unlock()
    }
  }

  private onKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code)
    if (event.code === 'Space') this.actionHeld = false
  }

  private onPointerDown = (event: PointerEvent) => {
    void this.audio.unlock()
    const rect = this.canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    if (x > rect.width * 0.55) return
    this.pointerId = event.pointerId
    this.stickOrigin = { x: event.clientX, y: event.clientY }
    this.canvas.setPointerCapture(event.pointerId)
  }

  private onPointerMove = (event: PointerEvent) => {
    if (this.pointerId !== event.pointerId) return
    const dx = (event.clientX - this.stickOrigin.x) / 46
    const dy = (event.clientY - this.stickOrigin.y) / 46
    this.stick.x = Math.max(-1, Math.min(1, dx))
    this.stick.y = Math.max(-1, Math.min(1, dy))
  }

  private onPointerUp = (event: PointerEvent) => {
    if (this.pointerId !== event.pointerId) return
    this.pointerId = null
    this.stick.x = 0
    this.stick.y = 0
  }

  private resize = () => {
    const width = this.canvas.clientWidth || window.innerWidth
    const height = this.canvas.clientHeight || window.innerHeight
    this.camera.aspect = width / Math.max(1, height)
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
  }

  private tick = (now: number) => {
    if (!this.running) return
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000))
    this.last = now
    this.time += dt
    this.update(dt)
    this.renderer.render(this.scene, this.camera)
    this.raf = requestAnimationFrame(this.tick)
  }

  private update(dt: number) {
    this.spawn(dt)
    this.advanceWaves(dt)
    if (this.state === 'wipeout') this.updateWipeout(dt)
    else if (this.state === 'ride') this.updateRide(dt)
    else this.updatePaddle(dt)
    this.resolvePasses()
    this.placeSurfer()
    this.updateCamera(dt)
    this.updateSpray(this.spray, this.sprayVel, 140, dt, 0.7)
    this.updateLipSpray(dt)
    this.syncUniforms()
    this.actionPressed = false
    this.actionBuffer = Math.max(0, this.actionBuffer - dt)
    this.hudClock += dt
    if (this.hudClock > 0.08) {
      this.hudClock = 0
      this.emitHud()
    }
    if (!this.ended && this.mode === 'daily' && this.resolvedCount >= this.queue.length && this.waves.every((wave) => !wave.active)) {
      this.finish()
    }
  }

  private spawn(dt: number) {
    this.spawnCooldown -= dt
    const live = this.waves.filter((wave) => wave.active).length
    if (this.spawnCooldown > 0 || live > 0) return
    if (this.resolvedCount >= this.queue.length) return
    const kind = this.queue[this.resolvedCount]
    this.waves.push(makeWave(kind, peakFor(kind, this.resolvedCount)))
    this.spawnCooldown = 2.2
  }

  private advanceWaves(dt: number) {
    for (const wave of this.waves) {
      if (!wave.active) continue
      const speed = 6.8 + wave.jack * 1.35
      wave.crestZ -= speed * dt
      const dist = wave.crestZ - BREAK_Z
      wave.jack = Math.max(0, Math.min(1, 1 - dist / 28))
      wave.amp = baseAmp(wave.kind) * (0.78 + wave.jack * 0.82)
      if (wave.crestZ < BREAK_Z + 3.4) {
        const rate = wave.kind === 'closeout' ? 2.1 : 0.7
        wave.breakT = Math.min(1, wave.breakT + dt * rate)
        wave.peel = Math.min(1, wave.peel + dt * (wave.kind === 'closeout' ? 2.8 : 0.52))
      }
      if (wave.crestZ < -30) wave.active = false
    }
  }

  private inputVector() {
    let x = this.stick.x
    let y = this.stick.y
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1
    const len = Math.hypot(x, y)
    if (len > 1) {
      x /= len
      y /= len
    }
    return { x, y }
  }

  private updatePaddle(dt: number) {
    const input = this.inputVector()
    const wave = this.nearestWave()
    const nearTakeoff = Boolean(wave && wave.crestZ - this.z < 3.6 && wave.crestZ - this.z > -0.4)
    const sprint = this.actionHeld && this.stamina > 4 && !nearTakeoff
    const paddling = Math.hypot(input.x, input.y) > 0.12 || sprint
    if (paddling && this.stamina > 0) {
      const speed = sprint ? 6.8 : 4.4
      const dirX = input.x
      const dirZ = input.y === 0 && sprint ? -1 : input.y
      this.vx += dirX * speed * dt * 3.4
      this.vz += dirZ * speed * dt * 3.4
      this.stamina = Math.max(0, this.stamina - (sprint ? 15 : 6.5) * dt)
      this.paddleClock += dt
      if (this.paddleClock > 0.36) {
        this.paddleClock = 0
        this.audio.paddle()
      }
      if (Math.hypot(dirX, dirZ) > 0.1) this.heading = Math.atan2(dirX, dirZ)
    } else {
      this.stamina = Math.min(100, this.stamina + 12 * dt)
    }

    this.vx *= Math.pow(0.08, dt)
    this.vz *= Math.pow(0.08, dt)
    this.x += this.vx * dt
    this.z += this.vz * dt
    this.x = Math.max(-30, Math.min(30, this.x))
    this.z = Math.max(3.2, Math.min(28, this.z))
    this.vx = Math.max(-7.2, Math.min(7.2, this.vx))
    this.vz = Math.max(-7.2, Math.min(7.2, this.vz))

    if (this.actionBuffer > 0 && wave && nearTakeoff) {
      this.tryPopup(wave)
      this.actionBuffer = 0
    }

    if (wave && wave.breakT > 0.5 && Math.abs(this.z - wave.crestZ) < 1.45 && this.lateralWindow(wave)) {
      const committed = this.vz < -0.8 || this.z < LINEUP_Z - 2.2
      if (wave.kind === 'closeout' ? committed || oceanFoam(this.x, this.z, this.waves) > 0.62 : true) {
        this.wipe(wave.kind === 'closeout' ? this.labels.closeoutWipe : this.labels.latePopup)
      }
    }
  }

  private tryPopup(wave: LiveWave) {
    const gap = wave.crestZ - this.z
    const lateral = this.lateralWindow(wave)
    if (gap > 3.15) {
      this.toast(this.labels.earlyPopup)
      return
    }
    if (gap < -0.2 || wave.breakT > 0.78) {
      this.wipe(wave.kind === 'closeout' ? this.labels.closeoutWipe : this.labels.latePopup)
      return
    }
    if (!lateral || this.vz > -0.55) {
      this.toast(this.labels.missed)
      return
    }
    if (wave.kind === 'closeout') {
      this.wipe(this.labels.closeoutWipe)
      return
    }
    this.state = 'ride'
    this.rideWave = wave
    this.rideTime = 0
    this.pocketTime = 0
    this.rideDir = wave.kind === 'left' ? -1 : wave.kind === 'right' ? 1 : this.x >= wave.peakX ? 1 : -1
    this.heading = Math.PI
    this.audio.whoosh()
  }

  private lateralWindow(wave: LiveWave) {
    const dx = this.x - wave.peakX
    if (wave.kind === 'right') return dx > -3.4 && dx < 9
    if (wave.kind === 'left') return dx < 3.4 && dx > -9
    if (wave.kind === 'aframe') return Math.abs(dx) < 5
    return Math.abs(dx) < 18
  }

  private updateRide(dt: number) {
    const wave = this.rideWave
    if (!wave || !wave.active) {
      this.finishRide(true)
      return
    }
    const input = this.inputVector()
    const carve = input.x
    this.rideDir = wave.kind === 'aframe' ? (carve === 0 ? this.rideDir : Math.sign(carve) || this.rideDir) : this.rideDir
    const along = 6.1 + Math.min(2.4, this.rideTime)
    this.x += this.rideDir * along * dt + carve * 2.8 * dt
    this.z = wave.crestZ - 1.35
    this.vx = this.rideDir * along
    this.vz = -(6.8 + wave.jack * 1.35)
    this.heading = Math.PI + this.rideDir * 0.72 + carve * 0.25
    this.rideTime += dt
    if (Math.abs(carve) > 0.2 && Math.random() < dt * 5) this.audio.carve()

    const foam = oceanFoam(this.x, this.z + 0.35, [wave])
    const pocket = foam < 0.3 && wave.breakT > 0.04
    if (pocket) {
      this.pocketTime += dt
      this.score += dt * 48
    }
    if (foam > 0.58) {
      this.wipe(wave.kind === 'closeout' ? this.labels.closeoutWipe : this.labels.latePopup)
      return
    }
    if (this.actionPressed) {
      this.finishRide(true)
      return
    }
    const shoulderEnd = wave.kind === 'aframe' ? 14 : 18
    if (Math.abs(this.x - wave.peakX) > shoulderEnd || this.rideTime > 8) this.finishRide(true)
  }

  private finishRide(clean: boolean) {
    const wave = this.rideWave
    const gained = Math.round(90 + this.pocketTime * 54)
    this.score += gained
    this.rides += 1
    if (wave) wave.resolved = true
    this.resolvedCount += 1
    const label =
      wave?.kind === 'left' ? this.labels.cleanLeft : wave?.kind === 'aframe' ? this.labels.cleanAframe : this.labels.cleanRight
    this.toast(`${clean ? label : this.labels.kickout} +${gained}`)
    this.audio.chime()
    this.state = 'paddle'
    this.rideWave = null
    this.z = Math.min(LINEUP_Z + 1.5, this.z + 3.2)
    this.vz = 1.1
    this.heading = 0
  }

  private wipe(reason: string) {
    if (this.state === 'wipeout') return
    this.state = 'wipeout'
    this.wipeTimer = 1.45
    this.shake = 0.62
    this.wipeouts += 1
    this.stamina = Math.max(20, this.stamina - 18)
    const wave = this.rideWave ?? this.nearestWave()
    if (wave && !wave.resolved) {
      wave.resolved = true
      this.resolvedCount += 1
    }
    this.rideWave = null
    this.toast(reason)
    this.audio.crash()
    this.burstSpray()
  }

  private updateWipeout(dt: number) {
    this.wipeTimer -= dt
    this.z -= 2.6 * dt
    this.x += Math.sin(this.time * 14) * dt * 1.6
    if (this.wipeTimer <= 0) {
      this.state = 'paddle'
      this.z = LINEUP_Z
      this.vz = 0
      this.vx = 0
      this.heading = 0
    }
  }

  private resolvePasses() {
    for (const wave of this.waves) {
      if (!wave.active || wave.resolved) continue
      const passedSurfer = wave.crestZ < this.z - 1.4
      const passedLineup = wave.crestZ < BREAK_Z - 1.5 && this.state !== 'ride'
      if (!passedSurfer && !passedLineup) continue
      if (this.state === 'ride' && this.rideWave === wave) continue
      wave.resolved = true
      this.resolvedCount += 1
      if (wave.kind === 'closeout') {
        this.score += 100
        this.smartPasses += 1
        this.toast(`${this.labels.smartPass} +100`)
        this.audio.chime()
      } else {
        this.toast(this.labels.missed)
      }
    }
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

  private placeSurfer() {
    const y = oceanHeight(this.x, this.z, this.time, this.waves)
    this.surfer.position.set(this.x, y + 0.04, this.z)
    this.surfer.rotation.y = this.heading
    const riding = this.state === 'ride'
    this.prone.visible = !riding
    this.stand.visible = riding
    const stroke = this.state === 'paddle' ? Math.sin(this.time * 9.5) * 0.55 : 0
    this.arms.forEach((arm, index) => {
      arm.rotation.x = stroke * (index === 0 ? 1 : -1)
    })
    if (this.state === 'wipeout') this.surfer.rotation.z = Math.sin(this.time * 16) * 0.9
    else this.surfer.rotation.z = riding ? this.inputVector().x * -0.28 : 0
    this.surfer.rotation.x = riding ? -0.08 : 0
  }

  private updateCamera(dt: number) {
    const incoming = this.waves.find((wave) => wave.active)
    const riding = this.state === 'ride'
    const focusX = incoming ? this.x * 0.62 + incoming.peakX * 0.38 : this.x
    const waveZ = incoming ? incoming.crestZ : this.z + 12
    const lookZ = riding ? this.z + 2.5 : Math.min(waveZ, this.z + 16)
    const side = riding ? (this.rideDir > 0 ? -7.4 : 7.4) : 3.4
    const target = new THREE.Vector3(
      this.x + side,
      riding ? 5.0 : 6.3,
      this.z - (riding ? 11.0 : 12.4),
    )
    if (incoming && incoming.crestZ < this.z - 1) {
      target.y = Math.max(target.y, incoming.amp + 3.4)
    }
    this.camera.position.lerp(target, 1 - Math.pow(0.0008, dt))
    this.camera.position.z = Math.min(this.camera.position.z, this.z - 8.5)
    if (incoming && incoming.crestZ < this.camera.position.z + 8) {
      this.camera.position.y = Math.max(this.camera.position.y, incoming.amp + 4.2)
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt)
      this.camera.position.x += (Math.random() - 0.5) * this.shake
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.6
    }
    this.look.lerp(new THREE.Vector3(focusX, riding ? 1.5 : 1.7, lookZ), 1 - Math.pow(0.001, dt))
    this.camera.lookAt(this.look)
  }

  private burstSpray() {
    const pos = this.spray.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < 140; i += 1) {
      pos.setXYZ(i, this.x, 0.7, this.z)
      this.sprayVel[i * 3] = (Math.random() - 0.5) * 7
      this.sprayVel[i * 3 + 1] = 2.2 + Math.random() * 5.5
      this.sprayVel[i * 3 + 2] = (Math.random() - 0.5) * 7
    }
    pos.needsUpdate = true
    ;(this.spray.material as THREE.PointsMaterial).opacity = 0.92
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
    material.opacity = Math.min(0.85, material.opacity + dt * 1.4)
    const pos = this.lipSpray.geometry.getAttribute('position') as THREE.BufferAttribute
    const peelX =
      wave.kind === 'right'
        ? wave.peakX - 1 + wave.peel * 16
        : wave.kind === 'left'
          ? wave.peakX + 1 - wave.peel * 16
          : wave.peakX + Math.sin(this.time * 2.2) * wave.peel * 10
    for (let i = 0; i < 180; i += 1) {
      if (pos.getY(i) < -1 || Math.random() < dt * 1.8) {
        const spread = wave.kind === 'closeout' ? (Math.random() - 0.5) * 36 : (Math.random() - 0.5) * 4.5
        pos.setXYZ(i, peelX + spread, wave.amp * 0.72, wave.crestZ + (Math.random() - 0.5) * 1.2)
        this.lipVel[i * 3] = (Math.random() - 0.5) * 2.2
        this.lipVel[i * 3 + 1] = 1.4 + Math.random() * 3.2
        this.lipVel[i * 3 + 2] = -1.5 - Math.random() * 2.4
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
    this.material.uniforms.uStroke.value = paddling ? 0.7 : 0.08
    const coach = this.waves.find((wave) => wave.active && !wave.resolved)
    this.material.uniforms.uCoach.value = this.hints && coach ? 1 : 0
    this.material.uniforms.uCoachX.value = coach?.peakX ?? 0
    this.material.uniforms.uCoachZ.value = coach?.crestZ ?? 0
  }

  private currentAction(): HudState['action'] {
    if (this.state === 'ride') return 'kickout'
    const wave = this.nearestWave()
    if (wave && wave.crestZ - this.z < 3.4 && wave.crestZ - this.z > -0.25) return 'popup'
    return 'paddle'
  }

  private emitHud() {
    this.onHud({
      score: Math.round(this.score),
      stamina: Math.round(this.stamina),
      wave: Math.min(this.queue.length, this.resolvedCount + 1),
      total: this.queue.length,
      phase: this.state === 'ride' ? 'ride' : this.state === 'wipeout' ? 'wipeout' : 'lineup',
      action: this.currentAction(),
      riding: this.state === 'ride',
    })
  }

  private toast(text: string) {
    this.onToast({ id: this.toastId, text })
    this.toastId += 1
  }

  private finish() {
    this.ended = true
    this.onEnd({
      score: Math.round(this.score),
      rides: this.rides,
      smartPasses: this.smartPasses,
      wipeouts: this.wipeouts,
      waves: this.queue.length,
    })
  }
}
