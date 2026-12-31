import { stripVTControlCharacters } from 'node:util'
import { dayNumber, dayString, weekdayIndex } from '../stats/calendar.ts'
import type { Heat, Panel, Report } from './text.ts'

import { gold, ink, sky, theme } from './visual.ts'
export { gold, ink, jade } from './visual.ts'
export const legendText = '░▒▓█ 少到多  · 空  × 范围外  + 未来'
// Our alphabet is fixed: CJK copy, ASCII names, and narrow box/block characters.
export function columns(text: string) {
  let result = 0
  for (const c of stripVTControlCharacters(text))
    result += /[\u3000-\u9fff\uff01-\uff60]/.test(c) ? 2 : 1
  return result
}

// A tidy wrap never starts a line with closing punctuation.
export function wrap(text: string, width: number, tidy = false) {
  const rows: string[] = []
  let line = ''
  const parts = tidy
    ? /(?:[a-zA-Z0-9%:.,/-]+|.)[，。：]*/gu
    : /[a-zA-Z0-9%:.,/-]+|./gu
  for (const part of text.match(parts) ?? []) {
    if (line && columns(line) + columns(part) > width) {
      rows.push(line.trimEnd())
      line = ''
    }
    line += part
  }
  if (line) rows.push(line)
  return rows
}

export function calendarRows(heat: Heat, width: number, color: boolean, fraction = 1) {
  const start = dayNumber(heat.year + '-01-01')
  const finish = dayNumber(heat.year + '-12-31')
  const begin = start - weekdayIndex(start)
  const weeks = Math.ceil((finish - begin + 1) / 7)
  const values = new Map(heat.days.map((d) => [d.date, d.count]))
  const max = Math.max(1, ...values.values())
  const rows: string[] = []
  // Static pages stop at 88 columns, so only a wide film doubles its days.
  const size = width >= weeks * 2 + 4 ? 2 : 1
  const span = width >= weeks + 4 ? weeks : Math.min(27, Math.max(1, width - 4))
  for (let offset = 0; offset < weeks; offset += span) {
    const count = Math.min(span, weeks - offset)
    const labels = Array<string>(count * size).fill(' ')
    const lines = Array<string>(7).fill('')
    for (let w = 0; w < count; w++) {
      for (let d = 0; d < 7; d++) {
        const n = begin + (w + offset) * 7 + d
        if (n < start || n > finish) {
          lines[d] += ' '.repeat(size)
          continue
        }
        const date = dayString(n)
        if (date.endsWith('-01')) {
          const index = Math.min(count * size - 2, w * size)
          labels[index] = date[5]!
          labels[index + 1] = date[6]!
        }
        const total = values.get(date) ?? 0
        const level = Math.min(3, Math.ceil((total * 4) / max) - 1)
        const inactive = date > heat.today ? '+' : date < heat.from || date > heat.to ? '×' : '·'
        const cell =
          offset + w >= fraction * weeks
            ? ' '.repeat(size)
            : total
              ? ink('░▒▓█'[level]!.repeat(size), [137, 173, 215, 222][level]!, color)
              : ink(inactive.padEnd(size), 243, color)
        lines[d] += cell
      }
    }
    rows.push('    ' + labels.join(''), ...lines.map((s, i) => '一二三四五六日'[i] + '  ' + s))
  }
  return rows
}

export function panelRows(
  panel: Panel,
  width: number,
  color: boolean,
  fraction = 1,
  accent = gold,
  // Leave a line between bars where a tall film has room for it.
  airy = false
) {
  const rows = [
    ...wrap(panel.headline ?? '', width, true).map((l) => ink(l, accent, color)),
    ...panel.lines.flatMap((line) => wrap(line, width))
  ]
  if (panel.heat) {
    rows.push(...calendarRows(panel.heat, width, color, fraction))
    rows.push(...wrap(legendText, width))
  }
  if (panel.bars?.length) {
    const bars = panel.bars
    const max = bars.reduce((n, b) => Math.max(b.count, n), 1)
    const names = Math.max(...bars.map((b) => columns(b.label)))
    const counts = Math.max(...bars.map((b) => String(b.count).length))
    const details = Math.max(...bars.map((b) => columns(b.detail ?? '')))
    const gaps = details ? 7 : 5
    const track = Math.min(
      width > 88 ? Math.round(width * 0.5) : 36,
      width - names - counts - details - columns(panel.unit ?? '条') - gaps
    )
    for (const [i, b] of bars.entries()) {
      if (airy) rows.push(...(i || rows.length ? [''] : []))
      const value = String(b.count).padStart(counts) + ' ' + (panel.unit ?? '条')
      const right = value + (details ? '  ' + (b.detail ?? '').padStart(details) : '')
      if (track < 3) {
        rows.push(...wrap(b.label + '  ' + right, width))
        continue
      }
      const filled = Math.ceil((b.count / max) * track * fraction)
      const bar =
        ink((b.count === max ? '█' : '▓').repeat(filled), b.count === max ? accent : sky, color) +
        ' '.repeat(track - filled)
      rows.push(b.label + ' '.repeat(names - columns(b.label)) + '  ' + bar + '  ' + right)
    }
  }
  if (airy && panel.note) rows.push('')
  if (panel.note) rows.push(...wrap(panel.note, width).map((l) => ink(l, accent, color)))
  return rows
}

export function renderTerminal(report: Report, columnsAvailable: number, color: boolean) {
  const width = Math.max(16, Math.min(88, columnsAvailable - 4))
  const rows = wrap(report.title, width).map((s) => ink(s, gold, color))
  for (const c of report.chapters) {
    const [icon, accent] = theme(c.id)
    if (c.title) {
      rows.push(
        '',
        ink('─'.repeat(width), 240, color),
        ...wrap(icon + '  ' + c.title, width).map((s) => ink(s, accent, color))
      )
    }
    for (const panel of c.panels) rows.push('', ...panelRows(panel, width, color, 1, accent))
  }
  return rows.map((l) => (l ? '  ' + l : '')).join('\n') + '\n'
}
