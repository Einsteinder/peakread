export type Lang = 'en' | 'zh'

export type Localized = { en: string; zh: string }

export const copy = {
  tagline: { en: 'Read the set. Paddle with purpose. Ride the open face.', zh: '读懂浪组。有目的地划水。滑上打开的浪壁。' },
  lead: {
    en: 'A real-time ocean session for surfers who cannot paddle out every day.',
    zh: '给没法天天下水的冲浪者，一场实时的海上训练。',
  },
  daily: { en: 'Daily session', zh: '每日一局' },
  dailyBody: { en: 'Five incoming sets. Read them on the horizon, then commit or let them go.', zh: '五组来浪。在海平线上读懂它们，再决定冲或不冲。' },
  free: { en: 'Free surf', zh: '自由下水' },
  freeBody: { en: 'Stay out through a run of rights, lefts, A-frames, and closeouts.', zh: '连续面对右跑、左跑、A字浪和封口浪。' },
  startDaily: { en: 'Paddle out', zh: '下水' },
  startFree: { en: 'Free surf', zh: '自由下水' },
  back: { en: 'Back', zh: '返回' },
  wave: { en: 'Set', zh: '浪组' },
  flow: { en: 'Flow', zh: '流畅' },
  stamina: { en: 'Stamina', zh: '体力' },
  coachGlow: { en: 'Coach Glow', zh: '教练微光' },
  pureOcean: { en: 'Pure Ocean', zh: '纯净海面' },
  soundOn: { en: 'Sound on', zh: '声音开' },
  soundOff: { en: 'Sound off', zh: '声音关' },
  paddle: { en: 'Paddle', zh: '划水' },
  popUp: { en: 'Pop up', zh: '起乘' },
  kickOut: { en: 'Kick out', zh: '脱离' },
  paddleHint: { en: 'Paddle to the peak. Match the wave, then pop up.', zh: '划向浪峰。跟上浪速，再起乘。' },
  rideHint: { en: 'Carve the open face ahead of the whitewater.', zh: '在白水前面的浪壁上转弯滑行。' },
  paddleHintDesktop: { en: 'WASD to paddle. Space sprints, then pops up on the wave.', zh: 'WASD 划水。空格冲刺，浪抬起来时起乘。' },
  rideHintDesktop: { en: 'A / D carve the open face. Space kicks out.', zh: 'A / D 在打开的浪壁上转弯。空格脱离。' },
  endSession: { en: 'End session', zh: '结束本局' },
  cleanRight: { en: 'Clean Right Pocket!', zh: '干净的右浪兜！' },
  cleanLeft: { en: 'Clean Left Pocket!', zh: '干净的左浪兜！' },
  cleanAframe: { en: 'Clean A-Frame!', zh: '干净的A字浪！' },
  closeoutWipe: { en: 'Closeout Wipeout — flat crest broke all at once', zh: '封口浪摔冲 — 平直浪墙一起拍下' },
  smartPass: { en: 'Smart Pass on Closeout', zh: '聪明放过封口浪' },
  latePopup: { en: 'Too late — the lip pitched you', zh: '太晚了 — 浪唇把你拍下去' },
  earlyPopup: { en: 'Too early — the wave rolled under you', zh: '太早了 — 浪从你身下滚过' },
  missed: { en: 'Wave passed — you were off the peak', zh: '浪过去了 — 你不在浪峰上' },
  kickout: { en: 'Clean kick-out', zh: '干净脱离' },
  results: { en: 'Session card', zh: '本局成绩' },
  rides: { en: 'Rides', zh: '冲浪次数' },
  passes: { en: 'Smart passes', zh: '聪明放过' },
  wipeouts: { en: 'Wipeouts', zh: '摔冲' },
  copyResult: { en: 'Copy result', zh: '复制成绩' },
  copied: { en: 'Copied', zh: '已复制' },
  home: { en: 'Home', zh: '首页' },
  how: { en: 'How to read the water', zh: '怎么读水' },
  how1: { en: 'A peak that forms off to one side leaves a long open shoulder the other way.', zh: '浪峰偏在一侧时，另一侧会留下更长的开放浪肩。' },
  how2: { en: 'A flat crest that walls up evenly is a closeout. Let it pass.', zh: '平直、一起立起的浪墙是封口浪。让它过去。' },
  how3: { en: 'Paddling burns stamina. Save the sprint for the wave you actually want.', zh: '划水会消耗体力。冲刺留给你真正想要的那道浪。' },
} as const

export function t(lang: Lang, value: Localized): string {
  return value[lang]
}

export function rankTitle(lang: Lang, score: number): string {
  if (score >= 900) return lang === 'zh' ? '晨巡本地' : 'Dawn Patrol Local'
  if (score >= 600) return lang === 'zh' ? '读浪好手' : 'Peak Reader'
  if (score >= 320) return lang === 'zh' ? '浪区常客' : 'Lineup Regular'
  if (score >= 120) return lang === 'zh' ? '白水新手' : 'Whitewater Starter'
  return lang === 'zh' ? '岸边观察' : 'Shore Watcher'
}
