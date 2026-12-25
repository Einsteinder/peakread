import { useEffect, useMemo, useRef, useState } from 'react'
import { WaveStage } from './engine/WaveStage'
import type { FrameState } from './engine/render'
import {
  boardLabel,
  callLabel,
  copy,
  drillLabel,
  judgmentLabel,
  t,
  waveTypeLabel,
} from './i18n'
import { scoreRead, scoreTimingDrill } from './scoring'
import type { Lang, Point, Scenario, SessionMode, TimingAnswer, WaveCall, WaveResult } from './types'

type PlayProps = {
  lang: Lang
  mode: SessionMode
  queue: Scenario[]
  onExit: () => void
  onComplete: (results: WaveResult[]) => void
}

type Phase = 'intro' | 'running' | 'paused' | 'replay' | 'feedback'

const CALLS: WaveCall[] = ['left', 'right', 'aframe', 'closeout']

export function Play({ lang, mode, queue, onExit, onComplete }: PlayProps) {
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<WaveResult[]>([])
  const scenario = queue[index]

  if (!scenario) return null

  return (
    <WaveRound
      key={scenario.id}
      lang={lang}
      mode={mode}
      scenario={scenario}
      index={index}
      total={queue.length}
      onExit={onExit}
      onFinished={(result) => {
        const nextResults = [...results, result]
        if (index + 1 >= queue.length) onComplete(nextResults)
        else {
          setResults(nextResults)
          setIndex(index + 1)
        }
      }}
    />
  )
}

