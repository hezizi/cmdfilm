import type { Report } from '../render/text.ts'
import { calendarRows, gold, ink, jade, legendText, panelRows, wrap } from '../render/terminal.ts'

type Frame = (fraction: number) => string[]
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

function cover(title: string, color: boolean): Screen {
  const year = [...title.slice(-4)].map((d) => digits[Number(d)]!.split('/'))
  const rows = Array.from({ length: 5 }, (_, i) =>
    ink(year.map((g) => g[i]).join('  '), gold, color)
  )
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
    const accent = id === 'ai' ? jade : gold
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

      const render = (f: number) => panelRows(p, width, color, f, accent)
      const final = render(1)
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
