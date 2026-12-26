import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Lang } from '../i18n'
import { copy, t } from '../i18n'
import {
  VideoSurferGame,
  type CameraFx,
  type GameMode,
  type HudState,
  type Labels,
  type SessionResult,
  type Toast,
} from './VideoSurferGame'

type GameViewProps = {
  lang: Lang
  mode: GameMode
  hints: boolean
  sound: boolean
  onToggleLang: () => void
  onToggleHints: () => void
  onToggleSound: () => void
  onExit: () => void
  onEnd: (result: SessionResult) => void
}

const idleHud: HudState = {
  score: 0,
  stamina: 100,
  readiness: 0,
  wave: 1,
  total: 5,
  phase: 'lineup',
  action: 'paddle',
  riding: false,
  title: '',
}

export function GameView({
  lang,
  mode,
  hints,
  sound,
  onToggleLang,
  onToggleHints,
  onToggleSound,
  onExit,
  onEnd,
}: GameViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<VideoSurferGame | null>(null)
  const [hud, setHud] = useState<HudState>(idleHud)
  const [toast, setToast] = useState<Toast | null>(null)
  const [stick, setStick] = useState({ x: 0, y: 0 })

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return
    const game = new VideoSurferGame(video, canvas, {
      mode,
      hints,
      sound,
      lang,
      labels: labelsFor(lang),
      onHud: setHud,
      onToast: setToast,
      onEnd,
      onCamera: (fx: CameraFx) => {
        const stage = stageRef.current
        if (!stage) return
        const jx = (Math.random() - 0.5) * fx.shake * 10
        const jy = (Math.random() - 0.5) * fx.shake * 10
        stage.style.transform = `translate(${jx}px, ${jy}px) scale(${fx.zoom})`
      },
    })
    gameRef.current = game
    game.start()
    return () => {
      game.dispose()
      gameRef.current = null
    }
    // Restart only when the session mode changes. Live toggles are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  useEffect(() => {
    gameRef.current?.setHints(hints)
  }, [hints])

  useEffect(() => {
    gameRef.current?.setSound(sound)
  }, [sound])

  useEffect(() => {
    gameRef.current?.setLabels(labelsFor(lang), lang)
  }, [lang])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])

  const actionLabel =
    hud.action === 'popup' ? copy.popUp[lang] : hud.action === 'kickout' ? copy.kickOut[lang] : copy.paddle[lang]

  return (
    <div className="game-shell">
      <div ref={stageRef} className="ocean-stage">
        <video ref={videoRef} className="ocean-video" muted playsInline preload="auto" />
        <canvas ref={canvasRef} className="game-canvas" />
      </div>
      <div className="game-hud">
        <div className="hud-top">
          <button type="button" className="hud-chip" onClick={onExit}>
            {copy.back[lang]}
          </button>
          <div className="hud-stats">
            <span>
              {copy.wave[lang]} {hud.wave}/{hud.total}
            </span>
            <span>
              {copy.flow[lang]} {hud.score}
            </span>
            {hud.title ? <span>{hud.title}</span> : null}
          </div>
          <div className="hud-toggles">
            <button type="button" className="hud-chip" onClick={onToggleHints}>
              {hints ? copy.coachGlow[lang] : copy.pureOcean[lang]}
            </button>
            <button type="button" className="hud-chip" onClick={onToggleSound}>
              {sound ? copy.soundOn[lang] : copy.soundOff[lang]}
            </button>
            <button type="button" className="hud-chip" onClick={onToggleLang}>
              {lang === 'en' ? '中文' : 'EN'}
            </button>
          </div>
        </div>
        <div className="meters">
          <div className="stamina">
            <span>{copy.stamina[lang]}</span>
            <div className="stamina-bar">
              <i style={{ width: `${hud.stamina}%` }} />
            </div>
          </div>
          <div className="stamina">
            <span>{copy.readiness[lang]}</span>
            <div className="stamina-bar">
              <i className="ready" style={{ width: `${hud.readiness}%` }} />
            </div>
          </div>
        </div>
        {toast ? <div className="toast">{toast.text}</div> : null}
        <p className="control-hint desktop-hint">{hud.riding ? copy.rideHintDesktop[lang] : copy.paddleHintDesktop[lang]}</p>
        <p className="control-hint touch-hint">{hud.riding ? copy.rideHint[lang] : copy.paddleHint[lang]}</p>
        {mode === 'free' ? (
          <button type="button" className="end-free" onClick={() => gameRef.current?.endFree()}>
            {copy.endSession[lang]}
          </button>
        ) : null}
      </div>

      <div
        className="stick"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          moveStick(event, setStick, gameRef.current)
        }}
        onPointerMove={(event) => {
          if (event.buttons === 0 && event.pointerType === 'mouse') return
          moveStick(event, setStick, gameRef.current)
        }}
        onPointerUp={() => {
          setStick({ x: 0, y: 0 })
          gameRef.current?.setStick(0, 0)
        }}
      >
        <i style={{ transform: `translate(${stick.x * 28}px, ${stick.y * 28}px)` }} />
      </div>
      <button
        type="button"
        className="action-btn"
        onPointerDown={(event) => {
          event.preventDefault()
          gameRef.current?.setAction(true)
        }}
        onPointerUp={() => gameRef.current?.setAction(false)}
        onPointerLeave={() => gameRef.current?.setAction(false)}
      >
        {actionLabel}
      </button>
    </div>
  )
}

function labelsFor(lang: Lang): Labels {
  return {
    cleanRight: t(lang, copy.cleanRight),
    cleanLeft: t(lang, copy.cleanLeft),
    cleanAframe: t(lang, copy.cleanAframe),
    closeoutWipe: t(lang, copy.closeoutWipe),
    smartPass: t(lang, copy.smartPass),
    latePopup: t(lang, copy.latePopup),
    earlyPopup: t(lang, copy.earlyPopup),
    missed: t(lang, copy.missed),
    kickout: t(lang, copy.kickout),
  }
}

function moveStick(
  event: PointerEvent<HTMLDivElement>,
  setStick: (value: { x: number; y: number }) => void,
  game: VideoSurferGame | null,
) {
  const rect = event.currentTarget.getBoundingClientRect()
  const x = Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / (rect.width / 2)))
  const y = Math.max(-1, Math.min(1, (event.clientY - rect.top - rect.height / 2) / (rect.height / 2)))
  setStick({ x, y })
  game?.setStick(x, y)
}
