import { columns, panelRows } from '../render/terminal.ts'
import { gold, histogram, ink, invert, jade, muted, numerals, partnerTone } from '../render/visual.ts'
import { clamp } from '../render/viewport.ts'
import { percent, type Summary } from '../stats/aggregate.ts'
import { pad } from '../stats/calendar.ts'
import { axis, barSpacing } from './screens.ts'
import { windowed } from './studio/ui.ts'

type Modes = Summary['ai']['modes']

export function modeBars({ interactive, resume, task, review }: Modes) {
  return ['交互', '恢复', '单次', '审查'].map((label, i) => ({
    label,
    count: [interactive, resume, task, review][i]!
  }))
}

const fill = (text: string, width: number) =>
  text + ' '.repeat(Math.max(0, width - columns(text)))

// Split the width by share. Even the smallest partner keeps one column.
export function ribbon(counts: number[], width: number) {
  const total = counts.reduce((a, b) => a + b, 0)
  const sizes = counts.map((n) => Math.max(1, Math.floor((n / total) * width)))
  const largest = counts.indexOf(Math.max(...counts))
  sizes[largest]! += width - sizes.reduce((a, b) => a + b, 0)
  return sizes
}

function headline(count: number, rest: string[], tone: number, width: number, height: number, color: boolean) {
  const text = ['次调用', ...rest].join(' · ')
  if (height < 10) return [ink(String(count), tone, color) + ' ' + text]
  // Passing a small width selects the compact digits.
  const size = height >= 20 ? width : Math.min(width, String(count).length * 4)
  return [...numerals(String(count), tone, color, size), text]
}

export function partnerPanel(data: Summary, index: number, width: number, height: number, color: boolean) {
  const tool = data.ai.tools[index]!
  const tone = partnerTone(index)
  const gap = height >= 14 ? [''] : []
  const head = headline(
    tool.count,
    [...(tool.days ? [tool.days + ' 天'] : []), '占 ' + percent(tool.count, data.ai.total)],
    tone,
    width,
    height,
    color
  )
  // Keep each mode with its count, borrowing a chart row when needed.
  const foot: string[] = []
  for (const { label, count } of modeBars(tool.modes)) {
    if (!count) continue
    const item = label + ' ' + count
    const last = foot.at(-1)
    const line = last ? last + ' · ' + item : item
    if (last && columns(line) <= width) foot[foot.length - 1] = line
    else foot.push(item)
  }
  if (tool.first) foot.push(ink(tool.first + ' → ' + tool.last, muted, color))
  if (!tool.months.size) return [...head, ...gap, ...foot]
  const months = Array.from({ length: 12 }, (_, i) => ({
    label: pad(i + 1),
    count: tool.months.get(data.year + '-' + pad(i + 1)) ?? 0
  }))
  const spacing = Math.min(6, barSpacing(width + 1, 12))
  const size = clamp(height - head.length - foot.length - gap.length * 2 - 2, 1, 8)
  return [
    ...head,
    ...gap,
    ink('▦  ' + data.year + ' 月活跃天数', tone, color),
    ...histogram(months.map((m) => m.count), size, spacing, color, tone),
    ink(axis(months, spacing), muted, color),
    ...gap,
    ...foot
  ]
}

function overview(data: Summary, width: number, height: number, color: boolean) {
  const { ai } = data
  const gap = height >= 14 ? [''] : []
  const leaders = ai.leaders.slice(0, 2).join(' / ')
  const label = columns('相伴最多  ' + leaders) <= width ? '相伴最多  ' : '最多  '
  return [
    ...headline(ai.total, ai.days ? [ai.days + ' 个相伴日'] : [], jade, width, height, color),
    ...gap,
    ...panelRows({ lines: ['调用方式'], bars: modeBars(ai.modes), unit: '次' }, width, color, 1, jade),
    ...gap,
    ...(ai.days ? [ink(label + leaders, gold, color)] : []),
    ...(ai.multi ? [ai.multi + ' 天有多位搭档同场'] : [])
  ]
}

