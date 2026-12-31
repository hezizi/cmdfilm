import type { Portrait } from '../report/portrait.ts'
import { columns, wrap } from '../render/terminal.ts'
import { coral, gold, ink, iris, jade, muted, partnerTone, sky } from '../render/visual.ts'
import { pad } from '../stats/calendar.ts'
import { clamp, pictureHeight, stage } from '../render/viewport.ts'

export function center(text: string, width: number) {
  return ' '.repeat(Math.max(0, Math.floor((width - columns(text)) / 2))) + text
}

export function strip(width: number, color: boolean) {
  return ink('▪  '.repeat(Math.floor(width / 3)).trimEnd(), muted, color)
}

// Label the months only where the picture keeps enough height.
function landscape(p: Portrait, width: number, height: number, color: boolean, f: number) {
  return height >= 7
    ? [...skyline(p.months, width, height - 1, color, f), monthAxis(width, color)]
    : skyline(p.months, width, height, color, f)
}

export function titleCard(
  p: Portrait,
  year: string[],
  width: number,
  height: number,
  color: boolean,
  f: number
) {
  const label = ink('行影  /  ' + p.year + '    ' + p.days.length + ' 个活跃日', gold, color)
  const tag = 'Every command tells a story.'
  if (width >= 56) {
    const side = Math.max(...year.map(columns)) >= 30 ? 35 : 27
    const art = landscape(p, width - side, pictureHeight(width - side, 12, height - 3), color, f)
    const left = [...year, '', ink('> CMDFILM_', jade, color)]
    const top = Math.floor((art.length - left.length) / 2)
    return [
      ...art.map((r, i) => {
        const l = left[i - top] ?? ''
        return l + ' '.repeat(side - columns(l)) + r
      }),
      '',
      label,
      ink(tag, muted, color)
    ]
  }
  return [
    ...year,
    '',
    ...landscape(p, width, pictureHeight(width, 8, height - year.length - 3), color, f),
    label,
    ink(tag, muted, color)
  ]
}

export function rewind(p: Portrait, i: number, width: number, color: boolean) {
  const d = p.days[i]!
  const w = stage(width - 4, 54)
  const x = Math.round((i / Math.max(1, p.days.length - 1)) * (w - 1))
  const track = Array.from({ length: w }, (_, k) =>
    k === x ? ink('◆', gold, color) : ink(k < x ? '━' : '─', k < x ? sky : muted, color)
  ).join('')
  const title = p.highlights.find((h) => h.index === i)?.title ?? '活跃日'
  return [
    ink('◀◀  ' + title + '   ' + (i + 1) + ' / ' + p.days.length, sky, color),
    '',
    track,
    '',
    ink(d.date, gold, color) + '   ' + d.count + ' 条',
    d.first === d.last ? d.first : d.first + ' ─── ' + d.last,
    ...wrap(d.top.length ? d.top.join('  ·  ') : '无可展示的命令名', width).map((l) =>
      ink(l, jade, color)
    )
  ]
}

export function duel(
  p: Portrait,
  pairIndex: number,
  month: number,
  width: number,
  color: boolean,
  f: number
) {
  const { left, right, joint } = p.pairs[pairIndex]!
  const a = left.counts[month]!,
    b = right.counts[month]!
  const half = Math.floor((stage(width, 61) - 3) / 2)
  const heading = (l: string, r: string) =>
    ' '.repeat(half - columns(l)) + l + ink(' │ ', muted, color) + r
  const bar = (count: number, tone: number, left: boolean) => {
    const size = Math.ceil((count / Math.max(a, b, 1)) * half * f)
    const chunk = ink('█'.repeat(size), tone, color)
    const rest = ink('·'.repeat(half - size), muted, color)
    return left ? rest + chunk : chunk + rest
  }
  const label = month ? pad(month) + ' 月' : '全年'
  return [
    center(
      ink(
        label +
          '   /   ' +
          (a + b === 0
            ? '没有记录'
            : a === b
              ? '平手'
              : (a > b ? left.name : right.name) + ' 领先'),
        gold,
        color
      ),
      half * 2 + 3
    ),
    '',
    heading(ink(left.name, sky, color), ink(right.name, coral, color)),
    bar(a, sky, true) + ' │ ' + bar(b, coral, false),
    heading(a + ' 条', b + ' 条'),
    '',
    center('全年同日出现 ' + joint + ' 天', half * 2 + 3)
  ]
}

