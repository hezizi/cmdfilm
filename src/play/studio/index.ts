import { memory } from './memory.ts'
import { museum } from './museum.ts'
import { screening } from './shuffle.ts'
import { director } from './director.ts'
import { survival } from './survival.ts'
import type { Activity } from './ui.ts'
import type { Shot, Summary } from '../../stats/aggregate.ts'
import { coral, jade, iris, gold, sky, ink } from '../../render/visual.ts'

export const attractions = [
  { name: '导演模式', icon: '✂', tone: coral, tagline: '剪去一条命令，重映这一年。' },
  { name: '极限生存', icon: '◆', tone: jade, tagline: '只留三位主角，保住最多活跃日。' },
  { name: '肌肉记忆', icon: '↯', tone: iris, tagline: '下一条命令，你和习惯谁更准？' },
  { name: '成就博物馆', icon: '★', tone: gold, tagline: '翻开奖牌，看看还差哪几枚。' },
  { name: '随机放映', icon: '◈', tone: sky, tagline: '抽一张票，回到意外的一天。' }
]

export function studio(
  data: Summary,
  reel: readonly Shot[],
  color: boolean,
  project: (cut: Summary, kept: readonly Shot[]) => void
) {
  const awards = { cut: false, win: false, streak: false }
  let notice = ''
  function unlock(key: keyof typeof awards, title: string) {
    if (!awards[key]) notice = title
    awards[key] = true
  }
  const create = [
    () =>
      director(data, reel, color, (cut, kept) => {
        unlock('cut', '平行宇宙')
        project(cut, kept)
      }),
    () => survival(data.stats, color, () => unlock('win', '天才选角')),
    () =>
      memory(
        reel,
        data.stats.rank.map((t) => t.name),
        color,
        () => unlock('streak', '神预判')
      ),
    () => museum(data.stats, reel, awards, color),
    () => screening(data, reel, color)
  ]
  const sessions: Activity[] = []
  let active: Activity | undefined
  function open(i: number) {
    sessions[i] ??= create[i]!()
    active = sessions[i]
  }
  function press(key: string) {
    if (!active) return false
    notice = ''
    if (key === 'escape') {
      if (!active.back?.()) active = undefined
    } else active.press(key)
    return true
  }
  function page(w: number, h: number) {
    const view = active?.page(w, h)
    if (view && notice && view.content.length < h)
      view.content.push(ink('★  解锁本场奖牌 · ' + notice, gold, color))
    return view
  }
  return { open, press, page }
}