// A list on the left, and whoever is selected on the right.
export function partnersPage(
  data: Summary,
  selected: number,
  width: number,
  height: number,
  color: boolean
) {
  const { ai } = data
  const wide = width >= 70
  const block = Math.min(130, width)
  // The list is ordered by days, so days are what it has to show.
  const value = (t: { days: number; count: number }) => (ai.days ? t.days : t.count)
  const unit = ai.days ? ' 天' : ' 次'

  const summary = wide
    ? [ai.total + ' 次调用', ...(ai.days ? [ai.days + ' 个相伴日'] : []), ai.tools.length + ' 位搭档']
    : [ai.total + ' 次', ...(ai.days ? [ai.days + ' 天'] : []), ai.tools.length + ' 位搭档']
  const left = summary.join(' · ')
  const first = ai.firstCall ? '最早 ' + ai.firstCall.date + ' · ' + ai.firstCall.name : '没有时间戳'
  const space = block - columns(left + first)
  const header = space >= 2 ? left + ' '.repeat(space) + ink(first, muted, color) : left
  const band = ribbon(ai.tools.map((t) => t.count), block)
    .map((n, i) => {
      const lit = !selected || selected === i + 1
      // Without color, neighbours need different textures.
      return ink((color ? '█' : '█▓▒░'[i % 4]!).repeat(n), lit ? partnerTone(i) : 239, color)
    })
    .join('')

  const span = wide ? clamp(Math.round(block * 0.42), 36, 54) : block
  const entries = [
    { name: '全部调用统计', value: ai.days || ai.total, tone: jade },
    ...ai.tools.map((t, i) => ({ name: t.name, value: value(t), tone: partnerTone(i) }))
  ]
  const digits = Math.max(...entries.map((e) => String(e.value).length))
  const track = Math.max(4, span - 23 - digits)
  const most = Math.max(1, ...ai.tools.map(value))
  const entry = (e: (typeof entries)[number], i: number) => {
    const active = i === selected
    // The first row is the total. It has no bar to compare.
    const bar = i ? '━'.repeat(Math.max(1, Math.round((e.value / most) * track))) : ''
    const lead = (active && !color ? '›' : ' ') + ' '
    const icon = i ? '●' : '✦'
    const name = fill(e.name, 13)
    const amount = String(e.value).padStart(digits) + unit
    if (active) return invert(fill(lead + icon + '  ' + name + fill(bar, track) + ' ' + amount, span), e.tone, color)
    return fill(
      lead + ink(icon, e.tone, color) + '  ' + name + ink(fill(bar, track), e.tone, color) + ' ' + amount,
      span
    )
  }

  const gap = height >= 13 ? [''] : []
  const room = height - 2 - gap.length
  if (!wide) {
    const size = Math.min(entries.length, room - 1 - gap.length)
    const tool = ai.tools[selected - 1]
    const note = tool
      ? tool.count + ' 次 · 占 ' + percent(tool.count, ai.total) + (tool.last ? ' · 最近 ' + tool.last.slice(5) : '')
      : ai.multi
        ? ai.multi + ' 天有多位搭档同场'
        : 'Enter 查看调用方式'
    const list = windowed(entries, selected, size, entry)
    return [header, band, ...gap, ...list, ...gap, ink(note, entries[selected]!.tone, color)].map(
      (r) => fill(r, block)
    )
  }
  const airy = entries.length * 2 - 1 <= room
  const list = windowed(entries, selected, Math.min(entries.length, room), entry).flatMap((r, i) =>
    airy && i ? [' '.repeat(span), r] : [r]
  )
  const body = Math.min(room, Math.max(list.length, 20))
  const side = block - span - 3
  const panel = selected
    ? partnerPanel(data, selected - 1, side, body, color)
    : overview(data, side, body, color)
  const divider = ' ' + ink('│', muted, color) + ' '
  const rows = Array.from(
    { length: body },
    (_, i) => (list[i] ?? ' '.repeat(span)) + divider + (panel[i] ?? '')
  )
  return [header, band, ...gap, ...rows].map((r) => fill(r, block))
}
