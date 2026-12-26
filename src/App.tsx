import { useEffect, useState } from 'react'
import { GameView } from './game/GameView'
import type { SessionResult } from './game/SurferGame'
import { copy, outcomeLabel, rankTitle, waveKindLabel, waveTakeaway, type Lang } from './i18n'

type Screen = 'home' | 'play' | 'results'
type Mode = 'daily' | 'free'

const BEST_KEY = 'peakread.bestFlow'
const SESSIONS_KEY = 'peakread.sessions'

function loadLang(): Lang {
  const saved = localStorage.getItem('peakread.lang')
  if (saved === 'zh' || saved === 'en') return saved
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

function loadBest(): number {
  const value = Number(localStorage.getItem(BEST_KEY) ?? '0')
  return Number.isFinite(value) ? value : 0
}

function loadSessions(): number {
  const value = Number(localStorage.getItem(SESSIONS_KEY) ?? '0')
  return Number.isFinite(value) ? value : 0
}

export default function App() {
  const [lang, setLang] = useState<Lang>(loadLang)
  const [screen, setScreen] = useState<Screen>('home')
  const [mode, setMode] = useState<Mode>('daily')
  const [hints, setHints] = useState(() => localStorage.getItem('peakread.hints') !== 'pure')
  const [sound, setSound] = useState(() => localStorage.getItem('peakread.sound') !== 'off')
  const [result, setResult] = useState<SessionResult | null>(null)
  const [copied, setCopied] = useState(false)
  const [bestFlow, setBestFlow] = useState(loadBest)
  const [sessions, setSessions] = useState(loadSessions)

  useEffect(() => {
    localStorage.setItem('peakread.lang', lang)
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  }, [lang])

  useEffect(() => {
    localStorage.setItem('peakread.hints', hints ? 'coach' : 'pure')
  }, [hints])

  useEffect(() => {
    localStorage.setItem('peakread.sound', sound ? 'on' : 'off')
  }, [sound])

  const start = (next: Mode) => {
    setMode(next)
    setResult(null)
    setScreen('play')
  }

  const share = result
    ? lang === 'zh'
      ? `PeakRead\n流畅 ${result.score}\n抓浪 ${result.rides} · 放浪 ${result.smartPasses} · 拍翻 ${result.wipeouts}\n${rankTitle(lang, result.score)}`
      : `PeakRead\nFlow ${result.score}\nRides ${result.rides} · Passes ${result.smartPasses} · Wipeouts ${result.wipeouts}\n${rankTitle(lang, result.score)}`
    : ''

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(share)
    } catch {
      const area = document.createElement('textarea')
      area.value = share
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      area.remove()
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1400)
  }

  if (screen === 'play') {
    return (
      <GameView
        lang={lang}
        mode={mode}
        hints={hints}
        sound={sound}
        onToggleLang={() => setLang((current) => (current === 'en' ? 'zh' : 'en'))}
        onToggleHints={() => setHints((current) => !current)}
        onToggleSound={() => setSound((current) => !current)}
        onExit={() => setScreen('home')}
        onEnd={(session) => {
          const nextBest = Math.max(bestFlow, session.score)
          const nextSessions = sessions + 1
          localStorage.setItem(BEST_KEY, String(nextBest))
          localStorage.setItem(SESSIONS_KEY, String(nextSessions))
          setBestFlow(nextBest)
          setSessions(nextSessions)
          setResult(session)
          setScreen('results')
        }}
      />
    )
  }

  return (
    <div className={`app-shell ${screen === 'home' ? 'home-shell' : ''}`}>
      {screen === 'home' ? (
        <>
          <video className="home-video" src="/videos/right-turquoise.mp4" muted loop playsInline autoPlay preload="metadata" />
          <div className="home-veil" />
        </>
      ) : null}
      <header className="topbar">
        <button type="button" className="brand" onClick={() => setScreen('home')}>
          <span className="brand-mark" aria-hidden="true" />
          PeakRead
        </button>
        <button type="button" className="lang-btn" onClick={() => setLang((current) => (current === 'en' ? 'zh' : 'en'))}>
          {lang === 'en' ? '中文' : 'EN'}
        </button>
      </header>

      {screen === 'home' ? (
        <main className="home">
          <section className="hero-copy glass">
            <p className="eyebrow">{lang === 'zh' ? '三维读浪' : 'Real-time 3D wave reading'}</p>
            <h1>{copy.tagline[lang]}</h1>
            <p>{copy.lead[lang]}</p>
            <div className="stat-row">
              <span>
                {copy.bestFlow[lang]} {bestFlow}
              </span>
              <span>
                {copy.sessions[lang]} {sessions}
              </span>
            </div>
          </section>
          <section className="home-grid">
            <article className="mode-card glass">
              <h2>{copy.daily[lang]}</h2>
              <p>{copy.dailyBody[lang]}</p>
              <button type="button" className="primary-btn" onClick={() => start('daily')}>
                {copy.startDaily[lang]}
              </button>
            </article>
            <article className="mode-card glass">
              <h2>{copy.free[lang]}</h2>
              <p>{copy.freeBody[lang]}</p>
              <button type="button" className="sand-btn" onClick={() => start('free')}>
                {copy.startFree[lang]}
              </button>
            </article>
          </section>
          <section className="how-card glass">
            <h2>{copy.how[lang]}</h2>
            <ol>
              <li>{copy.how1[lang]}</li>
              <li>{copy.how2[lang]}</li>
              <li>{copy.how3[lang]}</li>
            </ol>
          </section>
        </main>
      ) : null}

      {screen === 'results' && result ? (
        <main className="results">
          <p className="eyebrow">{copy.results[lang]}</p>
          <h1>{rankTitle(lang, result.score)}</h1>
          <div className="result-hero">
            <p className="score-big">{result.score}</p>
            <p>{copy.flow[lang]}</p>
            <p className="best-line">
              {copy.bestFlow[lang]} {bestFlow}
            </p>
          </div>
          <div className="skill-grid">
            <div className="skill">
              <p>{copy.rides[lang]}</p>
              <strong>{result.rides}</strong>
            </div>
            <div className="skill">
              <p>{copy.passes[lang]}</p>
              <strong>{result.smartPasses}</strong>
            </div>
            <div className="skill">
              <p>{copy.wipeouts[lang]}</p>
              <strong>{result.wipeouts}</strong>
            </div>
          </div>
          <section className="wave-log">
            <h2>{copy.waveLog[lang]}</h2>
            <ol>
              {result.logs.map((log, index) => (
                <li key={`${log.kind}-${index}`} className="wave-log-card">
                  <div className="wave-log-top">
                    <strong>
                      {copy.wave[lang]} {index + 1} · {waveKindLabel(lang, log.kind)}
                    </strong>
                    <span className={`badge badge-${log.outcome}`}>{outcomeLabel(lang, log.outcome)}</span>
                  </div>
                  <p>
                    {copy.flow[lang]} +{log.flow}
                  </p>
                  <p>{waveTakeaway(lang, log.kind, log.outcome)}</p>
                </li>
              ))}
            </ol>
          </section>
          <button type="button" className="primary-btn" onClick={() => void copyShare()}>
            {copied ? copy.copied[lang] : copy.copyResult[lang]}
          </button>
          <button type="button" className="text-btn" onClick={() => setScreen('home')}>
            {copy.home[lang]}
          </button>
        </main>
      ) : null}
    </div>
  )
}
