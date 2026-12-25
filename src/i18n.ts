import type { BoardType, DrillType, Lang, Localized, TimingJudgment, WaveCall, WaveType } from './types'

export const copy = {
  appName: { en: 'PeakRead', zh: 'PeakRead' },
  tagline: {
    en: 'Read the peak. Make the call. Train the drop.',
    zh: '读懂浪峰。做出判断。练好起乘。',
  },
  homeLead: {
    en: 'A 15-second wave-reading gym for surfers who cannot get in the water every day.',
    zh: '给没法天天下水的冲浪者，一套十五秒就能练完的读浪判断。',
  },
  dailyTitle: { en: 'Daily 5-Wave Challenge', zh: '每日五浪挑战' },
  dailyBody: {
    en: 'Five curated peaks. Score the read, the call, and the timing. Share the card.',
    zh: '五道精选浪。读峰、判断、时机一起计分，结束后可分享成绩卡。',
  },
  startDaily: { en: 'Start today’s five', zh: '开始今日五浪' },
  replayDaily: { en: 'See today’s card', zh: '查看今日成绩' },
  libraryTitle: { en: 'Practice Library', zh: '练习库' },
  libraryBody: {
    en: 'Replay every scenario by wave type or board.',
    zh: '按浪型或板型筛选，反复练习每一道浪。',
  },
  openLibrary: { en: 'Open the library', zh: '打开练习库' },
  howTitle: { en: 'How a wave works', zh: '一道浪怎么练' },
  how1: {
    en: 'Watch the swell stand up from a drone view. Bathymetry, wind, and the feathering lip are the tells.',
    zh: '从航拍视角看涌浪立起来。水下地形、风和起毛的浪唇，都是判断依据。',
  },
  how2: {
    en: 'On a read, tap your takeoff and call Left, Right, A-Frame, or Closeout.',
    zh: '读浪题里，点出起乘点，并判断左跑、右跑、A字浪，或封口放掉。',
  },
  how3: {
    en: 'On a timing drop, paddle as the face stands, then pop up before the lip pitches.',
    zh: '时机题里，浪壁立起来时开始划水，浪唇拍下来之前起乘。',
  },
  legend: {
    en: 'Left and right are the surfer’s view, facing the beach.',
    zh: '左跑和右跑，按面向沙滩的冲浪者视角。',
  },
  back: { en: 'Back', zh: '返回' },
  waveOf: { en: 'Wave', zh: '第' },
  of: { en: 'of', zh: '道 / 共' },
  watch: { en: 'Watch the peak stand up', zh: '看浪峰立起来' },
  tapPeak: { en: 'Tap your takeoff spot', zh: '点出你的起乘点' },
  pickCall: { en: 'Then make the call', zh: '然后做出判断' },
  submitRead: { en: 'Lock the read', zh: '锁定判断' },
  startPaddle: { en: 'Start paddling', zh: '开始划水' },
  popUp: { en: 'Pop up', zh: '起乘' },
  paddling: { en: 'Paddling — wait for the face', zh: '正在划水，等浪壁立住' },
  nextWave: { en: 'Next wave', zh: '下一道浪' },
  seeResults: { en: 'See the session', zh: '查看本场成绩' },
  again: { en: 'Ride it again', zh: '再练这道' },
  libraryBack: { en: 'Back to library', zh: '回到练习库' },
  yourSpot: { en: 'Your spot', zh: '你的落点' },
  idealSpot: { en: 'Ideal takeoff', zh: '理想起乘' },
  filterWave: { en: 'Wave type', zh: '浪型' },
  filterBoard: { en: 'Board', zh: '板型' },
  all: { en: 'All', zh: '全部' },
  emptyFilter: { en: 'No waves match those filters.', zh: '没有符合筛选的浪。' },
  practice: { en: 'Practice', zh: '练习' },
  resultsTitle: { en: 'Session card', zh: '本场成绩' },
  accuracy: { en: 'Accuracy', zh: '总准确度' },
  peakSkill: { en: 'Peak spotting', zh: '找峰' },
  callSkill: { en: 'Wave call', zh: '判断浪向' },
  timingSkill: { en: 'Timing', zh: '起乘时机' },
  notTested: { en: 'Not in this set', zh: '本场未练' },
  copyResult: { en: 'Copy result', zh: '复制成绩' },
  copied: { en: 'Copied', zh: '已复制' },
  home: { en: 'Home', zh: '首页' },
  dailyDone: { en: 'Today’s five are in.', zh: '今日五浪已完成。' },
  rankLabel: { en: 'Rank', zh: '称号' },
  coaching: { en: 'Why', zh: '为什么' },
  score: { en: 'Score', zh: '得分' },
  readDrill: { en: 'Read & position', zh: '读浪与站位' },
  timingDrill: { en: 'Paddle & pop-up', zh: '划水与起乘' },
  callLeft: { en: 'Left', zh: '左跑' },
  callRight: { en: 'Right', zh: '右跑' },
  callAframe: { en: 'A-Frame', zh: 'A字浪' },
  callCloseout: { en: 'Closeout', zh: '封口放掉' },
  early: { en: 'Too early', zh: '太早' },
  dialed: { en: 'Dialed in', zh: '正合适' },
  late: { en: 'Too late', zh: '太晚' },
  correctCall: { en: 'Call matched the wave', zh: '浪向判断正确' },
  missedCall: { en: 'Call missed the wave', zh: '浪向判断偏差' },
  peakHit: { en: 'Takeoff sat in the zone', zh: '起乘点落在区域内' },
  peakMiss: { en: 'Takeoff drifted off the peak', zh: '起乘点偏离浪峰' },
  videoFallback: {
    en: 'Clip unavailable — reading the simulated peak.',
    zh: '视频暂不可用，改用模拟浪峰。',
  },
} as const

