import type { Lang, Point, Scenario, WaveCall } from '../types'
import { breakAmount, clamp, crestY, hash, lerp, readBreakT } from './geometry'

export type FrameState = {
  progress: number
  time: number
  paused: boolean
  tap: Point | null
  showOverlays: boolean
  call: WaveCall | null
}

function resizeCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const nextW = Math.max(1, Math.round(width * dpr))
  const nextH = Math.max(1, Math.round(height * dpr))
  if (canvas.width !== nextW || canvas.height !== nextH) {
    canvas.width = nextW
    canvas.height = nextH
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

function drawWater(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, scenario: Scenario) {
  const water = ctx.createLinearGradient(0, 0, 0, h)
  water.addColorStop(0, '#08343c')
  water.addColorStop(0.28, '#0c4650')
  water.addColorStop(0.62, '#146068')
  water.addColorStop(1, scenario.sim.bar === 'reef' ? '#1a534c' : '#1f746c')
  ctx.fillStyle = water
  ctx.fillRect(0, 0, w, h)

  for (let band = 0; band < 9; band += 1) {
    const y = h * (0.06 + band * 0.09) + Math.sin(time * 0.35 + band) * 3
    ctx.fillStyle = `rgba(8, 28, 34, ${0.04 + (band % 2) * 0.03})`
    ctx.fillRect(0, y, w, h * 0.035)
  }

  const shallow = ctx.createLinearGradient(0, h * 0.58, 0, h)
  shallow.addColorStop(0, 'rgba(214, 186, 128, 0)')
  shallow.addColorStop(1, scenario.sim.bar === 'reef' ? 'rgba(78, 92, 64, 0.42)' : 'rgba(214, 184, 128, 0.4)')
  ctx.fillStyle = shallow
  ctx.fillRect(0, h * 0.58, w, h * 0.42)

  for (let i = 0; i < 70; i += 1) {
    const x = hash(i * 3.1) * w
    const y = hash(i * 7.7) * h
    const drift = Math.sin(time * 0.45 + i) * 8
    ctx.fillStyle = `rgba(236, 246, 242, ${0.03 + hash(i) * 0.05})`
    ctx.beginPath()
    ctx.ellipse(x + drift, y, 14 + hash(i + 2) * 26, 2.4, 0.1, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawBathymetry(ctx: CanvasRenderingContext2D, w: number, h: number, scenario: Scenario) {
  const peakX = scenario.peakPoint.x * w
  const peakY = scenario.peakPoint.y * h

  if (scenario.sim.bar === 'sandbar' || scenario.sim.bar === 'wide-bar') {
    const wide = scenario.sim.bar === 'wide-bar'
    ctx.save()
    ctx.translate(peakX, peakY + h * 0.08)
    ctx.rotate(scenario.sim.swellAngle * 2)
    const bar = ctx.createRadialGradient(0, 0, 6, 0, 0, w * (wide ? 0.55 : 0.28))
    bar.addColorStop(0, 'rgba(226, 198, 140, 0.42)')
    bar.addColorStop(0.45, 'rgba(120, 168, 142, 0.22)')
    bar.addColorStop(1, 'rgba(120, 168, 142, 0)')
    ctx.fillStyle = bar
    ctx.beginPath()
    ctx.ellipse(0, 0, w * (wide ? 0.52 : 0.26), h * (wide ? 0.1 : 0.075), 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    const channelX = scenario.peel === 'left' ? peakX + w * 0.22 : peakX - w * 0.22
    const channel = ctx.createRadialGradient(channelX, peakY, 4, channelX, peakY + h * 0.04, w * 0.16)
    channel.addColorStop(0, 'rgba(4, 22, 28, 0.38)')
    channel.addColorStop(1, 'rgba(4, 22, 28, 0)')
    ctx.fillStyle = channel
    ctx.beginPath()
    ctx.ellipse(channelX, peakY + h * 0.05, w * 0.09, h * 0.18, 0.15, 0, Math.PI * 2)
    ctx.fill()
  }

  if (scenario.sim.bar === 'reef') {
    ctx.fillStyle = 'rgba(22, 36, 30, 0.46)'
    ctx.beginPath()
    ctx.moveTo(0, h * 0.74)
    ctx.bezierCurveTo(w * 0.22, h * 0.58, w * 0.4, h * 0.5, peakX, h * 0.52)
    ctx.bezierCurveTo(w * 0.7, h * 0.5, w * 0.86, h * 0.62, w, h * 0.72)
    ctx.lineTo(w, h)
    ctx.lineTo(0, h)
    ctx.closePath()
    ctx.fill()

    for (let i = 0; i < 36; i += 1) {
      const x = hash(i + 20) * w
      const y = h * (0.54 + hash(i + 40) * 0.38)
      ctx.fillStyle = `rgba(16, 26, 20, ${0.16 + hash(i) * 0.24})`
      ctx.beginPath()
      ctx.ellipse(x, y, 8 + hash(i + 3) * 20, 4 + hash(i + 5) * 7, hash(i) * 2, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.strokeStyle = 'rgba(18, 28, 22, 0.55)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(w * 0.06, h * 0.62)
    ctx.quadraticCurveTo(peakX, h * 0.5, w * 0.94, h * 0.64)
    ctx.stroke()
  }

  if (scenario.sim.bar === 'point-left' || scenario.sim.bar === 'point-right') {
    const fromLeft = scenario.sim.bar === 'point-left'
    ctx.fillStyle = 'rgba(86, 68, 46, 0.62)'
    ctx.beginPath()
    if (fromLeft) {
      ctx.moveTo(0, h * 0.4)
      ctx.quadraticCurveTo(w * 0.2, h * 0.48, w * 0.1, h)
      ctx.lineTo(0, h)
    } else {
      ctx.moveTo(w, h * 0.4)
      ctx.quadraticCurveTo(w * 0.8, h * 0.48, w * 0.9, h)
      ctx.lineTo(w, h)
    }
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = 'rgba(176, 146, 98, 0.28)'
    ctx.beginPath()
    ctx.ellipse(fromLeft ? w * 0.24 : w * 0.76, h * 0.6, w * 0.18, h * 0.09, fromLeft ? -0.35 : 0.35, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawSwellLines(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scenario: Scenario,
  progress: number,
  time: number,
) {
  for (let i = 0; i < 6; i += 1) {
    const y = h * (0.07 + i * 0.055) + Math.sin(time * 0.55 + i) * 2.5 - Math.min(progress, 1) * 8
    ctx.beginPath()
    for (let x = 0; x <= w; x += 6) {
      const nx = x / w
      const yy = y + Math.sin(nx * 7.5 + i * 0.8 + time * 0.25) * 3.2 + (nx - 0.5) * scenario.sim.swellAngle * h
      if (x === 0) ctx.moveTo(x, yy)
      else ctx.lineTo(x, yy)
    }
    ctx.strokeStyle = `rgba(220, 236, 232, ${0.1 + i * 0.02})`
    ctx.lineWidth = 1.4
    ctx.stroke()
  }
}

function sampleCrest(scenario: Scenario, progress: number, w: number, h: number, steps = 80) {
  const points: Point[] = []
  for (let i = 0; i <= steps; i += 1) {
    const nx = i / steps
    points.push({ x: nx * w, y: crestY(nx, scenario, progress) * h })
  }
  return points
}

function faceDepthAt(nx: number, scenario: Scenario, progress: number, h: number, broken: number) {
  const dx = Math.abs(nx - scenario.peakPoint.x)
  const peak = Math.exp(-(dx * dx) / (2 * scenario.sim.peakWidth * scenario.sim.peakWidth))
  const stand = clamp(progress, 0, 1.2)
  return h * (0.028 + stand * 0.035 + peak * scenario.sim.faceSteep * 0.055 + broken * 0.02)
}

function drawWave(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scenario: Scenario,
  progress: number,
  time: number,
) {
  const crest = sampleCrest(scenario, progress, w, h)
  const breakT = readBreakT(progress)
  const steps = crest.length - 1

  ctx.beginPath()
  crest.forEach((point, index) => {
    const shadowY = point.y - 10 - Math.min(progress, 1) * 6
    if (index === 0) ctx.moveTo(point.x, shadowY)
    else ctx.lineTo(point.x, shadowY)
  })
  for (let i = crest.length - 1; i >= 0; i -= 1) ctx.lineTo(crest[i].x, crest[i].y + 2)
  ctx.closePath()
  ctx.fillStyle = 'rgba(6, 28, 34, 0.34)'
  ctx.fill()

  ctx.beginPath()
  crest.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y)
    else ctx.lineTo(point.x, point.y)
  })
  for (let i = crest.length - 1; i >= 0; i -= 1) {
    const nx = i / steps
    const broken = breakAmount(nx, scenario, breakT)
    ctx.lineTo(crest[i].x, crest[i].y + faceDepthAt(nx, scenario, progress, h, broken))
  }
  ctx.closePath()
  const mid = crest[Math.floor(crest.length / 2)]
  const face = ctx.createLinearGradient(0, mid.y, 0, mid.y + h * 0.12)
  face.addColorStop(0, 'rgba(168, 214, 206, 0.55)')
  face.addColorStop(0.45, 'rgba(46, 122, 118, 0.42)')
  face.addColorStop(1, 'rgba(12, 62, 68, 0.05)')
  ctx.fillStyle = face
  ctx.fill()

  const foamTop: Point[] = []
  const foamBottom: Point[] = []
  for (let i = 0; i <= steps; i += 1) {
    const nx = i / steps
    const broken = breakAmount(nx, scenario, breakT)
    if (broken < 0.18) {
      if (foamTop.length > 1) fillFoamBand(ctx, foamTop, foamBottom, time)
      foamTop.length = 0
      foamBottom.length = 0
      continue
    }
    const depth = faceDepthAt(nx, scenario, progress, h, broken)
    foamTop.push({ x: crest[i].x, y: crest[i].y - 1 })
    foamBottom.push({
      x: crest[i].x,
      y: crest[i].y + depth * (0.7 + broken * 1.15) + Math.sin(nx * 28 + time * 2) * 2.5,
    })
  }
  if (foamTop.length > 1) fillFoamBand(ctx, foamTop, foamBottom, time)

  ctx.beginPath()
  crest.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y)
    else ctx.lineTo(point.x, point.y)
  })
  ctx.strokeStyle = 'rgba(236, 246, 242, 0.92)'
  ctx.lineWidth = 3.2 + Math.min(progress, 1) * 1.6
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.stroke()

  for (let i = 0; i < steps; i += 1) {
    const nx = (i + 0.5) / steps
    const broken = breakAmount(nx, scenario, breakT)
    if (broken < 0.4) continue
    ctx.beginPath()
    ctx.moveTo(crest[i].x, crest[i].y)
    ctx.lineTo(crest[i + 1].x, crest[i + 1].y)
    ctx.strokeStyle = `rgba(255, 255, 252, ${0.55 + broken * 0.4})`
    ctx.lineWidth = 6 + broken * 5
    ctx.stroke()
  }

  const peakX = scenario.peakPoint.x * w
  const peakY = crestY(scenario.peakPoint.x, scenario, progress) * h
  if (progress > 0.62) {
    const feather = clamp((progress - 0.62) / 0.38, 0, 1.2)
    ctx.fillStyle = `rgba(250, 252, 250, ${0.2 + feather * 0.35})`
    ctx.beginPath()
    ctx.ellipse(peakX, peakY + 5, 22 + feather * 16, 6 + feather * 3, 0, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < 12; i += 1) {
      const ox = (hash(i + 90) - 0.5) * 34
      const oy = -10 - hash(i + 12) * 18 * feather - Math.sin(time * 5 + i) * 2
      ctx.fillStyle = `rgba(250, 252, 250, ${0.3 + feather * 0.5})`
      ctx.beginPath()
      ctx.ellipse(peakX + ox, peakY + oy, 2.4, 5 + feather * 3.5, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function fillFoamBand(ctx: CanvasRenderingContext2D, top: Point[], bottom: Point[], time: number) {
  ctx.beginPath()
  top.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y)
    else ctx.lineTo(point.x, point.y)
  })
  for (let i = bottom.length - 1; i >= 0; i -= 1) ctx.lineTo(bottom[i].x, bottom[i].y)
  ctx.closePath()
  ctx.fillStyle = 'rgba(246, 250, 247, 0.88)'
  ctx.fill()

  for (let i = 0; i < top.length; i += 2) {
    const seed = i * 11
    const x = top[i].x + (hash(seed) - 0.5) * 8
    const y = lerp(top[i].y, bottom[i].y, 0.35 + hash(seed + 1) * 0.4) + Math.sin(time * 3 + i) * 1.2
    ctx.fillStyle = `rgba(255, 255, 252, ${0.35 + hash(seed + 2) * 0.4})`
    ctx.beginPath()
    ctx.ellipse(x, y, 7 + hash(seed + 3) * 10, 2.6 + hash(seed + 4) * 2.4, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawChop(ctx: CanvasRenderingContext2D, w: number, h: number, scenario: Scenario, time: number) {
  const count = Math.floor(16 + scenario.sim.wind * 26)
  for (let i = 0; i < count; i += 1) {
    const x = ((hash(i + 4) * w + time * (10 + scenario.sim.wind * 28)) % (w + 20)) - 10
    const y = hash(i + 18) * h * 0.88
    ctx.strokeStyle = `rgba(232, 242, 238, ${0.06 + scenario.sim.wind * 0.12})`
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 9 + scenario.sim.wind * 12, y + 1.4)
    ctx.stroke()
  }
}

function drawLineup(ctx: CanvasRenderingContext2D, w: number, h: number, scenario: Scenario, progress: number) {
  const lineupY = crestY(scenario.peakPoint.x, scenario, Math.min(progress, 1)) * h - h * 0.1
  ctx.strokeStyle = 'rgba(243, 246, 242, 0.12)'
  ctx.setLineDash([4, 6])
  ctx.beginPath()
  ctx.moveTo(w * 0.08, lineupY + 8)
  ctx.lineTo(w * 0.92, lineupY + 8)
  ctx.stroke()
  ctx.setLineDash([])

  for (let i = 0; i < scenario.sim.lineup; i += 1) {
    const x = w * (0.14 + hash(i + 60) * 0.72)
    const y = lineupY + (hash(i + 70) - 0.5) * 14
    ctx.fillStyle = 'rgba(20, 28, 30, 0.78)'
    ctx.beginPath()
    ctx.ellipse(x, y, 9, 2.8, 0.08, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(226, 196, 150, 0.95)'
    ctx.beginPath()
    ctx.arc(x + 2, y - 2.6, 2, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawShore(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = 'rgba(232, 236, 228, 0.28)'
  ctx.beginPath()
  ctx.moveTo(0, h * 0.93)
  for (let x = 0; x <= w; x += 10) {
    ctx.lineTo(x, h * 0.925 + Math.sin(x * 0.04) * 3)
  }
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fill()

  const shore = ctx.createLinearGradient(0, h * 0.9, 0, h)
  shore.addColorStop(0, 'rgba(216, 196, 162, 0)')
  shore.addColorStop(1, 'rgba(206, 180, 136, 0.72)')
  ctx.fillStyle = shore
  ctx.fillRect(0, h * 0.9, w, h * 0.1)
}

function drawOrientation(ctx: CanvasRenderingContext2D, w: number, h: number, lang: Lang) {
  ctx.font = '600 11px Outfit, sans-serif'
  ctx.fillStyle = 'rgba(243, 246, 242, 0.62)'
  ctx.fillText(lang === 'zh' ? '外海' : 'Ocean', 12, 18)
  ctx.fillText(lang === 'zh' ? '沙滩' : 'Beach', 12, h - 12)
  void w
}

export function drawOverlays(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scenario: Scenario,
  frame: FrameState,
  lang: Lang,
) {
  if (!frame.showOverlays) {
    if (frame.tap) drawTap(ctx, w, h, frame.tap, false, lang)
    return
  }

  if (scenario.idealCall === 'closeout' || scenario.sim.closeout > 0.7) {
    ctx.fillStyle = 'rgba(196, 92, 64, 0.22)'
    ctx.beginPath()
    ctx.ellipse(
      scenario.peakPoint.x * w,
      crestY(scenario.peakPoint.x, scenario, Math.max(frame.progress, 1)) * h + h * 0.03,
      w * 0.36,
      h * 0.11,
      0,
      0,
      Math.PI * 2,
    )
    ctx.fill()
  } else if (scenario.sim.closeout > 0.3) {
    const side = scenario.peel === 'left' ? 1 : -1
    ctx.fillStyle = 'rgba(196, 92, 64, 0.18)'
    ctx.beginPath()
    ctx.ellipse(
      (scenario.peakPoint.x + side * 0.16) * w,
      crestY(scenario.peakPoint.x, scenario, Math.max(frame.progress, 1)) * h + h * 0.02,
      w * 0.15,
      h * 0.08,
      0,
      0,
      Math.PI * 2,
    )
    ctx.fill()
  }

  const peakX = scenario.peakPoint.x * w
  const peakY = crestY(scenario.peakPoint.x, scenario, Math.max(frame.progress, 1)) * h
  const radius = scenario.takeoffRadius * Math.min(w, h) * 1.2
  ctx.beginPath()
  ctx.arc(peakX, peakY, radius, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(226, 186, 112, 0.95)'
  ctx.lineWidth = 2.6
  ctx.setLineDash([6, 5])
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = 'rgba(226, 186, 112, 0.14)'
  ctx.fill()

  drawPeelArrows(ctx, w, scenario, peakY)

  if (frame.tap) {
    ctx.beginPath()
    ctx.moveTo(frame.tap.x * w, frame.tap.y * h)
    ctx.lineTo(peakX, peakY)
    ctx.strokeStyle = 'rgba(243, 246, 242, 0.6)'
    ctx.lineWidth = 1.5
    ctx.stroke()
    drawTap(ctx, w, h, frame.tap, true, lang)
  }

  ctx.font = '600 12px Outfit, sans-serif'
  ctx.fillStyle = 'rgba(243, 246, 242, 0.92)'
  ctx.fillText(lang === 'zh' ? '理想起乘' : 'Ideal takeoff', Math.min(peakX + 14, w - 96), peakY - radius - 16)
}

function drawTap(
  ctx: CanvasRenderingContext2D,
  w: number,
  _h: number,
  tap: Point,
  scored: boolean,
  lang: Lang,
) {
  const x = tap.x * w
  const y = tap.y * _h
  ctx.beginPath()
  ctx.arc(x, y, 7, 0, Math.PI * 2)
  ctx.fillStyle = scored ? '#d4654a' : '#e2a15a'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(x, y, 12, 0, Math.PI * 2)
  ctx.strokeStyle = scored ? '#f3f6f2' : 'rgba(226, 161, 90, 0.95)'
  ctx.lineWidth = 2.4
  ctx.stroke()
  if (scored) {
    ctx.font = '700 11px Outfit, sans-serif'
    ctx.fillStyle = '#f3f6f2'
    ctx.fillText(lang === 'zh' ? '你' : 'You', Math.min(x + 16, w - 36), Math.min(y + 22, _h - 8))
  }
}

function drawPeelArrows(ctx: CanvasRenderingContext2D, w: number, scenario: Scenario, peakY: number) {
  const y = peakY - 26
  const x = scenario.peakPoint.x * w
  ctx.strokeStyle = 'rgba(226, 161, 90, 0.96)'
  ctx.fillStyle = 'rgba(226, 161, 90, 0.96)'
  ctx.lineWidth = 2.4

  const arrow = (dir: -1 | 1) => {
    const x2 = x + dir * w * 0.18
    ctx.beginPath()
    ctx.moveTo(x + dir * 18, y)
    ctx.lineTo(x2, y)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x2, y)
    ctx.lineTo(x2 - dir * 9, y - 5)
    ctx.lineTo(x2 - dir * 9, y + 5)
    ctx.closePath()
    ctx.fill()
  }

  if (scenario.peel === 'left' || scenario.peel === 'both') arrow(-1)
  if (scenario.peel === 'right' || scenario.peel === 'both') arrow(1)
}

export function paintWave(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  scenario: Scenario,
  frame: FrameState,
  lang: Lang,
) {
  const ctx = resizeCanvas(canvas, width, height)
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  drawWater(ctx, width, height, frame.time, scenario)
  drawBathymetry(ctx, width, height, scenario)
  drawSwellLines(ctx, width, height, scenario, frame.progress, frame.time)
  drawWave(ctx, width, height, scenario, frame.progress, frame.time)
  drawChop(ctx, width, height, scenario, frame.time)
  drawLineup(ctx, width, height, scenario, frame.progress)
  drawShore(ctx, width, height)
  drawOrientation(ctx, width, height, lang)
  drawOverlays(ctx, width, height, scenario, frame, lang)

  if (frame.paused) {
    ctx.fillStyle = 'rgba(7, 20, 24, 0.06)'
    ctx.fillRect(0, 0, width, height)
  }
}

export function paintOverlayOnly(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  scenario: Scenario,
  frame: FrameState,
  lang: Lang,
) {
  const ctx = resizeCanvas(canvas, width, height)
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  drawOverlays(ctx, width, height, scenario, frame, lang)
}
