import type { WaveKind } from './game/waves'
import type { WaveOutcome } from './game/SurferGame'

export type Lang = 'en' | 'zh'

export type Localized = { en: string; zh: string }

export const copy = {
  tagline: { en: 'Read the peak. Catch with purpose. Trim the open shoulder.', zh: '读懂浪峰。有目的地抓浪。顺浪走壁。' },
  lead: {
    en: 'A real-time 3D ocean modeled on coastal surf footage. Paddle, pop up, and carve a living wave face.',
    zh: '按真实海岸浪片建模的实时三维海面。划水、起乘，在活的浪壁上转弯。',
  },
  daily: { en: 'Daily session', zh: '每日一局' },
  dailyBody: {
    en: 'Five incoming sets. Read the peak as it jacks, then drop in or let a closeout pass.',
    zh: '五组来浪。看浪峰怎么立起来，再决定抓浪，或主动放掉关门浪。',
  },
  free: { en: 'Free surf', zh: '自由下水' },
  freeBody: {
    en: 'Stay out through rights, lefts, A-frame peaks, and closeout walls.',
    zh: '连续面对右跑浪、左跑浪、A字峰和关门浪。',
  },
  startDaily: { en: 'Paddle out', zh: '下水抓浪' },
  startFree: { en: 'Free surf', zh: '自由下水' },
  back: { en: 'Back', zh: '返回' },
  menu: { en: 'Menu', zh: '菜单' },
  wave: { en: 'Set', zh: '浪组' },
  flow: { en: 'Flow', zh: '流畅' },
  stamina: { en: 'Stamina', zh: '体能' },
  readiness: { en: 'Ready', zh: '就位' },
  coachGlow: { en: 'Coach Sight', zh: '教练视线' },
  pureOcean: { en: 'Pure Ocean', zh: '纯净海面' },
  soundOn: { en: 'Sound on', zh: '声音开' },
  soundOff: { en: 'Sound off', zh: '声音关' },
  paddle: { en: 'Paddle', zh: '划水' },
  popUp: { en: 'Pop up', zh: '起乘' },
  duckDive: { en: 'Duck dive', zh: '潜越' },
  pump: { en: 'Pump', zh: '抽板' },
  kickOut: { en: 'Kick out', zh: '收浪' },
  paddleHint: { en: 'Hold Paddle to sprint. Tap Pop up in the pocket. Duck dive under whitewater.', zh: '按住划水加速。浪峰窗口点起乘。白水来时潜越。' },
  rideHint: { en: 'Carve with the stick. Tap Pump on the face, then Kick out.', zh: '摇杆顺浪走壁。浪壁上点抽板，再收浪。' },
  paddleHintDesktop: { en: 'WASD move · Shift/J sprint paddle · Space/K pop up · E/C duck dive', zh: 'WASD 移动 · Shift/J 划水加速 · 空格/K 起乘 · E/C 潜越' },
  rideHintDesktop: { en: 'A/D carve · W speed down the line · S stall · Shift/J pump · Q/X kick out', zh: 'A/D 转弯 · W 顺浪加速 · S 减速回浪窝 · Shift/J 抽板 · Q/X 收浪' },
  tooEarlyPocket: { en: 'Too early — paddle into the pocket', zh: '起乘太早，先划进浪峰' },
  cleanDrop: { en: 'Clean Drop!', zh: '干净起乘' },
  endSession: { en: 'End session', zh: '结束本局' },
  cleanRight: { en: 'Clean right-hand ride', zh: '干净的右跑浪' },
  cleanLeft: { en: 'Clean left-hand ride', zh: '干净的左跑浪' },
  cleanAframe: { en: 'Clean A-frame ride', zh: '干净的A字峰' },
  closeoutWipe: { en: 'Caught inside — the closeout pitched you', zh: '被拍翻 — 关门浪整排拍下' },
  smartPass: { en: 'Smart pass — you let the closeout go', zh: '主动放浪 — 关门浪过去了' },
  latePopup: { en: 'Too late — the lip pitched you', zh: '太晚了 — 浪唇把你拍翻' },
  earlyPopup: { en: 'Too early — the wave rolled under you', zh: '太早了 — 浪从你身下滚过' },
  missed: { en: 'Wave passed — you were off the peak', zh: '浪过去了 — 你不在浪峰上' },
  kickout: { en: 'Clean kick-out', zh: '干净收浪' },
  behindPeak: { en: 'Swallowed — you turned back into the whitewater', zh: '被白水吞了 — 你掉头滑回了浪峰后面' },
  noRead: { en: 'No read — paddle out or duck dive a closeout', zh: '没有读浪 — 关门浪要主动往外划或潜越' },
  paddledBack: { en: 'Paddled back out to the lineup', zh: '已划回等浪区' },
  paused: { en: 'Paused', zh: '已暂停' },
  results: { en: 'Session card', zh: '本局成绩' },
  rides: { en: 'Rides', zh: '抓浪成功' },
  passes: { en: 'Smart passes', zh: '主动放浪' },
  wipeouts: { en: 'Wipeouts', zh: '被拍翻' },
  copyResult: { en: 'Copy result', zh: '复制成绩' },
  copied: { en: 'Copied', zh: '已复制' },
  home: { en: 'Home', zh: '首页' },
  how: { en: 'How to read the water', zh: '怎么读水' },
  how1: { en: 'A peak that jacks off to one side leaves a long open shoulder the other way.', zh: '浪峰偏在一侧立起时，另一侧会留下更长的开放浪肩。' },
  how2: { en: 'A flat crest that walls up evenly is a closeout. Hold outside and let it pass.', zh: '平直、一起立起的浪墙是关门浪。停在外面，主动放浪。' },
  how3: { en: 'Hold Paddle to sprint into the pocket, then Pop up. Duck dive under a closeout or whitewater.', zh: '按住划水冲进浪峰再起乘。关门浪或白水来时可以潜越。' },
  bestFlow: { en: 'Best Flow', zh: '最佳流畅' },
  sessions: { en: 'Sessions', zh: '完成局数' },
  debrief: { en: 'Wave read', zh: '读浪复盘' },
  skipDebrief: { en: 'Space, K, or tap to continue', zh: '空格、K 或点按继续' },
  webglFail: {
    en: 'This device could not start the 3D ocean. Try another browser, or turn off Low Power Mode and reload.',
    zh: '这台设备没能启动三维海面。请换一个浏览器，或关闭低电量模式后重新打开。',
  },
  waveLog: { en: 'Wave by wave', zh: '逐浪复盘' },
  outcomeRide: { en: 'Ride', zh: '抓浪' },
  outcomePass: { en: 'Smart pass', zh: '主动放浪' },
  outcomeWipe: { en: 'Wipeout', zh: '被拍翻' },
  outcomeMiss: { en: 'Missed', zh: '漏浪' },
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

export function waveKindLabel(lang: Lang, kind: WaveKind): string {
  if (kind === 'left') return lang === 'zh' ? '左跑浪' : 'Left-hander'
  if (kind === 'right') return lang === 'zh' ? '右跑浪' : 'Right-hander'
  if (kind === 'aframe') return lang === 'zh' ? 'A字峰' : 'A-frame peak'
  return lang === 'zh' ? '关门浪' : 'Closeout'
}

export function waveTakeaway(lang: Lang, kind: WaveKind, outcome: WaveOutcome): string {
  if (kind === 'closeout') {
    if (outcome === 'pass') {
      return lang === 'zh'
        ? '浪墙一起立起、没有打开的浪肩，停在外面就是正确读法。'
        : 'The crest walled up all at once with no open shoulder — holding outside was the read.'
    }
    if (outcome === 'miss') {
      return lang === 'zh'
        ? '放浪也要主动：往外划到浪外，或在白水到来时潜越。'
        : 'Letting it go is an action: paddle out past it, or duck dive the whitewater.'
    }
    return lang === 'zh'
      ? '关门浪没有可走的浪肩。看见平直浪墙，就主动放浪。'
      : 'A closeout has no shoulder to trim. When the wall stands even, let it pass.'
  }
  if (kind === 'aframe') {
    return lang === 'zh'
      ? 'A字峰从中间裂开，左右都有浪肩。选定一侧再顺浪走壁。'
      : 'An A-frame splits at the peak and opens both ways. Pick a side, then trim that shoulder.'
  }
  if (kind === 'left') {
    return lang === 'zh'
      ? '从排队区看出去，浪峰在画面左侧立起，右侧留下打开的浪肩。起乘后顺着这条浪肩走。'
      : 'From the lineup the peak jacked on the left and the shoulder opened to the right. After the drop, trim that open face.'
  }
  return lang === 'zh'
    ? '从排队区看出去，浪峰在画面右侧立起，左侧留下打开的浪肩。起乘后顺着这条浪肩走。'
    : 'From the lineup the peak jacked on the right and the shoulder opened to the left. After the drop, trim that open face.'
}

export function outcomeLabel(lang: Lang, outcome: WaveOutcome): string {
  if (outcome === 'ride') return t(lang, copy.outcomeRide)
  if (outcome === 'pass') return t(lang, copy.outcomePass)
  if (outcome === 'wipeout') return t(lang, copy.outcomeWipe)
  return t(lang, copy.outcomeMiss)
}
