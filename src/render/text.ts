import { percent, type Stats, type Summary } from '../stats/aggregate.ts'

export interface Panel { lines: string[] }
export interface Chapter { id: string; title: string; panels: Panel[] }
export interface Report { title: string; chapters: Chapter[]; empty?: boolean }

export function ranking(s:Stats, n:number) {
  return s.rank.slice(0,n).map(row => `${row.name}  ${row.count} 条  ${percent(row.count,s.total)}`)
}

export function qualityLine({quality:q}:Summary) {
  return `文件共 ${q.dated+q.undated+q.broken} 条 · 有时间 ${q.dated} · 无时间 ${q.undated} · 跳过 ${q.broken}`
}

export function renderText(report:Report) {
  return [report.title, ...report.chapters.map(c =>
    [c.title, ...c.panels.map(p=>p.lines.join('\n'))].filter(Boolean).join('\n')
  )].join('\n\n') + '\n'
}