export function credits(
  p: Portrait,
  width: number,
  height: number,
  color: boolean,
  f: number,
  score?: string
) {
  const w = stage(width, 52, 0.7)
  const roles = [
    ['命令', p.total + ' 条'],
    ['活跃', p.days.length + ' 天'],
    ['最长连续', p.run + ' 天'],
    ...(p.lead ? [['常用命令', p.lead]] : []),
    ...(p.aiDays ? [['AI 搭档', p.aiDays + ' 天']] : []),
    ...(score ? [['猜中', score]] : [])
  ]
  const rows = roles.map(
    ([name, value]) =>
      ink(name!, sky, color) +
      ' ' +
      ink('·'.repeat(w - columns(name! + value!) - 2), muted, color) +
      ' ' +
      value
  )
  const header = ink('✦  年度关键词  /  ' + p.word, gold, color)
  const footer = ink(p.current ? 'TO BE CONTINUED.' : 'FIN.', jade, color)
  const story = wrap(p.reason, w)
  const extra = height - rows.length - story.length - 2
  const art = extra >= 5 ? landscape(p, w, pictureHeight(w, 9, extra), color, f) : []
  const content = [
    ...art,
    center(header, w),
    ...story.map((l) => center(l, w)),
    ...(extra > art.length ? [''] : []),
    ...rows,
    center(footer, w)
  ]
  const offset = Math.round((1 - f) ** 2 * content.length)
  return [
    ...Array<string>(offset).fill(' '.repeat(w)),
    ...content.slice(0, content.length - offset)
  ]
}

export function keywordCard(p: Portrait, width: number, height: number, color: boolean, f: number) {
  const w = stage(width, 56, 0.85)
  const lines = wrap(p.reason, w)
  return [
    ...landscape(p, w, pictureHeight(w, 11, height - lines.length - 3), color, f),
    '',
    center(ink('✦   ' + p.word + '   ✦', gold, color), w),
    ...lines.map((l) => center(l, w))
  ]
}

function runningTime(total: number) {
  const hours = Math.floor(total / 3600),
    minutes = Math.floor(total / 60) % 60,
    seconds = total % 60
  return [
    hours && hours + ' 小时',
    minutes && minutes + ' 分',
    seconds && seconds + ' 秒'
  ]
    .filter(Boolean)
    .join(' ')
}

export function egg(p: Portrait, width: number, color: boolean) {
  const d = p.days[p.busiest]!
  const tied = p.highlights.some((h) => h.index === p.busiest && h.title.startsWith('并列'))
  const [setup, punchline] =
    p.total === 1
      ? ['这一年只有一条命令。', '这一帧，既是开场，也是片尾。']
      : p.first && p.first === p.last
        ? ['第一条和最后一条都是 ' + p.first, `中间隔着 ${p.total - 2} 条命令`]
        : ['如果每条命令是 1 秒，这一年就是一部', runningTime(p.total) + '的电影']
  return [
    strip(width, color),
    '',
    ...wrap(setup, width, true).map((l) => center(l, width)),
    ...wrap(punchline, width, true).map((l) => center(ink(l, gold, color), width)),
    '',
    center(
      ink(`${tied ? '并列最忙' : '最忙的一天'}   ${d.date} · ${d.count} 条`, jade, color),
      width
    ),
    '',
    strip(width, color)
  ]
}

