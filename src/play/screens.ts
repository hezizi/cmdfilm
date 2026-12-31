import { stripVTControlCharacters } from 'node:util'
import type { Bar, Report } from '../render/text.ts'
import {
  columns,
  calendarRows,
  gold,
  ink,
  legendText,
  panelRows,
  wrap
} from '../render/terminal.ts'

import {
  constellation,
  titleCard,
  rewind,
  keywordCard,
  duel,
  recast,
  credits,
  strip,
  center
} from './scenes.ts'
import { rehearsal, runtime } from './rehearsal.ts'
import { stage, viewport } from '../render/viewport.ts'
import type { Portrait } from '../report/portrait.ts'
import { histogram, numerals, theme, muted } from '../render/visual.ts'

type Frame = (fraction: number, cursor?: number, variant?: number, score?: string) => string[]
export interface Screen {
  id: string
  title: string
  chapter: number
  panel: number
  offset: number
  page: number
  pages: number
  effect?: 'calendar' | 'bars' | 'count' | 'reveal' | 'panorama' | 'roll' | 'rehearsal' | 'recast'
  // Overrides the default length of the effect, in milliseconds.
  duration?: number
  scene?: 'rehearsal' | 'recast' | 'rewind' | 'duel' | 'credits' | 'keyword' | 'bookend' | 'constellation'
  moments?: number[]
  steps?: number
  variants?: number
  lines: Frame
  plot?: { size: number; peak: number }
}

// Bars widen with the window, up to a width that still reads as a column.
export const barSpacing = (width: number, count: number) =>
  Math.min(count > 12 ? 6 : 10, Math.floor(width / count))
// Centre two-digit labels and the pointer under a wide bar.
export const inset = (spacing: number) => Math.max(0, Math.floor((spacing - 3) / 2))

export function axis(bars: Bar[], spacing: number) {
  const stride = spacing === 1 ? 6 : spacing === 2 ? 3 : 1
  return (' '.repeat(inset(spacing)) + bars
    .map((bar, i) => (i % stride === 0 ? bar.label.slice(0, 2).padEnd(spacing * stride) : ''))
    .join(''))
    .trimEnd()
}

// Keep a constant footprint while each phrase is being typed.
function reveal(lines: string[], fraction: number, accent: number, color: boolean) {
  if (fraction >= 1) return lines
  const raw = lines.map(stripVTControlCharacters)
  let remaining = Math.ceil(raw.join('').length * fraction)
  return raw.map((line) => {
    const visible = line.slice(0, Math.max(0, remaining))
    remaining -= line.length
    const space = columns(line) - columns(visible)
    return (
      visible +
      (space && remaining < 0 && visible
        ? ink('▌', accent, color) + ' '.repeat(space - 1)
        : ' '.repeat(space))
    )
  })
}

function cover(title: string, color: boolean, width: number, height: number, p?: Portrait): Screen {
  // The large year needs a wide window beside the ridge, or a tall one above it.
  const large = width >= 68 || (width < 56 && height >= 14)
  const rows = numerals(title.slice(-4), gold, color, large ? width : 24)
  return {
    id: 'cover',
    title,
    chapter: 0,
    panel: 0,
    offset: 0,
    page: 1,
    pages: 1,
    effect: p ? 'panorama' : undefined,
    lines: (f) =>
      p
        ? titleCard(p, rows, width, height, color, f)
        : [...rows, '', '行影 · CmdFilm', 'Every command tells a story.']
  }
}

