import { percent, type Summary } from '../stats/aggregate.ts'
import type { Panel, Report } from '../render/text.ts'

const publicNames = new Set([
  'git',
  'cd',
  'ls',
  'npm',
  'pnpm',
  'yarn',
  'bun',
  'node',
  'docker',
  'vim',
  'nvim'
])

// Build a new public model. No first/last commands, timestamps or raw events.
export function buildShareReport({ stats, year, from, to, today, ai }: Summary): Report {
  const title = `行影 · CmdFilm   ${year}`
  const panels: Panel[] = []
  if (!stats.total) {
    return {
      title,
      empty: true,
      chapters: [{ id: 'share', title: '', panels: [{ lines: ['这一年没有可分享的记录。'] }] }]
    }
  }
  panels.push({
    lines: [
      `${stats.total} 条命令 · ${stats.days.length} 天活跃 · 最长连续 ${stats.streak!.count} 天`
    ],
    heat: {
      year,
      from: from!,
      to: to!,
      today,
      days: stats.days.map(({ date, count }) => ({ date, count }))
    }
  })
  const bars = stats.rank
    .filter((r) => publicNames.has(r.name))
    .slice(0, 5)
    .map((r) => ({
      label: r.name,
      count: r.count,
      detail: percent(r.count, stats.total)
    }))
  const lines = ai.days ? [`${ai.days} 天有 AI 搭档的身影`] : []
  panels.push({ lines, bars, note: '每一行命令，都是你留下的足迹。' })
  return { title, chapters: [{ id: 'share', title: '', panels }] }
}
