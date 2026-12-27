/** Outer water, seaward of the closeout pitch, stays safe even if the rider stops and drifts. */
export const CLOSEOUT_HOLD_Z = 38
/** A stopped surfer who was holding outside stays safe through a short shoreward drift. */
export const CLOSEOUT_SAFE_Z = 34.6

/** Holding on or seaward of the crest, or sitting outside the pitch, is safe. */
export function holdingOutside(surferZ: number, crestZ: number) {
  return surferZ >= crestZ - 0.4 || surferZ >= CLOSEOUT_SAFE_Z
}

export function closeoutBreaking(jack: number, breakT: number) {
  return breakT > 0.2 || jack > 0.82
}

export function closeoutWipes(options: {
  surferZ: number
  crestZ: number
  jack: number
  breakT: number
  diving: boolean
}) {
  if (options.diving) return false
  if (holdingOutside(options.surferZ, options.crestZ)) return false
  if (!closeoutBreaking(options.jack, options.breakT)) return false
  return options.crestZ - options.surferZ < 2.6 && options.surferZ < options.crestZ + 0.2
}

export function closeoutSmartPass(options: { surferZ: number; crestZ: number; diving: boolean }) {
  return options.diving || holdingOutside(options.surferZ, options.crestZ) || options.surferZ >= options.crestZ + 1.1
}
