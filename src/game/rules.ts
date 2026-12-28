import type { LiveWave } from './waves'

/** Fastest tap rate that still counts as a pump. Mashing faster earns nothing. */
export const PUMP_MIN_INTERVAL = 0.22
export const PUMP_MAX_RHYTHM = 0.58
export const PUMP_MIN_STAMINA = 6
/** How far behind the peak a rider may drift before the whitewater takes them. */
export const BEHIND_PEAK_LIMIT = 4.5

export function judgePump(interval: number, stamina: number): 'rhythm' | 'push' | 'none' {
  if (interval < PUMP_MIN_INTERVAL || stamina < PUMP_MIN_STAMINA) return 'none'
  return interval <= PUMP_MAX_RHYTHM ? 'rhythm' : 'push'
}

/** A right or left has one shoulder. Heading back past the peak is riding into the foam. */
export function behindPeak(wave: LiveWave, x: number, rideDir: number) {
  if (wave.kind !== 'right' && wave.kind !== 'left') return false
  return (wave.peakX - x) * rideDir > BEHIND_PEAK_LIMIT
}
