import { percent, type Summary } from '../stats/aggregate.ts'
import { pad, peak } from '../stats/calendar.ts'
import { handovers } from './stories.ts'

export function keyword({ stats: s, ai }: Summary) {
  const days = s.days.length
  const weekend = s.weekdays[5]! + s.weekdays[6]!
  const night = s.hours.slice(0, 5).reduce((n, v) => n + v, 0) + s.hours[23]!
  const dawn = s.hours.slice(5, 9).reduce((n, v) => n + v, 0)
  if (s.total === 1) return ['初见', '这一年，留存了一条命令。'] as const
  if (days === 1) return ['一日', '仅有一天留下记录。'] as const
  if (days >= 5 && s.streak!.count >= 14)
    return ['连载', `最长连续 ${s.streak!.count} 天有记录`] as const
  if (days >= 5 && night >= s.total * 0.4)
    return ['夜色', `23 时至次日 5 时前 · ${percent(night, s.total)}`] as const
  if (days >= 5 && dawn >= s.total * 0.4)
    return ['晨光', `5 时至 9 时前 · ${percent(dawn, s.total)}`] as const
  if (days >= 5 && weekend > s.total / 2)
    return ['周末', `周六日留下了 ${percent(weekend, s.total)} 的命令`] as const
  if (ai.days >= 2 && ai.days >= days / 2)
    return ['同行', `${days} 天中有 ${ai.days} 天遇见 AI 搭档`] as const
  if (s.months.every(Boolean)) return ['四季', '十二个月，月月有记录。'] as const
  if (s.first!.command && s.first!.command === s.last!.command)
    return ['回声', '第一条和最后一条是同一主命令。'] as const
  return ['足迹', `${days} 个活跃日 · ${s.months.filter(Boolean).length} 个月`] as const
}

export type Portrait = ReturnType<typeof portrait>

// Only safe names and aggregates cross into the film. Co-occurrence is per
// local calendar day and makes no claim about execution order or causality.
export function portrait(data: Summary) {
  const { stats: s, ai, year } = data
  const [word, reason] = keyword(data)
  const days = s.days.map((d) => ({
    date: d.date,
    count: d.count,
    kinds: d.names.size,
    first: d.first.time,
    last: d.last.time,
    top: [...d.names]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'))
      .slice(0, 3)
      .map(([name]) => name)
  }))
  const busiest = peak(days.map((d) => d.count))!
  const varied = peak(days.map((d) => d.kinds))
  const tools = s.rank.slice(0, 8)
  const pairs = tools
    .flatMap((left, i) =>
      tools.slice(i + 1).map((right) => {
        const joint = [...left.dates].filter((d) => right.dates.has(d)).length
        const item = (t: typeof left) => ({ name: t.name, counts: [t.count, ...t.months] })
        return { left: item(left), right: item(right), joint }
      })
    )
    .sort((a, b) => b.joint - a.joint)
  const first = s.first!,
    last = s.last!
  const highlights = [
    { index: 0, title: '第一天' },
    { index: busiest.index, title: busiest.tied ? '并列最高' : '命令最多' }
  ]
  if (varied && varied.count >= 2) highlights.push({ index: varied.index, title: '主命令最多' })
  if (ai.firstCall)
    highlights.push({
      index: days.findIndex((d) => d.date === ai.firstCall!.date),
      title: '首次留存 AI 调用'
    })
  if (s.streak!.count > 1)
    highlights.push({
      index: days.findIndex((d) => d.date === s.streak!.start),
      title: '最长连续记录起点'
    })
  highlights.push({ index: days.length - 1, title: '最后一天' })
  const moments = [...new Set(highlights.map((h) => h.index))].sort((a, b) => a - b)
  const partners = ai.tools.map((t) => ({
    name: t.name,
    days: Array.from({ length: 12 }, (_, i) => t.months.get(year + '-' + pad(i + 1)) ?? 0)
  }))
  return {
    year,
    word,
    reason,
    partners,
    days,
    busiest: busiest.index,
    varied: varied?.index,
    moments,
    highlights,
    pairs,
    handovers: handovers(data),
    total: s.total,
    run: s.streak!.count,
    months: s.months,
    aiDays: ai.days,
    first: first.command,
    last: last.command,
    lead: s.rank[0]?.name,
    current: data.today.startsWith(year)
  }
}