// Twelve months after a name. Both the gaps and the bars absorb extra width.
function monthColumns(width: number) {
  const step = width < 52 ? 2 : clamp(Math.floor((stage(width, 52) - 14) / 12), 3, 10)
  const size = Math.max(2, step - 2)
  const place = (text: string) => ' '.repeat(size - Math.ceil((size + text.length) / 2) + (size === 2 && text.length === 1 ? 1 : 0)) + text
  return {
    offset: width < 52 ? 12 : 14,
    gap: ' '.repeat(step - size),
    label: (text: string) => place(text).padEnd(size),
    bar: (char: string) => (size === 2 ? ' ' + char : char.repeat(size)),
    empty: ' '.repeat(size)
  }
}

export function constellation(
  p: Portrait,
  width: number,
  height: number,
  color: boolean,
  f: number
) {
  const { gap, offset, label, bar, empty } = monthColumns(width)
  const lines = [
    ink(
      ' '.repeat(offset) + Array.from({ length: 12 }, (_, i) => label(pad(i + 1))).join(gap),
      muted,
      color
    )
  ]
  const max = Math.max(1, ...p.partners.flatMap((t) => t.days))
  // Partners are ranked by days. The smallest window has room for the first seven.
  const cast = p.partners.slice(0, height - 3)
  // One empty line keeps neighbouring bars apart.
  const airy = cast.length * 2 + 4 <= height
  for (const [i, t] of cast.entries()) {
    const tone = partnerTone(i)
    const cells = t.days.map((n, m) =>
      m >= Math.ceil(f * 12)
        ? empty
        : n === 0
          ? ink(label('·'), muted, color)
          : ink(bar('▂▄▆█'[Math.ceil((4 * n) / max) - 1]!), tone, color)
    )
    if (i && airy) lines.push('')
    lines.push(ink(t.name.padEnd(offset), tone, color) + cells.join(gap))
  }
  const blank = lines.length + 4 <= height ? [''] : []
  return [
    ink(
      '✦  各月相伴天数' + (cast.length < p.partners.length ? ' · 前 ' + cast.length + ' 位' : ''),
      jade,
      color
    ),
    ...blank,
    ...lines,
    ...blank,
    ink('▂▄▆█  少 → 多    ·  无记录', muted, color)
  ]
}

// The old lead dims month by month while its successor lights up.
export function recast(p: Portrait, width: number, height: number, color: boolean, f: number) {
  const { gap, offset, label, bar, empty } = monthColumns(width)
  const shown = Math.ceil(f * 12)
  const done = f >= 1
  const months = Array.from({ length: 12 }, (_, i) => label(pad(i + 1))).join(gap)
  const w = offset + months.length
  const pairs = p.handovers.length
  // Taller windows get taller bars. Titles and facts take two rows per pair.
  const tall = clamp(Math.floor((height - 1 - pairs * 3) / (pairs * 2)), 1, 5)
  const blank = 1 + pairs * (3 + tall * 2) <= height ? [''] : []
  const scenes = p.handovers.flatMap(({ from, to, month }) => {
    const max = Math.max(...from.months, ...to.months)
    const rows = (t: typeof from, lit: (m: number) => boolean, tone: number) =>
      Array.from({ length: tall }, (_, y) => {
        const base = y === tall - 1
        const cells = t.months.map((n, m) => {
          if (m >= shown) return empty
          const units = Math.ceil((n / max) * tall * 8) - (tall - 1 - y) * 8
          if (units <= 0) return base ? ink(label('·'), muted, color) : empty
          return ink(bar('▁▂▃▄▅▆▇█'[Math.min(8, units) - 1]!), lit(m) ? tone : muted, color)
        })
        const name = (base ? t.name : '').padEnd(offset)
        return ink(name, lit(shown - 1) ? tone : muted, color) + cells.join(gap)
      })
    const title = `${month + 1} 月换角：${from.name} → ${to.name}`
    const facts =
      `${month} 月 ${from.months[month - 1]}:${to.months[month - 1]}` +
      ` → ${month + 1} 月 ${from.months[month]}:${to.months[month]}`
    return [
      done ? ink(title, gold, color) : '',
      ...rows(from, (m) => m < month, sky),
      ...rows(to, (m) => m >= month, gold),
      done ? ink(' '.repeat(offset) + facts, muted, color) : '',
      ...blank
    ]
  })
  return [ink(' '.repeat(offset) + months, muted, color), ...scenes].map((r) => r + ' '.repeat(Math.max(0, w - columns(r))))
}