function WaveRound({
  lang,
  mode,
  scenario,
  index,
  total,
  onExit,
  onFinished,
}: {
  lang: Lang
  mode: SessionMode
  scenario: Scenario
  index: number
  total: number
  onExit: () => void
  onFinished: (result: WaveResult) => void
}) {
  const [phase, setPhase] = useState<Phase>('intro')
  const [progress, setProgress] = useState(0)
  const [time, setTime] = useState(0)
  const [tap, setTap] = useState<Point | null>(null)
  const [call, setCall] = useState<WaveCall | null>(null)
  const [timing, setTiming] = useState<TimingAnswer>({ paddleAt: null, popupAt: null })
  const [result, setResult] = useState<WaveResult | null>(null)
  const startRef = useRef<number | null>(null)
  const phaseRef = useRef<Phase>('intro')
  const timingRef = useRef(timing)

  useEffect(() => {
    phaseRef.current = phase
  }, [phase])

  useEffect(() => {
    timingRef.current = timing
  }, [timing])

  const approachMs = scenario.drill === 'timing' ? 5400 : 3600
  const replayMs = 2800

  useEffect(() => {
    if (phase !== 'running' && phase !== 'replay') return
    let raf = 0
    const tick = (now: number) => {
      if (startRef.current == null) startRef.current = now
      const elapsed = now - startRef.current
      setTime(now / 1000)

      if (phaseRef.current === 'running') {
        if (scenario.videoUrl && scenario.pauseAtSec != null && scenario.drill === 'read') {
          const next = Math.min(1, elapsed / (scenario.pauseAtSec * 1000))
          setProgress(next)
          if (next >= 1) {
            setPhase('paused')
            return
          }
        } else if (scenario.drill === 'read') {
          const next = Math.min(1, elapsed / approachMs)
          setProgress(next)
          if (next >= 1) {
            setPhase('paused')
            return
          }
        } else {
          const next = Math.min(1, elapsed / approachMs)
          setProgress(next)
          const lip = scenario.timing?.lipPitch ?? 0.88
          if (next >= lip && timingRef.current.popupAt == null) {
            const judged = scoreTimingDrill(scenario, timingRef.current)
            setResult(judged)
            setPhase('replay')
            startRef.current = now
            return
          }
          if (next >= 1) {
            const judged = scoreTimingDrill(scenario, timingRef.current)
            setResult(judged)
            setPhase('replay')
            startRef.current = now
            return
          }
        }
      } else if (phaseRef.current === 'replay') {
        const next = 1 + Math.min(1, elapsed / replayMs) * 0.85
        setProgress(next)
        if (elapsed >= replayMs) {
          setPhase('feedback')
          return
        }
      }

      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [phase, scenario, approachMs])

  const frame: FrameState = useMemo(
    () => ({
      progress: phase === 'intro' ? 0.35 + Math.sin(time) * 0.02 : progress,
      time,
      paused: phase === 'paused',
      tap,
      showOverlays: phase === 'replay' || phase === 'feedback',
      call,
    }),
    [phase, progress, time, tap, call],
  )

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [phase])

  useEffect(() => {
    if (phase !== 'intro') return
    let raf = 0
    const tick = (now: number) => {
      setTime(now / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [phase])

  const begin = () => {
    startRef.current = null
    setProgress(0)
    setPhase('running')
  }

  const submitRead = () => {
    if (!tap || !call) return
    const scored = scoreRead(scenario, { tap, call })
    setResult(scored)
    startRef.current = null
    setPhase('replay')
  }

  const markPaddle = () => {
    if (phase !== 'running' || timing.paddleAt != null) return
    setTiming((current) => ({ ...current, paddleAt: progress }))
  }

  const markPopup = () => {
    if (phase !== 'running' || timing.popupAt != null) return
    const next = { ...timingRef.current, popupAt: progress }
    setTiming(next)
    const judged = scoreTimingDrill(scenario, next)
    setResult(judged)
    startRef.current = null
    setPhase('replay')
  }

  const status = (() => {
    if (phase === 'intro') return t(lang, scenario.brief)
    if (phase === 'running' && scenario.drill === 'read') return copy.watch[lang]
    if (phase === 'paused' && !tap) return copy.tapPeak[lang]
    if (phase === 'paused') return copy.pickCall[lang]
    if (phase === 'running' && timing.paddleAt == null) return copy.watch[lang]
    if (phase === 'running') return copy.paddling[lang]
    if (phase === 'replay') return lang === 'zh' ? '回放这一道浪' : 'Replaying the wave'
    return result ? `${copy.score[lang]} ${result.score}` : ''
  })()

  return (
    <section className={`play${phase === 'feedback' ? ' is-feedback' : ''}`}>
      <div className="play-top">
        <button type="button" className="text-btn" onClick={onExit}>
          {copy.back[lang]}
        </button>
        <p className="play-count">
          {mode === 'daily'
            ? lang === 'zh'
              ? `第 ${index + 1} 道 / 共 ${total} 道`
              : `Wave ${index + 1} of ${total}`
            : drillLabel(lang, scenario.drill)}
        </p>
      </div>

      <div className="play-layout">
        <WaveStage
          scenario={scenario}
          lang={lang}
          frame={frame}
          interactive={phase === 'paused' && scenario.drill === 'read'}
          onTap={setTap}
        />

        <div className="play-panel">
          <p className="eyebrow">
            {waveTypeLabel(lang, scenario.waveType)} · {boardLabel(lang, scenario.board)}
          </p>
          <h1>{scenario.name[lang]}</h1>
          {phase === 'intro' || phase === 'feedback' ? (
            <p className="spot-line">
              {scenario.spot[lang]} · {scenario.region[lang]}
            </p>
          ) : null}
          <p className="status-line">{status}</p>
          <p className="legend">{copy.legend[lang]}</p>

          {phase === 'intro' ? (
            <button type="button" className="primary-btn" onClick={begin}>
              {lang === 'zh' ? '开始读这道浪' : 'Read this wave'}
            </button>
          ) : null}

          {phase === 'paused' && scenario.drill === 'read' ? (
            <>
              <div className="call-grid">
                {CALLS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={`call-btn${call === option ? ' is-on' : ''}`}
                    onClick={() => setCall(option)}
                  >
                    {callLabel(lang, option)}
                  </button>
                ))}
              </div>
              <button type="button" className="primary-btn" disabled={!tap || !call} onClick={submitRead}>
                {copy.submitRead[lang]}
              </button>
            </>
          ) : null}

          {scenario.drill === 'timing' && (phase === 'running' || phase === 'intro') ? (
            <div className="timing-actions">
              <button
                type="button"
                className="primary-btn"
                disabled={phase !== 'running' || timing.paddleAt != null}
                onClick={markPaddle}
              >
                {copy.startPaddle[lang]}
              </button>
              <button
                type="button"
                className="sand-btn"
                disabled={phase !== 'running' || timing.paddleAt == null || timing.popupAt != null}
                onClick={markPopup}
              >
                {copy.popUp[lang]}
              </button>
            </div>
          ) : null}

          {phase === 'feedback' && result ? (
            <div className="feedback-card">
              <p className="score-big">{result.score}</p>
              {result.drill === 'read' ? (
                <ul className="feedback-list">
                  <li>{result.peakScore != null && result.peakScore >= 80 ? copy.peakHit[lang] : copy.peakMiss[lang]}</li>
                  <li>{result.callCorrect ? copy.correctCall[lang] : copy.missedCall[lang]}</li>
                  <li>
                    {copy.callSkill[lang]}: {call ? callLabel(lang, call) : '—'} → {callLabel(lang, scenario.idealCall)}
                  </li>
                </ul>
              ) : (
                <p className="judgment">{result.timingJudgment ? judgmentLabel(lang, result.timingJudgment) : ''}</p>
              )}
              <p className="why-label">{copy.coaching[lang]}</p>
              <p className="why">{scenario.coaching[lang]}</p>
              <button type="button" className="primary-btn" onClick={() => onFinished(result)}>
                {index + 1 >= total
                  ? mode === 'daily'
                    ? copy.seeResults[lang]
                    : copy.libraryBack[lang]
                  : copy.nextWave[lang]}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}
