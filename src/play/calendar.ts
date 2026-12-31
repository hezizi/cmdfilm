import type { Stats } from '../stats/aggregate.ts'
import { dayNumber, dayString, weekdayIndex } from '../stats/calendar.ts'
import { gold, ink, jade, panelRows } from '../render/terminal.ts'
import { sky, iris, muted, theme } from '../render/visual.ts'
import type { Page } from './motion.ts'
import { clamp } from '../render/viewport.ts'

export function calendar(stats: Stats, year: string, color: boolean) {
  const days = new Map(stats.days.map((d) => [dayNumber(d.date), d]))
  const active = [...days.keys()]
  const peak = Math.max(1, ...stats.days.map((d) => d.count))
  const first = dayNumber(year + '-01-01')
  const last = dayNumber(year + '-12-31')
  let cursor = active.at(-1) ?? first
  let detail = false

  function open(highlight: boolean, date?: string) {
    detail = highlight || !!date
    if (date) cursor = dayNumber(date)
    if (highlight) {
      cursor = active.reduce((best, n) => (days.get(n)!.count > days.get(best)!.count ? n : best))
    }
  }

  function press(key: string) {
    if (key === 'escape') {
      if (!detail) return false
      detail = false
    }
    if (key === 'return' || key === 'enter' || key === 'space') detail = !detail
    if (key === 'left') cursor--
    if (key === 'right') cursor++
    if (key === 'up') cursor -= 7
    if (key === 'down') cursor += 7
    if (key === 'home') cursor = active[0]!
    if (key === 'end') cursor = active.at(-1)!
    if (key === '[') cursor = active.findLast((n) => n < cursor) ?? cursor
    if (key === ']') cursor = active.find((n) => n > cursor) ?? cursor
    if (key === 'pageup' || key === 'pagedown') {
      const date = new Date(cursor * 86400000)
      date.setUTCMonth(date.getUTCMonth() + (key === 'pageup' ? -1 : 1), 1)
      cursor = date.getTime() / 86400000
    }
    cursor = Math.min(last, Math.max(first, cursor))
    return true
  }

  function page(width: number): Page {
    const day = days.get(cursor)
    const date = dayString(cursor)
    const [icon, accent] = theme(detail ? 'focus' : 'calendar')
    const label = icon + (detail ? '  当日特写' : '  探索日历')
    const info = day ? day.count + ' 条 · ' + day.names.size + ' 种主命令' : '没有留存记录'
    if (detail) {
      const bars = [...(day?.names ?? [])]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([label, count]) => ({ label, count }))
      const lines = [info]
      if (day)
        lines.push(
          '◷  ' + day.first.time + ' — ' + day.last.time,
          bars.length ? '常用命令' : '没有可展示的命令名'
        )
      return {
        label,
        accent,
        page: date,
        content: panelRows({ lines, bars }, width, color, 1, accent),
        prompt: '← → 换日  [ ] 活跃日  Esc 日历'
      }
    }
    const month = date.slice(0, 7)
    const start = dayNumber(month + '-01')
    const offset = weekdayIndex(start)
    const gap = ' '.repeat(clamp(Math.floor((width - 36) / 14), 0, 6))
    const content = [
      ink([...'一二三四五六日'].map((c) => ' ' + c + '  ').join(gap), sky, color)
    ]
    for (let row = start - offset; row <= last && dayString(row) <= month + '-31'; row += 7) {
      let line = ''
      for (let n = row; n < row + 7; n++) {
        const d = dayString(n)
        const num = d.slice(-2)
        const level = Math.ceil((4 * (days.get(n)?.count ?? 0)) / peak)
        line += (n > row ? gap : '') + (!d.startsWith(month)
          ? '     '
          : n === cursor
            ? ink('[' + num + '] ', gold, color)
            : days.has(n)
              ? ink(' ' + num + '▂▄▆█'[level - 1] + ' ', [iris, sky, jade, gold][level - 1]!, color)
              : ink(' ' + num + '  ', muted, color))
      }
      content.push(line)
    }
    content.push('', ink('›  ' + info, gold, color), '▂▄▆█ 少→多   [ ] 跳转   PgUp/Dn 月')
    return { label, accent, page: date, content, prompt: '←→ 日  ↑↓ 周  Enter 详情  Esc 返回' }
  }
  return { press, page, open }
}
