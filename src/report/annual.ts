import { percent, type Summary, type Stats } from '../stats/aggregate.ts'
import { pad, peak } from '../stats/calendar.ts'
import { interlude } from './ai.ts'
import { qualityLine, ranking, type Chapter, type Panel, type Report } from '../render/text.ts'

export const chapter = (id: string, title: string, ...panels: Panel[]): Chapter => ({
  id,
  title,
  panels
})
const labels = [...'一二三四五六日'].map((c) => '周' + c)
const tied = (tie: boolean) => (tie ? '（并列）' : '')

export function calendarPanels(data: Summary): Panel[] {
  const s = data.stats
  const busiest = peak(s.months)!
  const run = s.streak!
  return [
    {
      lines: ['年度日历'],
      heat: {
        year: data.year,
        from: data.from!,
        to: data.to!,
        today: data.today,
        days: s.days.map(({ date, count }) => ({ date, count }))
      },
      note: `${run.start} — ${run.end} · 连续 ${run.count} 天`
    },
    {
      lines: [`${busiest.index + 1} 月记录最多${tied(busiest.tied)} · ${busiest.count} 条`],
      bars: s.months.map((count, i) => ({ label: pad(i + 1) + ' 月', count }))
    }
  ]
}

export function hourPanel(s: Stats): Panel {
  const busiest = peak(s.hours)!
  return {
    lines: [`${pad(busiest.index)} 时记录最多${tied(busiest.tied)} · ${busiest.count} 条`],
    bars: s.hours.map((count, i) => ({ label: pad(i) + ' 时', count }))
  }
}

function weekdayPanel(s: Stats): Panel {
  const busiest = peak(s.weekdays)!
  const work = s.weekdays.slice(0, 5).reduce((a, b) => a + b, 0)
  return {
    lines: [`${labels[busiest.index]}记录最多${tied(busiest.tied)}`],
    bars: s.weekdays.map((count, i) => ({
      label: labels[i]!,
      count,
      detail: percent(count, s.total)
    })),
    note: `工作日 ${percent(work, s.total)} · 周末 ${percent(s.total - work, s.total)}`
  }
}

function transition({ stats, year, today, from, to }: Summary): Chapter | undefined {
  const npm = stats.rank.find((item) => item.name === 'npm')
  const pnpm = stats.rank.find((item) => item.name === 'pnpm')
  if (!npm || !pnpm || !from || !to) return
  let prev: { sign: number; text: string } | undefined
  for (let i = 0; i < 12; i++) {
    const month = year + '-' + pad(i + 1)
    const first = month + '-01'
    const end = new Date(Date.parse(first + 'T00:00:00Z'))
    end.setUTCMonth(i + 1, 0)
    const a = npm.months[i]!,
      b = pnpm.months[i]!
    if (
      first < from ||
      end.toISOString().slice(0, 10) > to ||
      month >= today.slice(0, 7) ||
      a === b
    ) {
      prev = undefined
      continue
    }
    const text =
      a > b ? `${i + 1} 月　npm ${a} 条 · pnpm ${b} 条` : `${i + 1} 月　pnpm ${b} 条 · npm ${a} 条`
    const sign = Math.sign(a - b)
    if (prev && prev.sign !== sign) {
      return chapter('transition', '第五章 · 转场', {
        lines: [prev.text, text],
        note: `${i + 1} 月，${a > b ? 'npm' : 'pnpm'} 的留存记录数反超。`
      })
    }
    prev = { sign, text }
  }
}

export function buildAnnualReport(data: Summary): Report {
  const { stats: s, year, today } = data
  const first = s.first!,
    last = s.last!
  const current = today.startsWith(year)
  const focus = peak(s.days.map((d) => d.count))!
  const day = s.days[focus.index]!
  const companion = [...s.rank].sort((a, b) => b.dates.size - a.dates.size)[0]
  const endpoint = (p: typeof first) => [
    `${p.date}  ${p.time}`,
    ...(p.command ? ['$ ' + p.command] : [])
  ]
  const chapters: Chapter[] = [
    chapter('opening', '序幕 · 第一帧', {
      lines: endpoint(first),
      note: '这是今年留存的第一条命令。'
    }),
    chapter('overview', '第一章 · 全景', {
      spotlight: s.total,
      lines: [
        `${s.total} 条命令 · ${s.days.length} 天活跃`,
        `${s.rank.length} 种主命令 · 活跃日均 ${(s.total / s.days.length).toFixed(1)} 条`,
        `本年首末记录  ${first.date} — ${last.date}`
      ],
      note: qualityLine(data)
    }),
    chapter('calendar', '第二章 · 光阴', ...calendarPanels(data)),
    chapter('hours', '第三章 · 昼夜', hourPanel(s), weekdayPanel(s)),
    chapter('cast', '第四章 · 群像', ranking(s, 10))
  ]
  if (companion) {
    chapters.at(-1)!.panels.push({
      lines: [
        `出场最多  ${s.rank[0]!.name} · ${s.rank[0]!.count} 次`,
        `相伴最久  ${companion.name} · ${companion.dates.size} 天`
      ]
    })
  }
  if (data.ai.total) chapters.push(interlude(data))
  const change = transition(data)
  if (change) chapters.push(change)
  chapters.push(
    chapter('focus', '第六章 · 特写', {
      spotlight: day.count,
      lines: [
        day.date,
        `${day.count} 条命令 · ${day.names.size} 种主命令`,
        day.count > 1 ? `首末记录  ${day.first.time} — ${day.last.time}` : day.first.time
      ],
      note: `这是本年留下记录最多的一天${tied(focus.tied)}。`
    })
  )
  const closing = endpoint(last)
  if (s.total > 1 && first.command && first.command === last.command)
    closing.push(`首尾两次 ${first.command} 之间，留下了 ${s.total - 2} 条命令。`)
  chapters.push(
    chapter('closing', '尾声 · 最后一帧', {
      lines: [current ? '最近一条留存记录' : '本年最后一条留存记录', ...closing],
      note: current ? 'TO BE CONTINUED.' : 'FIN.'
    })
  )
  return { title: `行影 · CmdFilm　${year}`, chapters }
}
