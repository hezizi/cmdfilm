import type { Chapter, Panel } from '../render/text.ts'
import { qualityLine } from '../render/text.ts'
import { percent, type Summary } from '../stats/aggregate.ts'
import { habit, landmark } from './stories.ts'

// The projected edit of the annual report. Each shot opens with a conclusion,
// and facts too short for a screen join a neighbour. Static views never use it.
export function filmCut(chapters: Chapter[], data: Summary): Chapter[] {
  return chapters.map((c) => ({ ...c, panels: edit(c, data) }))
}

function edit({ id, panels }: Chapter, data: Summary): Panel[] {
  const { stats: s, ai, quality: q } = data
  const [main, second] = panels
  if (id === 'overview') {
    const days = s.days.length
    return [
      {
        spotlight: s.total,
        headline:
          days === 1
            ? '这一年的记录都在同一天。'
            : `${days} 天留下了命令，活跃日均 ${(s.total / days).toFixed(1)} 条。`,
        lines: [
          `${s.total} 条命令 · ${s.rank.length} 种主命令`,
          `${s.first!.date} — ${s.last!.date}`
        ],
        note: q.undated + q.broken ? qualityLine(data) : undefined
      }
    ]
  }
  if (id === 'calendar') {
    const run = s.streak!
    return [{ ...main!, note: `最长连续 ${run.count} 天，${run.start} 起。` }, second!]
  }
  if (id === 'hours') {
    const weekend = s.weekdays[5]! + s.weekdays[6]!
    return [
      main!,
      {
        ...second!,
        headline: `${second!.lines[0]}，周末占 ${percent(weekend, s.total)}。`,
        lines: [],
        note: undefined
      }
    ]
  }
  if (id === 'cast') {
    const lead = s.rank[0]
    const companion = [...s.rank].sort((a, b) => b.dates.size - a.dates.size)[0]
    const pattern = habit(s)
    return [
      {
        ...main!,
        headline:
          lead && companion
            ? lead === companion
              ? `${lead.name} 出场 ${lead.count} 次，也相伴最久：${lead.dates.size} 天。`
              : `${lead.name} 出场最多，${lead.count} 次。相伴最久的是 ${companion.name}，${companion.dates.size} 天。`
            : undefined
      },
      ...(pattern ? [{ ...pattern, headline: pattern.note, note: undefined }] : [])
    ]
  }
  if (id === 'ai')
    return [
      {
        ...main!,
        headline: `${ai.days} 天里有 AI 搭档，占活跃日 ${percent(ai.days, s.days.length)}。`,
        lines: main!.lines.filter((l) => !l.startsWith('占终端活跃日'))
      }
    ]
  // The recast scene plays every handover at once.
  if (id === 'transition') return []
  if (id === 'focus') {
    // The busiest day has its own shot. The other landmarks share the next one.
    const run = landmark(s)
    const rest = panels.slice(1).filter((p) => p.note !== run?.note)
    const [top, ...more] = [...(run ? [run] : []), ...rest]
    if (!top) return [main!]
    return [
      main!,
      {
        headline: top.note?.replace(/^这 (\d+) 天里/, '连续 $1 天'),
        lines: [...top.lines, ...more.flatMap((p) => [' ', ...(p.note ? [p.note] : []), ...p.lines])]
      }
    ]
  }
  return panels
}
