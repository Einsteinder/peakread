export type Lang = 'en' | 'zh'

export type WaveType = 'reef' | 'beachbreak' | 'point' | 'closeout'
export type BoardType = 'longboard' | 'midlength' | 'shortboard'
export type DrillType = 'read' | 'timing'
export type WaveCall = 'left' | 'right' | 'aframe' | 'closeout'
export type Peel = 'left' | 'right' | 'both' | 'none'
export type BarKind = 'sandbar' | 'reef' | 'point-left' | 'point-right' | 'wide-bar'
export type TimingJudgment = 'early' | 'dialed' | 'late'

export type Localized = {
  en: string
  zh: string
}

export type Point = {
  x: number
  y: number
}

export type TimingWindows = {
  paddle: [number, number]
  popup: [number, number]
  lipPitch: number
}

export type WaveSim = {
  peakWidth: number
  shoulderLeft: number
  shoulderRight: number
  closeout: number
  bar: BarKind
  wind: number
  swellAngle: number
  lineup: number
  faceSteep: number
}

export type Scenario = {
  id: string
  drill: DrillType
  waveType: WaveType
  board: BoardType
  name: Localized
  spot: Localized
  region: Localized
  brief: Localized
  coaching: Localized
  videoUrl?: string
  pauseAtSec?: number
  replayEndSec?: number
  peakPoint: Point
  takeoffRadius: number
  idealCall: WaveCall
  peel: Peel
  sim: WaveSim
  timing?: TimingWindows
}

export type ReadAnswer = {
  tap: Point
  call: WaveCall
}

export type TimingAnswer = {
  paddleAt: number | null
  popupAt: number | null
}

export type WaveResult = {
  scenarioId: string
  drill: DrillType
  score: number
  peakScore: number | null
  callScore: number | null
  timingScore: number | null
  callCorrect: boolean | null
  timingJudgment: TimingJudgment | null
  tap: Point | null
  call: WaveCall | null
}

export type SessionMode = 'daily' | 'practice'
