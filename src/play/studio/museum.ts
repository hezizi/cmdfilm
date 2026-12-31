import { stage } from '../../render/viewport.ts'
import { dayNumber, night, longestStreak } from '../../stats/calendar.ts'
import type { Shot, Stats } from '../../stats/aggregate.ts'
import { gold, ink, iris, jade, muted, sky } from '../../render/visual.ts'
import { columns } from '../../render/terminal.ts'
import { meter, move, type Activity } from './ui.ts'

export function milestones(stats: Stats, reel: readonly Shot[]) {
  const nights = new Set<string>()
  const partners = new Set<string>()
  for (const shot of reel) {
    if (night(shot.hour)) nights.add(shot.date)
    if (shot.ai.length) partners.add(shot.date)
  }
  const run = longestStreak([...partners])?.count ?? 0
  const last = dayNumber(stats.last!.date)
  let gone = 0,
    away = '',
    gap = 0,
    returned = ''
  for (const actor of stats.rank) {
    const dates = [...actor.dates].sort().map(dayNumber)
    const absent = last - dates.at(-1)!
    if (dates.length >= 10 && absent > gone) {
      gone = absent
      away = actor.name
    }
    for (let i = 1; i <= dates.length - 3; i++) {
      const days = dates[i]! - dates[i - 1]! - 1
      if (days > gap) {
        gap = days
        returned = actor.name
      }
    }
  }
  return [
    {
      name: '初次登场',
      goal: '这年留下第一条记录',
      value: stats.total,
      target: 1,
      detail: stats.first!.date
    },
    {
      name: '月球居民',
      goal: '有 30 天在 23–05 时留下记录',
      value: nights.size,
      target: 30,
      detail: nights.size + ' 个深夜活跃日'
    },
    {
      name: '赛博共生',
      goal: '连续 30 天有 AI 调用',
      value: run,
      target: 30,
      detail: '最长连续 ' + run + ' 天'
    },
    {
      name: '分手快乐',
      goal: '出场满 10 天后缺席至少 90 天',
      value: gone,
      target: 90,
      detail: away + '  缺席至末帧 ' + gone + ' 天'
    },
    {
      name: '真香定律',
      goal: '缺席 30 天后再出场至少 3 天',
      value: gap,
      target: 30,
      detail: returned + '  中间空了 ' + gap + ' 天'
    }
  ]
}

export type Awards = { cut: boolean; win: boolean; streak: boolean }

export function museum(
  stats: Stats,
  reel: readonly Shot[],
  awards: Awards,
  color: boolean
): Activity {
  const fixed = milestones(stats, reel)
  let index = 0
  return {
    press(key) {
      if (key === 'down' || key === 'up') index = (index + (key === 'down' ? 2 : 6)) % 8
      else index = move(key, index, 8)
    },
    page(width, height) {
      const medals = [
        ...fixed,
        {
          name: '平行宇宙',
          goal: '试映一次导演剪辑版',
          value: +awards.cut,
          target: 1,
          detail: '✂  首映成功'
        },
        {
          name: '天才选角',
          goal: '极限生存达到本局最优',
          value: +awards.win,
          target: 1,
          detail: '◆  成功守住上限'
        },
        {
          name: '神预判',
          goal: '肌肉记忆连猜中 3 次',
          value: +awards.streak,
          target: 1,
          detail: '↯  连胜达成'
        }
      ]
      const count = medals.filter((m) => m.value >= m.target).length
      const cells = medals.map((m, i) => {
        const won = m.value >= m.target
        const title = (index === i ? '› ' : '  ') + (won ? '★  ' : '◇  ') + m.name
        return ink(
          title + ' '.repeat(17 - columns(title)),
          index === i ? sky : won ? gold : muted,
          color
        )
      })
      const medal = medals[index]!
      const won = medal.value >= medal.target
      const show = height >= 14
      return {
        label: '★  成就博物馆',
        page: count + ' / ' + medals.length + ' 枚',
        accent: gold,
        progress: count / medals.length,
        content: [
          ...Array.from({ length: 4 }, (_, i) => cells[2 * i]! + '  ' + cells[2 * i + 1]),
          '',
          ink(
            (index < 5 ? '年度' : '本场') + '  /  ' + medal.name + (won ? '' : ' · 未解锁'),
            won ? gold : iris,
            color
          ),
          ...(show ? [''] : []),
          medal.goal,
          meter(Math.min(medal.value, medal.target), medal.target, stage(width, 32, 0.45), color),
          ink(won ? medal.detail : medal.value + ' / ' + medal.target, won ? jade : sky, color),
          ...(show ? ['', ink('本场奖牌仅在此次运行中保留', muted, color)] : [])
        ],
        prompt: '← → ↑ ↓ 查看  Esc 返回'
      }
    }
  }
}
