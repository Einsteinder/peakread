import { OceanAudio } from './audio'
import { SCENARIOS, sessionScenarios, type Point, type Scenario, type WaveType } from './scenarios'

export type GameMode = 'daily' | 'free'

export type HudState = {
  score: number
  stamina: number
  readiness: number
  wave: number
  total: number
  phase: 'lineup' | 'ride' | 'wipeout'
  action: 'paddle' | 'popup' | 'kickout'
  riding: boolean
  title: string
}

export type Toast = { id: number; text: string }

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

export type CameraFx = { shake: number; zoom: number }

type Options = {
  mode: GameMode
  hints: boolean
  sound: boolean
  lang: 'en' | 'zh'
  labels: Labels
  onHud: (hud: HudState) => void
  onToast: (toast: Toast) => void
  onEnd: (result: SessionResult) => void
  onCamera: (fx: CameraFx) => void
}

type Phase = 'load' | 'paddle' | 'ride' | 'wipeout' | 'settle'

type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number }

const DAILY_WAVES = SCENARIOS.length

export class VideoSurferGame {
  private video: HTMLVideoElement
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private opts: Options
  private audio = new OceanAudio()
  private raf = 0
  private last = 0
  private running = false

  private mode: GameMode
  private hints: boolean
  private labels: Labels
  private lang: 'en' | 'zh'

  private waveIndex = 0
  private scenario: Scenario = SCENARIOS[0]
  private phase: Phase = 'load'
  private score = 0
  private stamina = 100
  private readiness = 0
  private rides = 0
  private smartPasses = 0
  private wipeouts = 0
  private wavesDone = 0
  private combo = 0

  private x = 0.5
  private y = 0.5
  private vx = 0
  private vy = 0
  private heading = -Math.PI / 2
  private keys = new Set<string>()
  private stick = { x: 0, y: 0 }
  private pointer: Point | null = null
  private actionHeld = false
  private spaceWasHeld = false

  private trail: Point[] = []
  private particles: Particle[] = []
  private shake = 0
  private zoom = 1
  private settleUntil = 0
  private wipeUntil = 0
  private resolved = false
  private offLine = 0
  private toastId = 0
  private hudAcc = 0
  private ended = false
  private loadToken = 0

