export type Lang = 'en' | 'zh'

export type Localized = { en: string; zh: string }

export const copy = {
  tagline: { en: 'Read the set. Paddle with purpose. Ride the open face.', zh: '读懂浪组。有目的地划水。滑上打开的浪壁。' },
  lead: {
    en: 'Real breaking-wave footage, with live paddle, pop-up, and carve controls.',
    zh: '真实碎浪画面，配合实时划水、起乘和转弯。',
  },
  daily: { en: 'Daily session', zh: '每日一局' },
  dailyBody: { en: 'Five real sets. Read the peak as it forms, then drop in or let a closeout pass.', zh: '五组实拍浪。看浪峰怎么起来，再决定起乘，或放过封口浪。' },
  free: { en: 'Free surf', zh: '自由下水' },
  freeBody: { en: 'Stay out through rights, lefts, and closeouts filmed on real coastlines.', zh: '连续面对实拍的右跑、左跑和封口浪。' },
  startDaily: { en: 'Paddle out', zh: '下水' },
  startFree: { en: 'Free surf', zh: '自由下水' },
  back: { en: 'Back', zh: '返回' },
  wave: { en: 'Set', zh: '浪组' },
  flow: { en: 'Flow', zh: '流畅' },
  stamina: { en: 'Stamina', zh: '体力' },
  readiness: { en: 'Ready', zh: '就位' },
  coachGlow: { en: 'Coach Sight', zh: '教练视线' },
  pureOcean: { en: 'Pure Ocean', zh: '纯净海面' },
  soundOn: { en: 'Sound on', zh: '声音开' },
  soundOff: { en: 'Sound off', zh: '声音关' },
  paddle: { en: 'Paddle', zh: '划水' },
  popUp: { en: 'Pop up', zh: '起乘' },
  kickOut: { en: 'Kick out', zh: '脱离' },
  paddleHint: { en: 'Drag to the peak. Hold Paddle, then release to pop up.', zh: '拖到浪峰。按住划水，松开起乘。' },
  rideHint: { en: 'Drag along the open shoulder ahead of the whitewater.', zh: '沿着白水前面打开的浪肩滑动。' },
  paddleHintDesktop: { en: 'Move or drag to the peak. Hold Space to sprint, release to pop up.', zh: '移动或拖到浪峰。按住空格冲刺，松开起乘。' },
  rideHintDesktop: { en: 'Steer along the open shoulder. Space kicks out.', zh: '沿着打开的浪肩转向。空格脱离。' },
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
