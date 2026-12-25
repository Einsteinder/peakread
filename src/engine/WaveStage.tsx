import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Lang, Point, Scenario } from '../types'
import { paintOverlayOnly, paintWave, type FrameState } from './render'

type WaveStageProps = {
  scenario: Scenario
  lang: Lang
  frame: FrameState
  interactive: boolean
  onTap?: (point: Point) => void
}

export function WaveStage({ scenario, lang, frame, interactive, onTap }: WaveStageProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [size, setSize] = useState({ width: 320, height: 420 })
  const [videoFailed, setVideoFailed] = useState(false)
  const useVideo = Boolean(scenario.videoUrl) && !videoFailed

  useEffect(() => {
    const node = wrapRef.current
    if (!node) return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const width = Math.max(280, Math.floor(entry.contentRect.width))
      const height = Math.max(320, Math.floor(entry.contentRect.height))
      setSize({ width, height })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || useVideo) return
    paintWave(canvas, size.width, size.height, scenario, frame, lang)
  }, [scenario, frame, lang, size, useVideo])

  useEffect(() => {
    const canvas = overlayRef.current
    if (!canvas || !useVideo) return
    paintOverlayOnly(canvas, size.width, size.height, scenario, frame, lang)
  }, [scenario, frame, lang, size, useVideo])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !useVideo) return
    if (frame.paused) video.pause()
    else void video.play().catch(() => setVideoFailed(true))
  }, [frame.paused, useVideo])

  const handlePointer = (event: PointerEvent<HTMLDivElement>) => {
    if (!interactive || !onTap) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = (event.clientY - rect.top) / rect.height
    onTap({ x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) })
  }

  return (
    <div
      ref={wrapRef}
      className={`wave-stage${interactive ? ' is-interactive' : ''}`}
      onPointerDown={handlePointer}
      role="img"
      aria-label={lang === 'zh' ? '航拍浪况画面' : 'Aerial wave view'}
    >
      {useVideo ? (
        <>
          <video
            ref={videoRef}
            className="wave-video"
            src={scenario.videoUrl}
            playsInline
            muted
            onError={() => setVideoFailed(true)}
          />
          <canvas ref={overlayRef} className="wave-canvas overlay" />
        </>
      ) : (
        <canvas ref={canvasRef} className="wave-canvas" />
      )}
      {scenario.videoUrl && videoFailed ? (
        <p className="video-fallback">
          {lang === 'zh' ? '视频暂不可用，改用模拟浪峰。' : 'Clip unavailable — reading the simulated peak.'}
        </p>
      ) : null}
    </div>
  )
}