export function layoutScreens(
  report: Report,
  cols: number,
  rows: number,
  color: boolean
): Screen[] {
  const { width, height } = viewport(cols, rows)
  const profile = report.portrait
  const result = [cover(report.title, color, width, height, profile)]
  for (const [index, { id, title, panels }] of (report.film ?? report.chapters).entries()) {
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

      if (profile && id === 'closing' && panel === panels.length - 1) {
        append(
          (f, _cursor, _variant, score) => credits(profile, width, height, color, f, score),
          0,
          'roll'
        )
        Object.assign(chapter.at(-1)!, { title: '尾声 · 演职表', scene: 'credits' })
        continue
      }
      const { take } = report
      if (take && id === 'focus' && panel === 0) {
        const note = p.note?.includes('并列') ? '并列全年最多' : '全年最多'
        append((f) => rehearsal(take, width, height, color, f, note), 0, 'rehearsal')
        Object.assign(chapter.at(-1)!, { scene: 'rehearsal', duration: runtime(take) })
        continue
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
          const lead = offset === 0 && size + legend.length + note.length <= height ? note : []
          append(
            (f) => [
              ...lead,
              ...map((offset + f * size) / length).slice(offset, offset + size),
              ...legend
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
        const spacing = barSpacing(width, bars.length)
        const chartHeight = Math.min(Math.max(8, Math.round(height * 0.6)), height - 4)
        append(
          (fraction, cursor = peak) => {
            const current = bars[cursor]!
            const pointer = ' '.repeat(cursor * spacing + inset(spacing)) + ink('▲', gold, color)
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

      const compact = panelRows(p, width, color, 1, accent).length
      const airy = !!p.bars?.length && compact + p.bars.length + 1 <= height * 0.7
      const render = (f: number) => panelRows(p, width, color, f, accent, airy)
      const final = render(1)
      if (
        profile &&
        (id === 'opening' || id === 'closing') &&
        panel === 0 &&
        final.length + 5 <= height
      ) {
        const w = stage(width, 58)
        const lines = panelRows(p, w, color, 1, accent)
        const edge = strip(w, color)
        if (lines.length + 5 <= height) {
          append(
            (f) => [
              edge,
              center(
                ink(
                  id === 'opening' ? '●  REC   /   01' : '■  CUT   /   ' + profile.total,
                  accent,
                  color
                ),
                w
              ),
              '',
              ...reveal(lines, f, accent, color).map((l) => center(l, w)),
              '',
              edge
            ],
            0,
            'reveal'
          )
          chapter.at(-1)!.scene = 'bookend'
          continue
        }
      }
      if (
        p.spotlight !== undefined &&
        String(p.spotlight).length * 4 - 1 <= width &&
        final.length + 5 <= height
      ) {
        const total = p.spotlight
        append(
          (f) => {
            const value = Math.floor(total * (1 - Math.pow(1 - f, 3)))
            const rows = numerals(String(value), accent, color, width, String(total).length)
            if (final.length + 6 <= height) rows.push('')
            return [
              ...rows,
              ...final.map((line) => (f < 1 ? ' '.repeat(columns(line)) : line))
            ]
          },
          0,
          'count'
        )
        continue
      }
      const pages = Math.ceil(final.length / height)
      const size = Math.ceil(final.length / pages)
      for (let offset = 0; offset < final.length; offset += size) {
        const typing =
          !p.bars?.length && ['opening', 'transition', 'focus', 'closing', 'cast'].includes(id)
        const page = final.slice(offset, offset + size)
        append(
          (f) =>
            typing
              ? reveal(page, f, accent, color)
              : f === 1
                ? page
                : render(f).slice(offset, offset + size),
          offset,
          p.bars?.length ? 'bars' : typing ? 'reveal' : undefined
        )
      }
    }
    if (profile) {
      const extra = (
        scene: Screen['scene'],
        label: string,
        effect: Screen['effect'],
        lines: Frame,
        steps?: number,
        variants?: number
      ) => {
        chapter.push({
          id,
          title: label,
          chapter: index + 1,
          panel: panels.length,
          offset: 0,
          page: chapter.length + 1,
          pages: 0,
          scene,
          effect,
          lines,
          steps,
          variants,
          moments: scene === 'rewind' ? profile.moments : undefined
        })
      }
      if (id === 'overview')
        extra('keyword', '全景 · 年度关键词', 'panorama', (f) =>
          keywordCard(profile, width, height, color, f)
        )
      if (id === 'calendar')
        extra(
          'rewind',
          '光阴 · 时间回溯',
          undefined,
          (_f, i = 0) => rewind(profile, i, width, color),
          profile.days.length
        )
      if (id === 'ai' && profile.partners.some((t) => t.days.filter(Boolean).length > 1))
        extra('constellation', '幕间 · 相伴星图', 'calendar', (f) =>
          constellation(profile, width, height, color, f)
        )
      if (id === 'transition')
        extra('recast', title, 'recast', (f) => recast(profile, width, height, color, f))
      if (id === 'cast' && profile.pairs.length)
        extra(
          'duel',
          '群像 · 命令对决',
          'bars',
          (f, i = 0, v = 0) => duel(profile, v, i, width, color, f),
          13,
          profile.pairs.length
        )
    }
    for (const s of chapter) s.pages = chapter.length
    result.push(...chapter)
  }
  return result
}

export function relocate(old: Screen, list: Screen[]): number {
  return Math.max(
    0,
    list.findLastIndex(
      (s) =>
        s.id === old.id &&
        (s.panel < old.panel || (s.panel === old.panel && s.offset <= old.offset))
    )
  )
}
