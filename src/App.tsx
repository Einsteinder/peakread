import { useEffect, useMemo, useState } from 'react'
import { WaveStage } from './engine/WaveStage'
import {
  boardLabel,
  copy,
  drillLabel,
  rankTitle,
  waveTypeLabel,
} from './i18n'
import { Play } from './Play'
import { dailyScenarios, scenarioById, scenarios } from './scenarios'
import { scoreMark, summarize } from './scoring'
import type { BoardType, Lang, Scenario, SessionMode, WaveResult, WaveType } from './types'

type Screen = 'home' | 'library' | 'play' | 'results'

const WAVE_FILTERS: Array<WaveType | 'all'> = ['all', 'reef', 'beachbreak', 'point', 'closeout']
const BOARD_FILTERS: Array<BoardType | 'all'> = ['all', 'longboard', 'midlength', 'shortboard']

function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function loadLang(): Lang {
  const saved = localStorage.getItem('peakread.lang')
  return saved === 'zh' ? 'zh' : 'en'
}

function loadDaily(): WaveResult[] | null {
  const raw = localStorage.getItem(`peakread.daily.${todayKey()}`)
  if (!raw) return null
  try {
    return JSON.parse(raw) as WaveResult[]
  } catch {
    return null
  }
}

export default function App() {
  const [lang, setLang] = useState<Lang>(loadLang)
  const [screen, setScreen] = useState<Screen>('home')
  const [mode, setMode] = useState<SessionMode>('daily')
  const [queue, setQueue] = useState<Scenario[]>([])
  const [results, setResults] = useState<WaveResult[]>([])
  const [dailySaved, setDailySaved] = useState<WaveResult[] | null>(loadDaily)
  const [waveFilter, setWaveFilter] = useState<WaveType | 'all'>('all')
  const [boardFilter, setBoardFilter] = useState<BoardType | 'all'>('all')
  const [copied, setCopied] = useState(false)
  const [ambientTime, setAmbientTime] = useState(0)

  useEffect(() => {
    localStorage.setItem('peakread.lang', lang)
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  }, [lang])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])

  useEffect(() => {
    if (screen !== 'home') return
    let raf = 0
    const tick = (now: number) => {
      setAmbientTime(now / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [screen])

  const filtered = useMemo(
    () =>
      scenarios.filter((scenario) => {
        const waveOk = waveFilter === 'all' || scenario.waveType === waveFilter
        const boardOk = boardFilter === 'all' || scenario.board === boardFilter
        return waveOk && boardOk
      }),
    [waveFilter, boardFilter],
  )

  const startDaily = () => {
    setMode('daily')
    setQueue(dailyScenarios())
    setResults([])
    setScreen('play')
  }

  const startPractice = (scenario: Scenario) => {
    setMode('practice')
    setQueue([scenario])
    setResults([])
    setScreen('play')
  }

  const finishSession = (sessionResults: WaveResult[]) => {
    setResults(sessionResults)
    if (mode === 'daily') {
      localStorage.setItem(`peakread.daily.${todayKey()}`, JSON.stringify(sessionResults))
      setDailySaved(sessionResults)
      setScreen('results')
      return
    }
    setScreen('library')
  }

  const summary = summarize(results)
  const shareText = buildShare(lang, results, summary)

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareText)
    } catch {
      const area = document.createElement('textarea')
      area.value = shareText
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      area.remove()
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button type="button" className="brand" onClick={() => setScreen('home')}>
          <span className="brand-mark" aria-hidden="true" />
          PeakRead
        </button>
        <button
          type="button"
          className="lang-btn"
          onClick={() => setLang((current) => (current === 'en' ? 'zh' : 'en'))}
        >
          {lang === 'en' ? '中文' : 'EN'}
        </button>
      </header>

      {screen === 'home' ? (
        <main className="home">
          <section className="hero-card">
            <div className="hero-wave">
              <WaveStage
                scenario={scenarioById['riyue-mellow-left']}
                lang={lang}
                interactive={false}
                frame={{
                  progress: 0.72 + (Math.sin(ambientTime * 0.35) + 1) * 0.18,
                  time: ambientTime,
                  paused: false,
                  tap: null,
                  showOverlays: false,
                  call: null,
                }}
              />
            </div>
            <div className="hero-copy">
              <p className="eyebrow">{lang === 'zh' ? '陆地冲浪者的读浪训练' : 'Wave reading for landlocked surfers'}</p>
              <h1>{copy.tagline[lang]}</h1>
              <p>{copy.homeLead[lang]}</p>
            </div>
          </section>

          <section className="home-grid">
            <article className="mode-card">
              <p className="eyebrow">{lang === 'zh' ? '今日' : 'Today'}</p>
              <h2>{copy.dailyTitle[lang]}</h2>
              <p>{copy.dailyBody[lang]}</p>
              {dailySaved ? (
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => {
                    setResults(dailySaved)
                    setMode('daily')
                    setScreen('results')
                  }}
                >
                  {copy.replayDaily[lang]}
                </button>
              ) : (
                <button type="button" className="primary-btn" onClick={startDaily}>
                  {copy.startDaily[lang]}
                </button>
              )}
              {dailySaved ? (
                <button type="button" className="text-btn" onClick={startDaily}>
                  {lang === 'zh' ? '再冲一次今日五浪' : 'Ride today’s five again'}
                </button>
              ) : null}
            </article>

            <article className="mode-card">
              <p className="eyebrow">{lang === 'zh' ? '自由练习' : 'Free surf'}</p>
              <h2>{copy.libraryTitle[lang]}</h2>
              <p>{copy.libraryBody[lang]}</p>
              <button type="button" className="sand-btn" onClick={() => setScreen('library')}>
                {copy.openLibrary[lang]}
              </button>
            </article>
          </section>

          <section className="how-card">
            <h2>{copy.howTitle[lang]}</h2>
            <ol>
              <li>{copy.how1[lang]}</li>
              <li>{copy.how2[lang]}</li>
              <li>{copy.how3[lang]}</li>
            </ol>
            <p className="legend">{copy.legend[lang]}</p>
          </section>
        </main>
      ) : null}

      {screen === 'library' ? (
        <main className="library">
          <div className="library-head">
            <button type="button" className="text-btn" onClick={() => setScreen('home')}>
              {copy.back[lang]}
            </button>
            <h1>{copy.libraryTitle[lang]}</h1>
          </div>
          <div className="filters">
            <FilterRow
              label={copy.filterWave[lang]}
              options={WAVE_FILTERS.map((value) => ({
                value,
                label: value === 'all' ? copy.all[lang] : waveTypeLabel(lang, value),
              }))}
              active={waveFilter}
              onChange={(value) => setWaveFilter(value as WaveType | 'all')}
            />
            <FilterRow
              label={copy.filterBoard[lang]}
              options={BOARD_FILTERS.map((value) => ({
                value,
                label: value === 'all' ? copy.all[lang] : boardLabel(lang, value),
              }))}
              active={boardFilter}
              onChange={(value) => setBoardFilter(value as BoardType | 'all')}
            />
          </div>
          <div className="scenario-list">
            {filtered.length === 0 ? <p className="empty">{copy.emptyFilter[lang]}</p> : null}
            {filtered.map((scenario) => (
              <article key={scenario.id} className="scenario-card">
                <p className="eyebrow">
                  {waveTypeLabel(lang, scenario.waveType)} · {boardLabel(lang, scenario.board)} ·{' '}
                  {drillLabel(lang, scenario.drill)}
                </p>
                <h2>{scenario.name[lang]}</h2>
                <p>{scenario.spot[lang]}</p>
                <button type="button" className="sand-btn" onClick={() => startPractice(scenario)}>
                  {copy.practice[lang]}
                </button>
              </article>
            ))}
          </div>
        </main>
      ) : null}

      {screen === 'play' ? (
        <Play
          lang={lang}
          mode={mode}
          queue={queue}
          onExit={() => setScreen(mode === 'daily' ? 'home' : 'library')}
          onComplete={finishSession}
        />
      ) : null}

      {screen === 'results' ? (
        <main className="results">
          <p className="eyebrow">{copy.dailyDone[lang]}</p>
          <h1>{copy.resultsTitle[lang]}</h1>
          <div className="result-hero">
            <p className="score-big">{summary.accuracy}</p>
            <p>
              {copy.accuracy[lang]} · {copy.rankLabel[lang]} {rankTitle(lang, summary.accuracy)}
            </p>
          </div>
          <div className="emoji-grid" aria-label={shareText}>
            {results.map((result) => (
              <span key={result.scenarioId}>🌊{scoreMark(result.score)}</span>
            ))}
          </div>
          <div className="skill-grid">
            <Skill label={copy.peakSkill[lang]} value={summary.peak} empty={copy.notTested[lang]} />
            <Skill label={copy.callSkill[lang]} value={summary.call} empty={copy.notTested[lang]} />
            <Skill label={copy.timingSkill[lang]} value={summary.timing} empty={copy.notTested[lang]} />
          </div>
          <ol className="result-waves">
            {results.map((result, index) => {
              const scenario = scenarioById[result.scenarioId]
              return (
                <li key={result.scenarioId}>
                  <span>
                    {index + 1}. {scenario?.name[lang] ?? result.scenarioId}
                  </span>
                  <strong>{result.score}</strong>
                </li>
              )
            })}
          </ol>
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

function FilterRow({
  label,
  options,
  active,
  onChange,
}: {
  label: string
  options: Array<{ value: string; label: string }>
  active: string
  onChange: (value: string) => void
}) {
  return (
    <div className="filter-row">
      <p>{label}</p>
      <div className="chip-row">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`chip${active === option.value ? ' is-on' : ''}`}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function Skill({ label, value, empty }: { label: string; value: number | null; empty: string }) {
  return (
    <div className="skill">
      <p>{label}</p>
      <strong>{value == null ? empty : value}</strong>
    </div>
  )
}

function buildShare(
  lang: Lang,
  results: WaveResult[],
  summary: { accuracy: number; peak: number | null; call: number | null; timing: number | null },
) {
  const grid = results.map((result) => `🌊${scoreMark(result.score)}`).join(' ')
  const rank = rankTitle(lang, summary.accuracy)
  if (lang === 'zh') {
    return [
      'PeakRead · 每日五浪',
      grid,
      `找峰 ${summary.peak ?? '—'} · 判断 ${summary.call ?? '—'} · 时机 ${summary.timing ?? '—'}`,
      `${rank} · ${summary.accuracy}`,
    ].join('\n')
  }
  return [
    'PeakRead · Daily 5',
    grid,
    `Peak ${summary.peak ?? '—'} · Call ${summary.call ?? '—'} · Timing ${summary.timing ?? '—'}`,
    `${rank} · ${summary.accuracy}`,
  ].join('\n')
}
