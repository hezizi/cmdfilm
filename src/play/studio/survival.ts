import type { Stats } from '../../stats/aggregate.ts'
import { stage } from '../../render/viewport.ts'
import { gold, jade, sky, muted, coral, ink, iris } from '../../render/visual.ts'
import { columnsOf, confirm, meter, missing, move, shuffle, windowed, type Activity } from './ui.ts'

type Actor = { name: string; mask: bigint; days: number }
export function cast(stats: Stats): Actor[] {
  const bits = new Map(stats.days.map((d, i) => [d.date, 1n << BigInt(i)]))
  return stats.rank.map((t) => ({
    name: t.name,
    days: t.dates.size,
    mask: [...t.dates].reduce((mask, date) => mask | bits.get(date)!, 0n)
  }))
}

export function coverage(team: readonly Actor[]) {
  let n = 0
  let days = team.reduce((mask, t) => mask | t.mask, 0n)
  while (days) {
    days &= days - 1n
    n++
  }
  return n
}

// At most three slots and a bounded vocabulary. Enumerating all teams avoids
// the greedy trap where the most popular command crowds out a better pairing.
export function optimum(actors: Actor[], slots = 3) {
  const budget = Math.min(slots, actors.length)
  let best: Actor[] = []
  let score = -1
  const team: Actor[] = []
  function search(start: number) {
    if (team.length === budget) {
      const n = coverage(team)
      if (n > score) {
        best = [...team]
        score = n
      }
      return
    }
    for (let i = start; i <= actors.length - (budget - team.length); i++) {
      team.push(actors[i]!)
      search(i + 1)
      team.pop()
    }
  }
  search(0)
  return { team: best, score }
}

