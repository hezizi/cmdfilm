import { percent, type Summary } from '../stats/aggregate.ts'
import type { Panel, Report } from '../render/text.ts'

// Everyday tools that say little about their user. Leave out AI tools, remote access, cloud
// services, databases and personal aliases, even when they are common.
const publicNames = new Set(
  `
  cd ls ll la pwd echo cat clear exit which history less head tail tree mkdir rm cp mv touch open
  find fd grep rg sed awk jq curl wget tar zip unzip man top htop
  git gh vim nvim vi nano emacs code tmux make cmake
  node npm npx pnpm yarn bun deno tsc fnm nvm python python3 pip pip3 uv go cargo rustc
  java mvn gradle ruby gem php swift dotnet docker
  brew apt apt-get dnf pacman winget scoop
  dir cls type where get-childitem set-location get-content cmdfilm
  `
    .trim()
    .split(/\s+/)
)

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
  // Mask a name but keep its place, so that the rest never move up the ranking.
  const bars = stats.rank.slice(0, 5).map((r) => ({
    label: publicNames.has(r.name) ? r.name : '未公开',
    count: r.count,
    detail: percent(r.count, stats.total)
  }))
  // One line for both facts keeps the summary within a single 80×24 screenshot.
  const facts = [
    ...(bars.length ? [`常用命令前 ${bars.length} 名`] : []),
    ...(ai.days ? [`${ai.days} 天有 AI 搭档的身影`] : [])
  ]
  const lines = facts.length ? [facts.join(' · ')] : []
  panels.push({ lines, bars, note: '每一行命令，都是你留下的足迹。' })
  return { title, chapters: [{ id: 'share', title: '', panels }] }
}