export function t(lang: Lang, value: Localized | { en: string; zh: string }): string {
  return value[lang]
}

export function waveTypeLabel(lang: Lang, type: WaveType): string {
  const labels: Record<WaveType, Localized> = {
    reef: { en: 'Reef', zh: '礁石' },
    beachbreak: { en: 'Beachbreak', zh: '沙滩浪' },
    point: { en: 'Point', zh: '岬角' },
    closeout: { en: 'Closeout', zh: '封口浪' },
  }
  return labels[type][lang]
}

export function boardLabel(lang: Lang, board: BoardType): string {
  const labels: Record<BoardType, Localized> = {
    longboard: { en: 'Longboard', zh: '长板' },
    midlength: { en: 'Mid-length', zh: '中长板' },
    shortboard: { en: 'Shortboard', zh: '短板' },
  }
  return labels[board][lang]
}

export function drillLabel(lang: Lang, drill: DrillType): string {
  return drill === 'read' ? copy.readDrill[lang] : copy.timingDrill[lang]
}

export function callLabel(lang: Lang, call: WaveCall): string {
  const labels: Record<WaveCall, Localized> = {
    left: copy.callLeft,
    right: copy.callRight,
    aframe: copy.callAframe,
    closeout: copy.callCloseout,
  }
  return labels[call][lang]
}

export function judgmentLabel(lang: Lang, judgment: TimingJudgment): string {
  if (judgment === 'early') return copy.early[lang]
  if (judgment === 'late') return copy.late[lang]
  return copy.dialed[lang]
}

export function rankTitle(lang: Lang, accuracy: number): string {
  if (accuracy >= 90) return lang === 'zh' ? '晨巡本地' : 'Dawn Patrol Local'
  if (accuracy >= 75) return lang === 'zh' ? '读峰好手' : 'Peak Reader'
  if (accuracy >= 60) return lang === 'zh' ? '浪区常客' : 'Lineup Regular'
  if (accuracy >= 40) return lang === 'zh' ? '白水新手' : 'Whitewater Starter'
  return lang === 'zh' ? '岸边观察' : 'Shore Watcher'
}
