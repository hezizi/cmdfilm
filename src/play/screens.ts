import type { Bar, Report } from '../render/text.ts'
import { calendarRows, gold, ink, legendText, panelRows, wrap } from '../render/terminal.ts'

import { histogram, theme, muted } from '../render/visual.ts'

type Frame = (fraction: number, cursor?: number) => string[]
export interface Screen {
  id: string
  title: string
  chapter: number
  panel: number
  offset: number
  page: number
  pages: number
  effect?: 'calendar' | 'bars'
  lines: Frame
  plot?: { size: number; peak: number }
}

const digits = [
  '███/█ █/█ █/█ █/███',
  ' █ /██ / █ / █ /███',
  '███/  █/███/█  /███',
  '███/  █/ ██/  █/███',
  '█ █/█ █/███/  █/  █',
  '███/█  /███/  █/███',
  '███/█  /███/█ █/███',
  '███/  █/  █/ █ / █ ',
  '███/█ █/███/█ █/███',
  '███/█ █/███/  █/███'
]

function axis(bars: Bar[], spacing: number) {
  const stride = spacing === 1 ? 6 : spacing === 2 ? 3 : 1
  return bars
    .map((bar, i) => (i % stride === 0 ? bar.label.slice(0, 2).padEnd(spacing * stride) : ''))
    .join('')
    .trimEnd()
}

function numerals(value: string, tone: number, color: boolean) {
  const glyphs = [...value].map((d) => digits[Number(d)]!.split('/'))
  return Array.from({ length: 5 }, (_, i) => ink(glyphs.map((g) => g[i]).join('  '), tone, color))
}

function cover(title: string, color: boolean): Screen {
  const rows = numerals(title.slice(-4), gold, color)
  return {
    id: 'cover',
    title,
    chapter: 0,
    panel: 0,
    offset: 0,
    page: 1,
    pages: 1,
    lines: () => [...rows, '', '行影 · CmdFilm', 'Every command tells a story.']
  }
}

export function layoutScreens(
  report: Report,
  cols: number,
  rows: number,
  color: boolean
): Screen[] {
  const width = Math.min(88, cols - 4)
  const height = rows - 6
  const result = [cover(report.title, color)]
  for (const [index, { id, title, panels }] of report.chapters.entries()) {
    const chapter: Screen[] = []
    const [, accent] = theme(id)
    for (const [panel, p] of panels.entries()) {
      function append(lines: Frame, offset: number, effect?: Screen['effect']) {
        chapter.push({
          id,
          title,
          chapter: index + 1,
          panel,
          offset,
          lines,
          effect,
          page: chapter.length + 1,
          pages: 0
        })
      }

      // Keep weekday rows together, even on a 40×16 screen.
      const heat = p.heat
      if (heat) {
        const map = (fraction: number) => calendarRows(heat, width, color, fraction)
        const length = map(1).length
        const legend = wrap(legendText, width)
        const note = wrap(p.note ?? '', width).map((s) => ink(s, accent, color))
        const size = length + legend.length + note.length <= height ? length : 8
        for (let offset = 0; offset < length; offset += size) {
          const suffix =
            offset + size === length && size + legend.length + note.length <= height ? note : []
          append(
            (f) => [
              ...map((offset + f * size) / length).slice(offset, offset + size),
              ...legend,
              ...suffix
            ],
            offset,
            'calendar'
          )
        }
        if (size + legend.length + note.length > height) append(() => note, length)
        continue
      }

      if (p.bars && ((id === 'hours' && panel === 0) || (id === 'calendar' && panel === 1))) {
        const bars = p.bars
        const values = bars.map((b) => b.count)
        const peak = values.indexOf(Math.max(...values))
        const spacing = Math.min(4, Math.floor(width / bars.length))
        const chartHeight = Math.min(8, height - 4)
        append(
          (fraction, cursor = peak) => {
            const current = bars[cursor]!
            const pointer = ' '.repeat(cursor * spacing) + ink('▲', gold, color)
            return [
              ink('◆  ' + p.lines[0], accent, color),
              ...histogram(values, chartHeight, spacing, color, accent, cursor, fraction),
              pointer,
              ink(axis(bars, spacing), muted, color),
              ink(current.label + ' · ' + current.count + ' 条', gold, color)
            ]
          },
          0,
          'bars'
        )
        chapter.at(-1)!.plot = { size: bars.length, peak }
        continue
      }

      const render = (f: number) => panelRows(p, width, color, f, accent)
      const final = render(1)
      if (
        p.spotlight !== undefined &&
        String(p.spotlight).length * 5 - 2 <= width &&
        final.length + 5 <= height
      ) {
        const rows = numerals(String(p.spotlight), accent, color)
        if (final.length + 6 <= height) rows.push('')
        append(() => [...rows, ...final], 0)
        continue
      }
      const pages = Math.ceil(final.length / height)
      const size = Math.ceil(final.length / pages)
      for (let offset = 0; offset < final.length; offset += size) {
        append(
          (f) => (f === 1 ? final : render(f)).slice(offset, offset + size),
          offset,
          p.bars?.length ? 'bars' : undefined
        )
      }
    }
    for (const s of chapter) s.pages = chapter.length
    result.push(...chapter)
  }
  return result
}

export function relocate(old: Screen, list: Screen[]): number {
  return Math.max(
    0,
    list.findLastIndex((s) => s.id === old.id && s.panel === old.panel && s.offset <= old.offset)
  )
}
