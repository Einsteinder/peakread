import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Lang } from '../i18n'
import { copy, outcomeLabel, t, waveKindLabel, waveTakeaway } from '../i18n'
import { SurferGame, type GameMode, type HudState, type Labels, type SessionResult, type Toast } from './SurferGame'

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
  takeoffReady: false,
  diving: false,
  sprinting: false,
  debrief: null,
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
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef<SurferGame | null>(null)
  const [hud, setHud] = useState<HudState>(idleHud)
  const [toast, setToast] = useState<Toast | null>(null)
  const [stick, setStick] = useState({ x: 0, y: 0 })
  const [glError, setGlError] = useState(false)
  const [held, setHeld] = useState<'paddle' | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let game: SurferGame | null = null
    try {
      game = new SurferGame(canvas, {
        mode,
        hints,
        sound,
        labels: labelsFor(lang),
        onHud: setHud,
        onToast: setToast,
        onEnd,
      })
      gameRef.current = game
      game.start()
    } catch {
      game?.dispose()
      gameRef.current = null
      queueMicrotask(() => setGlError(true))
    }
    return () => {
      game?.dispose()
      gameRef.current = null
    }
    // Restart only when the session mode changes. Live toggles are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  useEffect(() => {
    gameRef.current?.setPaused(menuOpen)
  }, [menuOpen])

  useEffect(() => {
    gameRef.current?.setHints(hints)
  }, [hints])

  useEffect(() => {
    gameRef.current?.setSound(sound)
  }, [sound])

  useEffect(() => {
    gameRef.current?.setLabels(labelsFor(lang))
  }, [lang])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2200)
    return () => window.clearTimeout(timer)
  }, [toast])

  // The debrief removes the touch controls, so their pointerup never arrives.
  const debriefing = hud.debrief !== null
  const [wasDebriefing, setWasDebriefing] = useState(false)
  if (debriefing !== wasDebriefing) {
    setWasDebriefing(debriefing)
    setStick({ x: 0, y: 0 })
    setHeld(null)
  }

  useEffect(() => {
    if (!debriefing) return
    gameRef.current?.setStick(0, 0)
    gameRef.current?.setPaddle(false)
  }, [debriefing])

  const debrief = hud.debrief
  const riding = hud.riding

  return (
    <div className="game-shell">
      <canvas ref={canvasRef} className="game-canvas" />
      {glError ? (
        <div className="gl-fallback" role="alert">
          <p>{copy.webglFail[lang]}</p>
          <button type="button" className="primary-btn" onClick={onExit}>
            {copy.back[lang]}
          </button>
        </div>
      ) : null}
      <div className="game-hud">
        <div className="hud-top">
          <p className="status-line">
            {copy.wave[lang]} {hud.wave}{mode === 'daily' ? `/${hud.total}` : ''} · {copy.flow[lang]} {hud.score}
          </p>
          <div className="hud-menu">
            <button type="button" className="hud-chip menu-toggle" onClick={() => setMenuOpen((open) => !open)}>
              {copy.menu[lang]}
            </button>
            {menuOpen ? (
              <div className="hud-menu-panel">
                <button type="button" className="hud-chip" onClick={onExit}>
                  {copy.back[lang]}
                </button>
                <button type="button" className="hud-chip" onClick={onToggleHints}>
                  {hints ? copy.coachGlow[lang] : copy.pureOcean[lang]}
                </button>
                <button type="button" className="hud-chip" onClick={onToggleSound}>
                  {sound ? copy.soundOn[lang] : copy.soundOff[lang]}
                </button>
                <button type="button" className="hud-chip" onClick={onToggleLang}>
                  {lang === 'en' ? '中文' : 'EN'}
                </button>
                {mode === 'free' ? (
                  <button type="button" className="hud-chip" onClick={() => gameRef.current?.endFree()}>
                    {copy.endSession[lang]}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <div className={`meters ${!debrief && (hud.stamina < 72 || hud.readiness > 8 || hud.takeoffReady || hud.sprinting) ? 'is-live' : ''}`}>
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
        {menuOpen ? <div className="toast">{copy.paused[lang]}</div> : null}
        {toast && !debrief && !menuOpen ? <div className="toast">{toast.text}</div> : null}
        {debrief ? (
          <button
            type="button"
            className="debrief-card"
            onClick={() => gameRef.current?.skipDebrief()}
          >
            <p className="eyebrow">{copy.debrief[lang]}</p>
            <strong>
              {waveKindLabel(lang, debrief.kind)} · {outcomeLabel(lang, debrief.outcome)}
            </strong>
            <p>{waveTakeaway(lang, debrief.kind, debrief.outcome)}</p>
            <span>
              {copy.flow[lang]} +{debrief.flow} · {copy.skipDebrief[lang]}
            </span>
          </button>
        ) : (
          <>
            <p key={`desk-${hud.phase}-${hud.action}`} className="control-hint desktop-hint hint-fade">
              {riding ? copy.rideHintDesktop[lang] : copy.paddleHintDesktop[lang]}
            </p>
            <p key={`touch-${hud.phase}-${hud.action}`} className="control-hint touch-hint hint-fade">
              {riding ? copy.rideHint[lang] : copy.paddleHint[lang]}
            </p>
          </>
        )}
      </div>

      {debrief ? null : <div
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
        onPointerCancel={() => {
          setStick({ x: 0, y: 0 })
          gameRef.current?.setStick(0, 0)
        }}
      >
        <i style={{ transform: `translate(${stick.x * 28}px, ${-stick.y * 28}px)` }} />
      </div>}

      {debrief ? null : <div className={`action-cluster ${riding ? 'is-riding' : 'is-lineup'}`}>
        {riding ? (
          <>
            <button
              type="button"
              className="action-btn pump-btn"
              onPointerDown={(event) => {
                event.preventDefault()
                gameRef.current?.pressPump()
              }}
            >
              <strong>{copy.pump[lang]}</strong>
              <span>Shift / J</span>
            </button>
            <button
              type="button"
              className="action-btn kick-btn"
              onPointerDown={(event) => {
                event.preventDefault()
                gameRef.current?.pressKick()
              }}
            >
              <strong>{copy.kickOut[lang]}</strong>
              <span>Q / X</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className={`action-btn duck-btn ${hud.diving ? 'is-active' : ''}`}
              onPointerDown={(event) => {
                event.preventDefault()
                gameRef.current?.pressDuck()
              }}
            >
              <strong>{copy.duckDive[lang]}</strong>
              <span>E / C</span>
            </button>
            <button
              type="button"
              className={`action-btn paddle-btn ${held === 'paddle' || hud.sprinting ? 'is-active' : ''}`}
              onPointerDown={(event) => {
                event.preventDefault()
                event.currentTarget.setPointerCapture(event.pointerId)
                setHeld('paddle')
                gameRef.current?.setPaddle(true)
              }}
              onPointerUp={() => {
                setHeld(null)
                gameRef.current?.setPaddle(false)
              }}
              onPointerCancel={() => {
                setHeld(null)
                gameRef.current?.setPaddle(false)
              }}
            >
              <strong>{copy.paddle[lang]}</strong>
              <span>Shift / J</span>
            </button>
            <button
              type="button"
              className={`action-btn popup-btn ${hud.takeoffReady ? 'is-ready' : ''}`}
              onPointerDown={(event) => {
                event.preventDefault()
                gameRef.current?.pressPopup()
              }}
            >
              <strong>{copy.popUp[lang]}</strong>
              <span>Space / K</span>
            </button>
          </>
        )}
      </div>}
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
    tooEarlyPocket: t(lang, copy.tooEarlyPocket),
    cleanDrop: t(lang, copy.cleanDrop),
    missed: t(lang, copy.missed),
    kickout: t(lang, copy.kickout),
    behindPeak: t(lang, copy.behindPeak),
    noRead: t(lang, copy.noRead),
    paddledBack: t(lang, copy.paddledBack),
  }
}

function moveStick(
  event: PointerEvent<HTMLDivElement>,
  setStick: (value: { x: number; y: number }) => void,
  game: SurferGame | null,
) {
  const rect = event.currentTarget.getBoundingClientRect()
  const x = Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / (rect.width / 2)))
  const y = Math.max(-1, Math.min(1, (rect.top + rect.height / 2 - event.clientY) / (rect.height / 2)))
  setStick({ x, y })
  game?.setStick(x, y)
}
