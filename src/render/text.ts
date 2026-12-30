import { percent, type Stats, type Summary } from '../stats/aggregate.ts'

export interface Panel { lines: string[]; bars?: {label:string; count:number; detail?:string}[] }
export interface Chapter { id: string; title: string; panels: Panel[] }
export interface Report { title: string; chapters: Chapter[]; empty?: boolean }

export function ranking(s:Stats, n:number): Panel {
  const items = s.rank.slice(0,n)
  const rest = s.total - s.unknown - items.reduce((a,b)=>a+b.count,0)
  return {
    lines:[items.length ? `前 ${items.length} 名 · 共 ${s.total} 条` : '没有可展示的命令名',
      `未入榜 ${rest} 条 · 其他 ${s.unknown} 条`],
    bars:items.map(row => ({label:row.name,count:row.count,detail:percent(row.count,s.total)}))
  }
}

export function qualityLine({quality:q}:Summary) {
  return `文件共 ${q.dated+q.undated+q.broken} 条 · 有时间 ${q.dated} · 无时间 ${q.undated} · 跳过 ${q.broken}`
}

export function renderText(report:Report) {
  return [report.title, ...report.chapters.map(c =>
    [c.title, ...c.panels.flatMap(p=>[...p.lines,...(p.bars ?? []).map(b =>
      `${b.label}  ${b.count} 条  ${b.detail ?? ''}`.trimEnd())])].filter(Boolean).join('\n')
  )].join('\n\n') + '\n'
}
