import type {
  Point,
  ReadAnswer,
  Scenario,
  TimingAnswer,
  TimingJudgment,
  WaveCall,
  WaveResult,
} from './types'

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value))
}

export function distance(a: Point, b: Point): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.hypot(dx, dy)
}

export function scorePeak(tap: Point, scenario: Scenario): number {
  const dist = distance(tap, scenario.peakPoint)
  if (dist <= scenario.takeoffRadius) return 100
  const overflow = dist - scenario.takeoffRadius
  return Math.round(clamp(100 - overflow * 320))
}

export function scoreCall(call: WaveCall, ideal: WaveCall): number {
  if (call === ideal) return 100
  if (ideal === 'aframe' && (call === 'left' || call === 'right')) return 58
  if (call === 'aframe' && (ideal === 'left' || ideal === 'right')) return 46
  if (ideal === 'closeout' || call === 'closeout') return 12
  return 0
}

function inWindow(value: number, window: [number, number]): boolean {
  return value >= window[0] && value <= window[1]
}

export function judgeTiming(answer: TimingAnswer, scenario: Scenario): TimingJudgment {
  const windows = scenario.timing
  if (!windows) return 'late'
  if (answer.paddleAt == null || answer.popupAt == null) return 'late'
  if (answer.popupAt < answer.paddleAt) return 'early'
  if (answer.paddleAt < windows.paddle[0] || answer.popupAt < windows.popup[0]) return 'early'
  if (answer.paddleAt > windows.paddle[1] || answer.popupAt > windows.popup[1] || answer.popupAt >= windows.lipPitch) {
    return 'late'
  }
  if (inWindow(answer.paddleAt, windows.paddle) && inWindow(answer.popupAt, windows.popup)) return 'dialed'
  return 'late'
}

export function scoreTiming(judgment: TimingJudgment): number {
  if (judgment === 'dialed') return 100
  if (judgment === 'early') return 48
  return 36
}

export function scoreRead(scenario: Scenario, answer: ReadAnswer): WaveResult {
  const peakScore = scorePeak(answer.tap, scenario)
  const callScore = scoreCall(answer.call, scenario.idealCall)
  const score = Math.round(peakScore * 0.55 + callScore * 0.45)
  return {
    scenarioId: scenario.id,
    drill: 'read',
    score,
    peakScore,
    callScore,
    timingScore: null,
    callCorrect: answer.call === scenario.idealCall,
    timingJudgment: null,
    tap: answer.tap,
    call: answer.call,
  }
}

export function scoreTimingDrill(scenario: Scenario, answer: TimingAnswer): WaveResult {
  const timingJudgment = judgeTiming(answer, scenario)
  const timingScore = scoreTiming(timingJudgment)
  return {
    scenarioId: scenario.id,
    drill: 'timing',
    score: timingScore,
    peakScore: null,
    callScore: null,
    timingScore,
    callCorrect: null,
    timingJudgment,
    tap: null,
    call: null,
  }
}

export function average(values: number[]): number | null {
  if (values.length === 0) return null
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
}

export function summarize(results: WaveResult[]) {
  const accuracy = average(results.map((result) => result.score)) ?? 0
  const peak = average(results.flatMap((result) => (result.peakScore == null ? [] : [result.peakScore])))
  const call = average(results.flatMap((result) => (result.callScore == null ? [] : [result.callScore])))
  const timing = average(results.flatMap((result) => (result.timingScore == null ? [] : [result.timingScore])))
  return { accuracy, peak, call, timing }
}

export function scoreMark(score: number): string {
  if (score >= 80) return '🟢'
  if (score >= 55) return '🟡'
  return '🔴'
}
