import type { Summary, Stats } from '../stats/aggregate.ts'
import { dayNumber, pad } from '../stats/calendar.ts'
import type { Panel } from '../render/text.ts'

export type Handover = ReturnType<typeof handovers>[number]

// Compare only consecutive, closed months within the retained date span.
export function handovers({ stats, year, today, from, to }: Summary) {
  if (!from || !to) return []
  const commands = new Map(stats.rank.map((c) => [c.name, c]))
  const found = []
  for (const [left, right] of [
    ['npm', 'pnpm'],
    ['vim', 'nvim'],
    ['grep', 'rg'],
    ['npm', 'yarn'],
    ['pnpm', 'bun'],
    ['npm', 'bun']
  ] as const) {
    const a = commands.get(left),
      b = commands.get(right)
    if (!a || !b) continue
    let previous = 0
    for (let i = 0; i < 12; i++) {
      const month = year + '-' + pad(i + 1)
      const end = new Date(month + '-01T00:00:00Z')
      end.setUTCMonth(i + 1, 0)
      const x = a.months[i]!,
        y = b.months[i]!
      const sign = Math.sign(x - y)
      if (
        month + '-01' < from ||
        end.toISOString().slice(0, 10) > to ||
        month >= today.slice(0, 7) ||
        !sign ||
        x + y < 5
      ) {
        previous = 0
        continue
      }
      if (previous && previous !== sign) {
        const [old, next] = sign > 0 ? [b, a] : [a, b]
        found.push({
          from: { name: old.name, months: old.months },
          to: { name: next.name, months: next.months },
          // Index of the first month led by the new command.
          month: i
        })
        break
      }
      previous = sign
    }
    if (found.length === 2) break
  }
  return found
}

export function changes(data: Summary): Panel[] {
  return handovers(data).map(({ from, to, month }) => {
    const line = (i: number, first: typeof from, second: typeof from) =>
      `${i + 1} 月　${first.name} ${first.months[i]} 条 · ${second.name} ${second.months[i]} 条`
    return {
      lines: [line(month - 1, from, to), line(month, to, from)],
      note: `${month + 1} 月，${to.name} 的留存记录数反超。`
    }
  })
}

// A long run and a return after a gap are different kinds of landmarks.
// Never interpret a gap as time away from work.
export function landmark({ days, streak }: Stats): Panel | undefined {
  if (!streak || days.length < 5) return
  if (streak.count >= 7) {
    const run = days.filter((d) => d.date >= streak.start && d.date <= streak.end)
    const recurring = [...run[0]!.names.keys()].filter((name) =>
      run.every((d) => d.names.has(name))
    )
    const name = recurring[0]
    return {
      lines: [streak.start + ' → ' + streak.end],
      note: name
        ? `连续 ${streak.count} 天，每天都有 ${name}。`
        : `这 ${streak.count} 天里，留下了 ${run.reduce((n, d) => n + d.count, 0)} 条命令。`
    }
  }
  let gap = 0
  let next = days[0]!
  for (let i = 1; i < days.length; i++) {
    const n = dayNumber(days[i]!.date) - dayNumber(days[i - 1]!.date) - 1
    if (n > gap) {
      gap = n
      next = days[i]!
    }
  }
  if (gap >= 14 && next.first.command)
    return { lines: [next.date, '$ ' + next.first.command], note: `中间有 ${gap} 天没有记录。` }
}

export function habit({ rank, days }: Stats): Panel | undefined {
  if (days.length < 10) return
  // Compare the same number of active days at both ends, never overlapping.
  const size = Math.min(30, Math.floor(days.length / 2))
  const early = days.slice(0, size),
    late = days.slice(-size)
  const candidates = rank
    .map(({ name }) => {
      const before = early.filter((d) => d.names.has(name)).length
      const after = late.filter((d) => d.names.has(name)).length
      return { name, before, after, delta: after - before }
    })
    .sort((a, b) => b.delta - a.delta)
  const best = candidates[0]
  if (!best || best.delta < Math.max(4, size * 0.4)) return
  return {
    lines: [`${best.name} · 前后各 ${size} 个活跃日`],
    unit: '天',
    bars: [
      { label: '最初', count: best.before },
      { label: '最近', count: best.after }
    ],
    note: `${best.name} 比最初多出现了 ${best.delta} 天。`
  }
}