// The home page landscape. Its ridge is the monthly volume, from January on the left.
export function skyline(
  months: number[],
  width: number,
  height: number,
  color: boolean,
  f: number
) {
  const horizon = height - (height >= 8 ? 2 : 1)
  const max = Math.max(1, ...months)
  const step = width / 12
  // Each month rises in turn. January is done well before December starts.
  const level = months.map((n, m) => {
    const rise = Math.min(1, Math.max(0, f * 2 - m / 11))
    return (n / max) * (1 - (1 - rise) ** 2)
  })
  const ridge = Array.from({ length: width }, (_, x) => {
    const t = Math.min(11, Math.max(0, (x + 0.5) / step - 0.5))
    const left = Math.floor(t)
    const a = level[left]!,
      b = level[Math.min(11, left + 1)]!
    const ease = (1 - Math.cos((t - left) * Math.PI)) / 2
    return Math.round((a + (b - a) * ease) * horizon * 0.72 * 8)
  })
  const mid = width * 0.62
  const radius = Math.max(1.6, horizon * 0.42)
  const rise = 1 - (1 - f) ** 2
  const middle = horizon - rise * (horizon - radius) - 0.5
  const tones = [222, 215, 209, 203]
  // Fade towards the water, so the mountain stays behind the menu.
  const slope = [iris, 104, 62, 61, 60]
  const peak = horizon * 0.28
  return Array.from({ length: height }, (_, y) => {
    let row = ''
    for (let x = 0; x < width; x++) {
      if (y >= horizon) {
        const wave = Math.sin(x * 0.8 + y * 4) + Math.sin(x * 0.23 + y * 7)
        const light = Math.abs(x - mid) / 2 < radius + wave * 1.2
        row += light
          ? ink(wave > 0 ? '━' : '─', y === horizon ? gold : coral, color)
          : ink(wave > 1 ? '╌' : ' ', iris, color)
        continue
      }
      const units = ridge[x]! - (horizon - 1 - y) * 8
      const distance = Math.hypot((x + 0.5 - mid) / 2, y - middle)
      const sun = distance <= radius
      const glow = tones[Math.min(3, Math.floor((y / horizon) * 4))]!
      if (units > 0) {
        const cell = '▁▂▃▄▅▆▇█'[Math.min(8, units) - 1]!
        const depth = Math.max(0, y - peak) / (horizon - peak)
        const tone = slope[Math.min(4, Math.floor(depth * 5))]!
        // Let the sun shine through above a partly filled cell.
        row +=
          color && sun && units < 8 ? `\x1b[48;5;${glow}m` + ink(cell, tone, true) : ink(cell, tone, color)
      } else if (sun) row += ink(color ? '█' : '░', glow, color)
      else {
        const star = (x * 37 + y * 73 + x * y * 3 + 23) % 149
        row += star < 2 && y < horizon * 0.6 && distance > radius + 2 ? ink(star ? '·' : '✦', sky, color) : ' '
      }
    }
    return row
  })
}

// Month labels centred under the same positions the ridge uses.
export function monthAxis(width: number, color: boolean) {
  const cells = Array<string>(width).fill(' ')
  for (let m = 0; m < 12; m++) {
    if (width < 48 && m % 3 && m !== 11) continue
    const x = Math.floor(((m + 0.5) * width) / 12) - 1
    cells.splice(x, 2, ...pad(m + 1))
  }
  return ink(cells.join(''), muted, color)
}