  constructor(video: HTMLVideoElement, canvas: HTMLCanvasElement, opts: Options) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unsupported')
    this.video = video
    this.canvas = canvas
    this.ctx = ctx
    this.opts = opts
    this.mode = opts.mode
    this.hints = opts.hints
    this.labels = opts.labels
    this.lang = opts.lang
    this.audio.setEnabled(opts.sound)
  }

  start() {
    this.running = true
    this.bind()
    void this.audio.unlock()
    this.loadWave(0)
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.tick)
    this.publishHud()
    ;(window as Window & { __peakread?: Record<string, unknown> }).__peakread = {
      snapshot: () => this.snapshot(),
      catchWave: () => this.debugCatch(),
      holdBack: () => this.debugHoldBack(),
      enterCloseout: () => this.debugEnterCloseout(),
    }
  }

  dispose() {
    this.running = false
    cancelAnimationFrame(this.raf)
    this.unbind()
    this.video.pause()
    this.audio.dispose()
    const w = window as Window & { __peakread?: unknown }
    if (w.__peakread) delete w.__peakread
  }

  setHints(hints: boolean) {
    this.hints = hints
  }

  setSound(sound: boolean) {
    this.audio.setEnabled(sound)
  }

  setLabels(labels: Labels, lang: 'en' | 'zh') {
    this.labels = labels
    this.lang = lang
    this.publishHud()
  }

  setStick(x: number, y: number) {
    this.stick = { x, y }
  }

  setAction(held: boolean) {
    if (this.actionHeld && !held) this.onActionRelease()
    this.actionHeld = held
  }

  endFree() {
    if (this.mode !== 'free' || this.ended) return
    this.finish()
  }

  snapshot() {
    return {
      phase: this.phase,
      score: this.score,
      stamina: Math.round(this.stamina),
      readiness: Math.round(this.readiness),
      wave: this.waveIndex + 1,
      waveType: this.scenario.waveType,
      scenario: this.scenario.id,
      x: this.x,
      y: this.y,
      currentTime: this.video.currentTime,
      videoReady: this.video.readyState >= 2 && this.video.videoWidth > 0,
      videoWidth: this.video.videoWidth,
      videoHeight: this.video.videoHeight,
      paused: this.video.paused,
      rides: this.rides,
      smartPasses: this.smartPasses,
      wipeouts: this.wipeouts,
      ended: this.ended,
    }
  }

  /** Test helper: place the rider and pop up, used by browser checks. */
  debugCatch() {
    this.x = this.scenario.peakPoint.x
    this.y = this.scenario.peakPoint.y
    this.readiness = 100
    const mid = (this.scenario.takeoffWindowSec[0] + this.scenario.takeoffWindowSec[1]) / 2
    if (this.video.currentTime < mid) this.video.currentTime = mid
    this.tryPopup()
  }

  debugHoldBack() {
    this.x = this.scenario.lineup.x
    this.y = Math.min(this.scenario.lineup.y, (this.scenario.holdLineY ?? 0.3) - 0.04)
  }

  debugEnterCloseout() {
    this.x = this.scenario.peakPoint.x
    this.y = this.scenario.peakPoint.y + 0.08
  }

  private bind() {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    this.canvas.addEventListener('pointermove', this.onPointerMove)
    this.canvas.addEventListener('pointerup', this.onPointerUp)
    this.canvas.addEventListener('pointercancel', this.onPointerUp)
    window.addEventListener('resize', this.resize)
  }

  private unbind() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointercancel', this.onPointerUp)
    window.removeEventListener('resize', this.resize)
  }

  private onKeyDown = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase()
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'].includes(key) || event.key === ' ') {
      event.preventDefault()
    }
    this.keys.add(key === ' ' ? ' ' : key)
    if (event.key === ' ' && !this.spaceWasHeld) {
      this.spaceWasHeld = true
      this.actionHeld = true
    }
    void this.audio.unlock()
  }

  private onKeyUp = (event: KeyboardEvent) => {
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase()
    this.keys.delete(key)
    if (event.key === ' ') {
      this.spaceWasHeld = false
      this.actionHeld = false
      this.onActionRelease()
    }
  }

  private onPointerDown = (event: PointerEvent) => {
    this.canvas.setPointerCapture(event.pointerId)
    this.pointer = this.eventToVideo(event)
    if (event.pointerType === 'mouse') this.actionHeld = true
    void this.audio.unlock()
  }

  private onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || event.buttons > 0 || this.pointer) {
      this.pointer = this.eventToVideo(event)
    }
  }

  private onPointerUp = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && this.actionHeld) {
      this.actionHeld = false
      this.onActionRelease()
    }
    if (event.pointerType !== 'mouse') this.pointer = null
  }

  private onActionRelease() {
    if (this.phase === 'paddle') this.tryPopup()
    else if (this.phase === 'ride') this.kickOut()
  }

  private loadWave(index: number) {
    this.waveIndex = index
    this.scenario = sessionScenarios(this.mode, index)
    this.phase = 'load'
    this.resolved = false
    this.offLine = 0
    this.combo = 0
    this.readiness = 0
    this.x = this.scenario.lineup.x
    this.y = this.scenario.lineup.y
    this.vx = 0
    this.vy = 0
    this.pointer = null
    this.stick = { x: 0, y: 0 }
    this.trail = []
    this.particles = []
    this.video.pause()
    this.video.playbackRate = 1
    this.video.src = this.scenario.video
    this.video.muted = true
    this.video.playsInline = true
    const token = ++this.loadToken
    const begin = () => {
      if (token !== this.loadToken || !this.running) return
      this.phase = 'paddle'
      this.video.currentTime = 0
      void this.video.play().catch(() => undefined)
      this.publishHud()
    }
    if (this.video.readyState >= 2) begin()
    else this.video.onloadeddata = begin
    this.resize()
    this.publishHud()
  }

  private tick = (now: number) => {
    if (!this.running) return
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.update(dt, now)
    this.draw()
    this.raf = requestAnimationFrame(this.tick)
  }

  private update(dt: number, now: number) {
    this.shake = Math.max(0, this.shake - dt * 2.4)
    this.zoom += ((this.phase === 'ride' ? 1.06 : this.phase === 'wipeout' ? 1.12 : 1) - this.zoom) * Math.min(1, dt * 4)
    this.opts.onCamera({ shake: this.shake, zoom: this.zoom })

    if (this.phase === 'settle') {
      if (now >= this.settleUntil) this.advance()
      return
    }
    if (this.phase === 'load') return

    if (this.phase === 'wipeout') {
      this.video.playbackRate = 0.45
      this.spawnSpray(10, 1.4)
      if (now >= this.wipeUntil) {
        this.video.playbackRate = 1
        this.resolveWave()
      }
      this.stepParticles(dt)
      return
    }

    this.steer(dt)
    this.stepParticles(dt)
    this.trail.push({ x: this.x, y: this.y })
    if (this.trail.length > 28) this.trail.shift()

    const t = this.video.currentTime
    if (this.phase === 'paddle') this.updatePaddle(dt, t)
    if (this.phase === 'ride') this.updateRide(dt, t)

    if (this.video.ended || (this.video.duration && t >= this.video.duration - 0.05)) {
      if (!this.resolved) this.onClipEnded()
    }

    this.hudAcc += dt
    if (this.hudAcc > 0.08) {
      this.hudAcc = 0
      this.publishHud()
    }
  }

  private updatePaddle(dt: number, t: number) {
    const peak = this.scenario.peakPoint
    const dist = Math.hypot(this.x - peak.x, this.y - peak.y)
    const sprint = this.actionHeld || this.keys.has(' ')
    if (dist < 0.2) this.readiness = Math.min(100, this.readiness + dt * (sprint ? 38 : 22))
    else this.readiness = Math.max(0, this.readiness - dt * 8)

    if (sprint) {
      this.stamina = Math.max(0, this.stamina - dt * 16)
      if (Math.random() < dt * 8) this.audio.paddle()
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 7)
    }

    if (this.scenario.waveType === 'closeout') {
      const brk = this.scenario.breakSec ?? 2.3
      if (t >= brk && !this.resolved) this.resolveCloseout()
      return
    }

    const [, windowEnd] = this.scenario.takeoffWindowSec
    if (t > windowEnd + 0.35 && !this.resolved) {
      this.toast(this.labels.missed)
      this.settle()
    }
  }

  private updateRide(dt: number, t: number) {
    const pocket = this.pocketAt(t)
    const dist = Math.hypot(this.x - pocket.x, this.y - pocket.y)
    const ahead = this.isAheadOfBreak(pocket)
    if (dist < 0.24 && ahead) {
      this.offLine = 0
      this.combo += dt
      this.score += dt * (18 + Math.min(24, this.combo * 6))
      if (Math.random() < dt * 10) {
        this.spawnSpray(3, 0.7)
        this.audio.carve()
      }
    } else {
      this.offLine += dt
      if (this.offLine > 1.15 || dist > 0.42) {
        this.wipe('late')
        return
      }
    }

    const path = this.scenario.peelPath
    const end = path[path.length - 1]
    if (t >= end.t + 0.15) this.finishRide()
  }

  private resolveCloseout() {
    const hold = this.scenario.holdLineY ?? 0.3
    const inWall = this.y >= hold
    if (inWall || this.phase === 'ride') {
      this.wipe('closeout')
      return
    }
    this.score += 150
    this.smartPasses += 1
    this.toast(`${this.labels.smartPass} +150`)
    this.audio.chime()
    this.settle()
  }

  private tryPopup() {
    if (this.phase !== 'paddle' || this.resolved) return
    const t = this.video.currentTime
    const [start, end] = this.scenario.takeoffWindowSec
    if (this.scenario.waveType === 'closeout') {
      this.wipe('closeout')
      return
    }
    if (t < start) {
      this.wipe('early')
      return
    }
    if (t > end) {
      this.wipe('late')
      return
    }
    const peak = this.scenario.peakPoint
    const dist = Math.hypot(this.x - peak.x, this.y - peak.y)
    if (dist > 0.22 || this.stamina < 4) {
      this.toast(this.labels.missed)
      this.settle()
      return
    }
    this.phase = 'ride'
    this.combo = 0.2
    this.score += 40 + Math.round(this.readiness * 0.4)
    this.shake = 0.55
    this.audio.whoosh()
    this.audio.chime()
    this.spawnSpray(16, 1.1)
    this.publishHud()
  }

  private kickOut() {
    if (this.phase !== 'ride') return
    this.score += 20
    this.rides += 1
    this.toast(this.labels.kickout)
    this.settle()
  }

  private finishRide() {
    this.rides += 1
    const bonus = 80 + Math.round(this.combo * 30)
    this.score += bonus
    this.toast(`${this.cleanLabel()} +${bonus}`)
    this.audio.chime()
    this.settle()
  }

  private wipe(kind: 'closeout' | 'late' | 'early') {
    if (this.resolved || this.phase === 'wipeout') return
    this.phase = 'wipeout'
    this.wipeouts += 1
    this.shake = 1
    this.zoom = 1.14
    this.wipeUntil = performance.now() + 1500
    this.audio.crash()
    this.spawnSpray(28, 1.8)
    const text =
      kind === 'closeout' ? this.labels.closeoutWipe : kind === 'early' ? this.labels.earlyPopup : this.labels.latePopup
    this.toast(text)
    this.publishHud()
  }

  private onClipEnded() {
    if (this.phase === 'ride') this.finishRide()
    else if (this.scenario.waveType === 'closeout') this.resolveCloseout()
    else if (!this.resolved) {
      this.toast(this.labels.missed)
      this.settle()
    }
  }

  private settle() {
    this.resolved = true
    this.phase = 'settle'
    this.wavesDone += 1
    this.video.playbackRate = 1
    this.settleUntil = performance.now() + 1100
    this.publishHud()
  }

  private resolveWave() {
    this.settle()
  }

  private advance() {
    const next = this.waveIndex + 1
    if (this.mode === 'daily' && next >= DAILY_WAVES) {
      this.finish()
      return
    }
    this.stamina = Math.min(100, this.stamina + 18)
    this.loadWave(next)
  }

  private finish() {
    if (this.ended) return
    this.ended = true
    this.running = false
    this.video.pause()
    this.opts.onEnd({
      score: Math.round(this.score),
      rides: this.rides,
      smartPasses: this.smartPasses,
      wipeouts: this.wipeouts,
      waves: this.wavesDone,
    })
  }

  private steer(dt: number) {
    let ax = 0
    let ay = 0
    if (this.keys.has('a') || this.keys.has('arrowleft')) ax -= 1
    if (this.keys.has('d') || this.keys.has('arrowright')) ax += 1
    if (this.keys.has('w') || this.keys.has('arrowup')) ay -= 1
    if (this.keys.has('s') || this.keys.has('arrowdown')) ay += 1
    ax += this.stick.x
    ay += this.stick.y

    if (this.pointer) {
      const dx = this.pointer.x - this.x
      const dy = this.pointer.y - this.y
      ax += Math.max(-1, Math.min(1, dx * 6))
      ay += Math.max(-1, Math.min(1, dy * 6))
    }

    const sprint = (this.actionHeld || this.keys.has(' ')) && this.phase === 'paddle' && this.stamina > 1
    const speed = this.phase === 'ride' ? 0.36 : sprint ? 0.26 : 0.16
    const len = Math.hypot(ax, ay)
    if (len > 0.08) {
      ax /= len
      ay /= len
      this.vx += (ax * speed - this.vx) * Math.min(1, dt * 8)
      this.vy += (ay * speed - this.vy) * Math.min(1, dt * 8)
      this.heading = Math.atan2(ay, ax)
    } else {
      this.vx *= Math.max(0, 1 - dt * 4)
      this.vy *= Math.max(0, 1 - dt * 4)
    }

    if (this.phase === 'ride') {
      const t = this.video.currentTime
      const pocket = this.pocketAt(t)
      const ahead = this.pocketAt(t + 0.28)
      this.vx += ((ahead.x - pocket.x) / 0.28) * dt * 1.15
      this.vy += ((ahead.y - pocket.y) / 0.28) * dt * 1.15
      this.vx += (pocket.x - this.x) * dt * 2.1
      this.vy += (pocket.y - this.y) * dt * 2.1
    }

    this.x = clamp(this.x + this.vx * dt, 0.04, 0.96)
    this.y = clamp(this.y + this.vy * dt, 0.06, 0.94)
  }

  private pocketAt(t: number): Point {
    const path = this.scenario.peelPath
    if (t <= path[0].t) return path[0]
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i - 1]
      const b = path[i]
      if (t <= b.t) {
        const u = (t - a.t) / Math.max(0.001, b.t - a.t)
        return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }
      }
    }
    return path[path.length - 1]
  }

  private isAheadOfBreak(pocket: Point) {
    if (this.scenario.waveType === 'left') return this.x <= pocket.x + 0.22
    if (this.scenario.waveType === 'right') return this.x >= pocket.x - 0.22
    return true
  }

  private cleanLabel() {
    const kind: WaveType = this.scenario.waveType
    if (kind === 'left') return this.labels.cleanLeft
    if (kind === 'a-frame') return this.labels.cleanAframe
    return this.labels.cleanRight
  }

  private toast(text: string) {
    this.toastId += 1
    this.opts.onToast({ id: this.toastId, text })
  }

  private publishHud() {
    const total = this.mode === 'daily' ? DAILY_WAVES : Math.max(DAILY_WAVES, this.waveIndex + 1)
    this.opts.onHud({
      score: Math.round(this.score),
      stamina: Math.round(this.stamina),
      readiness: Math.round(this.readiness),
      wave: this.waveIndex + 1,
      total,
      phase: this.phase === 'ride' ? 'ride' : this.phase === 'wipeout' ? 'wipeout' : 'lineup',
      action: this.phase === 'ride' ? 'kickout' : this.inTakeoff() ? 'popup' : 'paddle',
      riding: this.phase === 'ride',
      title: this.scenario.title[this.lang],
    })
  }

  private inTakeoff() {
    const t = this.video.currentTime
    return this.phase === 'paddle' && t >= this.scenario.takeoffWindowSec[0] && t <= this.scenario.takeoffWindowSec[1]
  }

  private resize = () => {
    const rect = this.canvas.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr))
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr))
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  private eventToVideo(event: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect()
    const sx = event.clientX - rect.left
    const sy = event.clientY - rect.top
    return this.screenToVideo(sx, sy, rect.width, rect.height)
  }

  private cover(viewW: number, viewH: number) {
    const vw = this.video.videoWidth || 1280
    const vh = this.video.videoHeight || 720
    const scale = Math.max(viewW / vw, viewH / vh)
    const drawW = vw * scale
    const drawH = vh * scale
    return { ox: (viewW - drawW) / 2, oy: (viewH - drawH) / 2, drawW, drawH }
  }

  private videoToScreen(p: Point, viewW: number, viewH: number) {
    const c = this.cover(viewW, viewH)
    return { x: c.ox + p.x * c.drawW, y: c.oy + p.y * c.drawH }
  }

  private screenToVideo(sx: number, sy: number, viewW: number, viewH: number): Point {
    const c = this.cover(viewW, viewH)
    return {
      x: clamp((sx - c.ox) / c.drawW, 0, 1),
      y: clamp((sy - c.oy) / c.drawH, 0, 1),
    }
  }

  private draw() {
    const rect = this.canvas.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    const ctx = this.ctx
    ctx.clearRect(0, 0, w, h)
    if (w < 2 || h < 2) return

    this.drawAmbientSpray(w, h)

    if (this.hints && this.phase === 'paddle') this.drawCoach(w, h)

    if (this.trail.length > 1) {
      ctx.beginPath()
      this.trail.forEach((p, i) => {
        const s = this.videoToScreen(p, w, h)
        if (i === 0) ctx.moveTo(s.x, s.y)
        else ctx.lineTo(s.x, s.y)
      })
      ctx.strokeStyle = 'rgba(236, 248, 246, 0.38)'
      ctx.lineWidth = this.phase === 'ride' ? 7 : 3.5
      ctx.lineCap = 'round'
      ctx.stroke()
    }

    for (const p of this.particles) {
      const s = this.videoToScreen(p, w, h)
      const a = Math.max(0, p.life / p.max)
      ctx.fillStyle = `rgba(244, 250, 248, ${0.15 + a * 0.55})`
      ctx.beginPath()
      ctx.arc(s.x, s.y, p.r * (0.6 + a), 0, Math.PI * 2)
      ctx.fill()
    }

    this.drawBoard(w, h)

    if (this.phase === 'wipeout') {
      ctx.fillStyle = `rgba(230, 244, 242, ${0.18 + this.shake * 0.2})`
      ctx.fillRect(0, 0, w, h)
    }
  }

  private drawBoard(w: number, h: number) {
    const s = this.videoToScreen({ x: this.x, y: this.y }, w, h)
    const ctx = this.ctx
    ctx.save()
    ctx.translate(s.x, s.y)
    ctx.rotate(this.heading + Math.PI / 2)
    const standing = this.phase === 'ride'
    const len = standing ? 34 : 28
    const wid = standing ? 8 : 7
    ctx.fillStyle = 'rgba(244, 236, 214, 0.72)'
    ctx.strokeStyle = 'rgba(20, 40, 44, 0.45)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(0, -len / 2)
    ctx.quadraticCurveTo(wid, -len / 6, wid * 0.7, len / 2)
    ctx.quadraticCurveTo(0, len / 2 + 3, -wid * 0.7, len / 2)
    ctx.quadraticCurveTo(-wid, -len / 6, 0, -len / 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = standing ? 'rgba(18, 36, 40, 0.7)' : 'rgba(18, 36, 40, 0.55)'
    ctx.beginPath()
    ctx.ellipse(0, standing ? -2 : 2, 3.2, standing ? 6 : 4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  private drawCoach(w: number, h: number) {
    const peak = this.videoToScreen(this.scenario.peakPoint, w, h)
    const pulse = 0.55 + Math.sin(performance.now() / 280) * 0.25
    const ctx = this.ctx
    const grd = ctx.createRadialGradient(peak.x, peak.y, 4, peak.x, peak.y, 46)
    grd.addColorStop(0, `rgba(255, 236, 190, ${0.28 * pulse})`)
    grd.addColorStop(1, 'rgba(255, 236, 190, 0)')
    ctx.fillStyle = grd
    ctx.beginPath()
    ctx.arc(peak.x, peak.y, 46, 0, Math.PI * 2)
    ctx.fill()

    if (this.scenario.waveType !== 'closeout' && this.phase === 'paddle') {
      const pocket = this.videoToScreen(this.pocketAt(Math.max(this.video.currentTime, this.scenario.peelPath[0].t)), w, h)
      ctx.strokeStyle = 'rgba(186, 230, 220, 0.28)'
      ctx.setLineDash([5, 7])
      ctx.beginPath()
      ctx.moveTo(peak.x, peak.y)
      ctx.lineTo(pocket.x, pocket.y)
      ctx.stroke()
      ctx.setLineDash([])
    }
  }

  private drawAmbientSpray(w: number, h: number) {
    if (this.particles.length > 80) return
    if (Math.random() < 0.35) {
      this.particles.push({
        x: Math.random(),
        y: 0.72 + Math.random() * 0.26,
        vx: (Math.random() - 0.5) * 0.02,
        vy: -0.01 - Math.random() * 0.02,
        life: 0.8,
        max: 0.8,
        r: 1.2 + Math.random() * 1.8,
      })
    }
    void w
    void h
  }

  private spawnSpray(count: number, power: number) {
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        x: this.x + (Math.random() - 0.5) * 0.03,
        y: this.y + (Math.random() - 0.5) * 0.03,
        vx: (Math.random() - 0.5) * 0.08 * power,
        vy: (Math.random() - 0.5) * 0.08 * power,
        life: 0.35 + Math.random() * 0.4,
        max: 0.7,
        r: 1.5 + Math.random() * 2.4,
      })
    }
  }

  private stepParticles(dt: number) {
    for (const p of this.particles) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.life -= dt
    }
    this.particles = this.particles.filter((p) => p.life > 0)
  }
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n))
}
