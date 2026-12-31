import type { Portrait } from '../report/portrait.ts'
import type { Take } from '../report/take.ts'
import { percent, type Stats, type Summary } from '../stats/aggregate.ts'

export interface Heat {
  year: string
  from: string
  to: string
  today: string
  days: { date: string; count: number }[]
}
export interface Bar {
  label: string
  count: number
  detail?: string
}
export interface Panel {
  // Shown first on screen. Only the projected film sets it.
  headline?: string
  spotlight?: number
  lines: string[]
  heat?: Heat
  bars?: Bar[]
  note?: string
  unit?: string
}
export interface Chapter {
  id: string
  title: string
  panels: Panel[]
}
export interface Report {
  portrait?: Portrait
  title: string
  chapters: Chapter[]
  film?: Chapter[]
  take?: Take
  empty?: boolean
}

export function ranking(s: Stats, n: number): Panel {
  const items = s.rank.slice(0, n)
  const rest = s.total - s.unknown - items.reduce((a, b) => a + b.count, 0)
  return {
    lines: [items.length ? `前 ${items.length} 名 · 共 ${s.total} 条` : '没有可展示的命令名'],
    bars: items.map((row) => ({
      label: row.name,
      count: row.count,
      detail: percent(row.count, s.total)
    })),
    note: `未入榜 ${rest} 条 · 其他 ${s.unknown} 条`
  }
}

export function qualityLine({ quality: q }: Summary) {
  return `文件共 ${q.dated + q.undated + q.broken} 条 · 有时间 ${q.dated} · 无时间 ${q.undated} · 跳过 ${q.broken}`
}

function plainPanel(p: Panel) {
  const rows = [...p.lines]
  if (p.heat) rows.push(...p.heat.days.map((d) => `${d.date}  ${d.count} 条`))
  for (const b of p.bars ?? [])
    rows.push(`${b.label}  ${b.count} ${p.unit ?? '条'}  ${b.detail ?? ''}`.trimEnd())
  if (p.note) rows.push(p.note)
  return rows
}

export function renderText(report: Report) {
  return (
    [
      report.title,
      ...report.chapters.map((c) =>
        [c.title, ...c.panels.flatMap(plainPanel)].filter(Boolean).join('\n')
      )
    ].join('\n\n') + '\n'
  )
}