export function survival(stats: Stats, color: boolean, onWin: () => void): Activity {
  const all = cast(stats)
  const total = stats.days.length
  const delta = (n: number) => (n > 0 ? '+' + n : String(n))
  let actors = all
  let slots = Math.min(3, actors.length)
  let team: Actor[] = []
  let cursor = 0
  let best = 0
  let result: ReturnType<typeof optimum> | undefined
  let round = 1
  let message = ''
  function reset() {
    team = []
    cursor = 0
    result = undefined
    message = ''
  }
  function press(key: string) {
    if (!actors.length) return
    if (key === 'r') return reset()
    if (key === 'n' && all.length) {
      round++
      // Alternate between a full cast and a smaller surprise audition.
      actors = round % 2 ? all : shuffle(all).slice(0, Math.min(6, Math.max(2, all.length - 1)))
      slots = Math.min(round % 2 ? 3 : actors.length <= 3 ? 1 : 2, actors.length)
      best = 0
      return reset()
    }
    if (result) {
      if (confirm(key)) result = undefined
      return
    }
    message = ''
    const actor = actors[cursor]!
    const slot = team.indexOf(actor)
    if (key === 'space') {
      if (slot >= 0) team.splice(slot, 1)
      else if (team.length < slots) team.push(actor)
      else message = '已满，按 1–' + slots + ' 替换对应席位'
    } else if (/^[123]$/.test(key) && Number(key) <= team.length && slot < 0) {
      team[Number(key) - 1] = actor
    } else if (confirm(key)) {
      if (team.length < slots) message = '还差 ' + (slots - team.length) + ' 位，空格选入'
      else {
        result = optimum(actors, slots)
        best = Math.max(best, coverage(team))
        if (coverage(team) === result.score) onWin()
      }
    } else cursor = move(key, cursor, actors.length)
  }

  function page(width: number, height: number) {
    const label = '◆  极限生存'
    if (!actors.length) return missing(label, '选角', '没有可展示的主命令。', color)
    const score = coverage(team)
    const full = team.length === slots
    const head = {
      label,
      accent: jade,
      page: '第 ' + round + ' 局 · ' + (round % 2 ? '全员' : '突围')
    }
    const ratio = Math.floor((100 * score) / total) + '%'
    const scoreline = ink('覆盖  ' + score + ' / ' + total + ' 天', jade, color) + '    ' + ratio
    // Preview each legal swap against the current team, including lost days.
    const candidate = actors[cursor]!
    const swap = full && !team.includes(candidate)
    const seats = Array.from({ length: slots }, (_, i) => {
      const change = swap ? coverage(team.with(i, candidate)) - score : 0
      const seat = ink(
        i + 1 + '  ' + (team[i]?.name ?? '┄┄┄┄').padEnd(13),
        team[i] ? gold : muted,
        color
      )
      return (
        seat +
        (swap ? ink('   换入 ' + delta(change) + ' 天', change < 0 ? coral : jade, color) : '')
      )
    })
    if (result) {
      const gap = result.score - score
      const lineup = team.map(
        (a, i) =>
          a.name.padEnd(15) + ink('│  ', muted, color) + ink(result!.team[i]!.name, jade, color)
      )
      return {
        ...head,
        progress: score / total,
        content: [
          ink(gap ? '◇  距离最优还差 ' + gap + ' 天' : '★  最佳选角！', gap ? gold : jade, color),
          scoreline,
          meter(score, total, 32, color),
          '',
          '你的阵容       │  最优阵容之一',
          ...lineup,
          '',
          '本局最佳 ' + best + ' 天    理论上限 ' + result.score + ' 天'
        ],
        prompt: 'Enter 换角  r 重试  n 下一局  Esc'
      }
    }
    const wide = width >= 68
    const rows = (n: number) =>
      windowed(actors, cursor, n, (actor, i) => {
        const slot = team.indexOf(actor)
        const change =
          slot >= 0
            ? coverage(team.filter((t) => t !== actor)) - score
            : full
              ? Math.max(...team.map((_, j) => coverage(team.with(j, actor)))) - score
              : coverage([...team, actor]) - score
        const prefix = (cursor === i ? '› ' : '  ') + (slot < 0 ? '· ' : slot + 1 + ' ')

        return (
          ink(
            prefix + actor.name.padEnd(14),
            i === cursor ? gold : jade,
            color && (slot >= 0 || i === cursor)
          ) +
          ink(String(actor.days).padStart(4) + ' 天', muted, color) +
          ink(
            full && slot >= 0 ? '  在队' : delta(change).padStart(6),
            change < 0 ? coral : jade,
            color
          )
        )
      })
    const title = '只留 ' + slots + ' 位，能保住多少天？'
    const hint =
      message ||
      (swap ? '按数字换入 ' + candidate.name : full ? '已满员，Enter 揭晓' : '空格选入或移出阵容')
    const index =
      ('候选 ' + (cursor + 1) + '/' + actors.length).padEnd(14) +
      '  出场 ' +
      (full ? '最佳换入' : '  增减')
    const detail = [
      ink(title, gold, color),
      '',
      scoreline,
      meter(score, total, stage(Math.max(20, width - 38), 30, 0.6), color),
      '',
      ...seats,
      '',
      ink(hint, message ? coral : sky, color)
    ]
    const content = wide
      ? columnsOf(
          [ink(index, sky, color), '', ...rows(Math.min(24, height - 2))],
          height >= 13
            ? [...detail, '', ink('本局最佳  ' + best + ' 天', iris, color), 'n 换局    r 重选']
            : detail,
          Math.min(46, stage(width, 32, 0.34)),
          color
        )
      : [
          ink(title, gold, color),
          scoreline,
          ...(height >= 13 ? [meter(score, total, 32, color), ''] : []),
          ...seats,
          ink(index, sky, color),
          ...rows(Math.min(8, height - (height >= 13 ? 7 : 5) - slots)),
          ink(hint, message ? coral : sky, color)
        ]
    return {
      ...head,
      content,
      progress: score / total,
      prompt:
        width >= 58
          ? '↑↓ 移动  空格 选/退  Enter 结算  r 重选  n 换局  Esc 返回'
          : '↑↓ 空格选 Enter结算 r重选 n换局 Esc'
    }
  }
  return { press, page }
}
