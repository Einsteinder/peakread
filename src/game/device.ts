import type { WebGLRenderer } from 'three'

export function isIOS() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/** Phones, iPads, and short landscape viewports. Width-only checks miss iPhone landscape. */
export function isConstrainedView() {
  if (typeof window === 'undefined') return false
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false
  const shortSide = Math.min(window.innerWidth || 0, window.innerHeight || 0)
  return isIOS() || coarse || shortSide < 500
}

/** Desktop Safari and every iOS browser use WebKit/Metal, which mishandles the composer path. */
export function isAppleWebKit() {
  if (typeof navigator === 'undefined') return false
  if (isIOS()) return true
  const ua = navigator.userAgent || ''
  return /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|Android/i.test(ua)
}

export function needsSafeRenderer() {
  return isConstrainedView() || isAppleWebKit()
}

export function viewportSize(canvas?: HTMLCanvasElement | null) {
  const view = window.visualViewport
  const width = Math.max(1, Math.round(canvas?.clientWidth || view?.width || window.innerWidth || 1))
  const height = Math.max(1, Math.round(canvas?.clientHeight || view?.height || window.innerHeight || 1))
  return { width, height }
}

export function canUseComposer(renderer: WebGLRenderer) {
  if (needsSafeRenderer()) return false
  if (!renderer.capabilities.isWebGL2) return false
  const gl = renderer.getContext()
  const floatColor = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
  return Boolean(floatColor)
}

/**
 * Browsers cap live WebGL contexts. Drop ours once its canvas has left the page.
 * The delay keeps a canvas that React remounts in place usable.
 */
export function releaseContext(renderer: WebGLRenderer, canvas: HTMLCanvasElement) {
  window.setTimeout(() => {
    if (!canvas.isConnected) renderer.forceContextLoss()
  }, 0)
}
