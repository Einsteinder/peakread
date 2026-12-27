export const DIVE_DURATION = 1.85
export const DIVE_COOLDOWN = 1.05
export const DIVE_CLEAR = 2.45
/** Time inside the wall during which a late duck can still start and clear. */
export const LATE_DIVE_GRACE = 0.34

/** A dive started before the lip fully closes still covers the whitewater pass. */
export function diveClearsWhitewater(diveClearLeft: number) {
  return diveClearLeft > 0
}

export function lateDiveWindow(options: {
  surferZ: number
  crestZ: number
  breakT: number
  jack: number
}) {
  const inside = options.crestZ - options.surferZ
  const pitching = options.breakT > 0.08 || options.jack > 0.55
  return pitching && inside > -0.35 && inside < 4.2
}
