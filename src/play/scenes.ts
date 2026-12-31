import type { Portrait } from '../report/portrait.ts'
import { columns, wrap } from '../render/terminal.ts'
import { coral, gold, ink, iris, jade, muted, sky } from '../render/visual.ts'
import { pad } from '../stats/calendar.ts'

export function center(text: string, width: number) {
  return ' '.repeat(Math.max(0, Math.floor((width - columns(text)) / 2))) + text
}

export function strip(width: number, color: boolean) {
  return ink('▪  '.repeat(Math.floor(width / 3)).trimEnd(), muted, color)
}

// Render the same sunset motif as the souvenir, with an animated lake reflection.
export function sunset(width: number, height: number, color: boolean, phase = 1) {
  const horizon = Math.floor(height * 0.68)
  const mid = Math.floor(width * 0.6)
  const radius = Math.floor(horizon * 0.82)
  const tones = [222, 215, 209, 203, 175]
  return Array.from({ length: height }, (_, y) => {
    let row = ''
    for (let x = 0; x < width; x++) {
      const dx = (x - mid) / 2
      const dy = y - horizon + radius * 0.2 - (1 - phase) * radius
      const star = (x * 37 + y * 73 + x * y * 3 + 23) % 113
      const hill = Math.sin(x * 0.21) * height * 0.09 + Math.cos(x * 0.44) * 0.5
      const ridge = horizon - 0.7 - ((Math.abs(x - mid) * height) / width) * 0.49 + hill
      if (y >= horizon) {
        const wave = Math.sin(x * 0.8 + y * 4 + phase * 10) + Math.sin(x * 0.23 + y * 7)
        const light = Math.abs(dx) < radius * (1 - (y - horizon) / height) + wave * 1.2
        row += ink(
          light ? (wave > 0 ? '━' : '─') : wave > 1 ? '╌' : ' ',
          light ? (y === horizon ? gold : coral) : iris,
          color
        )
      } else if (y >= ridge) row += ink(y > ridge + 0.8 ? '█' : '▄', x < mid ? 63 : iris, color)
      else if (dx * dx + dy * dy <= radius * radius)
        row += ink(y >= horizon - 2 ? '▀' : '█', tones[Math.floor((y / horizon) * 5)]!, color)
      else row += star < 3 ? ink(star === 0 ? '✦' : '·', sky, color) : ' '
    }
    return row
  })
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
    const art = sunset(width - 27, Math.min(11, height - 2), color, f)
    const left = [...year, '', ink('> CMDFILM_', jade, color)]
    const top = Math.floor((art.length - left.length) / 2)
    return [
      ...art.map((r, i) => {
        const l = left[i - top] ?? ''
        return l + ' '.repeat(27 - columns(l)) + r
      }),
      label,
      ink(tag, muted, color)
    ]
  }
  return [
    ...year,
    ...sunset(width, Math.min(6, height - 7), color, f),
    label,
    ink(tag, muted, color)
  ]
}

export function rewind(p: Portrait, i: number, width: number, color: boolean) {
  const d = p.days[i]!
  const w = Math.min(54, width - 4)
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
  const half = Math.floor((Math.min(width, 61) - 3) / 2)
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
  const w = Math.min(width, 52)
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
  const art = extra >= 5 ? sunset(w, Math.min(extra, 8), color, f) : []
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
  const w = Math.min(56, width)
  const lines = wrap(p.reason, w)
  return [
    ...sunset(w, Math.min(10, height - lines.length - 3), color, f),
    '',
    center(ink('✦   ' + p.word + '   ✦', gold, color), w),
    ...lines.map((l) => center(l, w))
  ]
}

export function egg(p: Portrait, width: number, color: boolean) {
  const same = p.first && p.first === p.last && p.total > 1
  const d = p.days[p.busiest]!
  const message = same
    ? '首尾两次 ' + p.first + '，中间隔着 ' + (p.total - 2) + ' 条命令。'
    : p.total === 1
      ? '这一帧，既是开场，也是片尾。'
      : `片长   ${Math.floor(p.total / 60)} 分 ${p.total % 60} 秒`
  return [
    strip(width, color),
    '',
    center(
      ink(same ? '$ ' + p.first + '   ↻   $ ' + p.last : '▶  1 条命令 / 秒', gold, color),
      width
    ),
    '',
    ...wrap(message, width).map((l) => center(l, width)),
    '',
    center(ink('特别鸣谢   ' + d.date, jade, color), width),
    strip(width, color)
  ]
}

export function constellation(
  p: Portrait,
  width: number,
  height: number,
  color: boolean,
  f: number
) {
  const gap = width >= 52 ? ' ' : ''
  const offset = width >= 52 ? 14 : 12
  const lines = [
    ink(
      ' '.repeat(offset) + Array.from({ length: 12 }, (_, i) => pad(i + 1)).join(gap),
      muted,
      color
    )
  ]
  const max = Math.max(1, ...p.partners.flatMap((t) => t.days))
  // Partners are ranked by days. The smallest window has room for the first seven.
  const cast = p.partners.slice(0, height - 3)
  for (const [i, t] of cast.entries()) {
    const tone = [jade, sky, coral, iris, gold][i % 5]!
    const cells = t.days.map((n, m) =>
      m >= Math.ceil(f * 12)
        ? '  '
        : n === 0
          ? ink(' ·', muted, color)
          : ink(' ' + '▂▄▆█'[Math.ceil((4 * n) / max) - 1]!, tone, color)
    )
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
  const gap = width >= 52 ? ' ' : ''
  const offset = width >= 52 ? 14 : 12
  const shown = Math.ceil(f * 12)
  const done = f >= 1
  const w = offset + 24 + gap.length * 11
  const months = Array.from({ length: 12 }, (_, i) => pad(i + 1)).join(gap)
  const blank = p.handovers.length * 5 + 1 <= height ? [''] : []
  const scenes = p.handovers.flatMap(({ from, to, month }) => {
    const max = Math.max(...from.months, ...to.months)
    const row = (t: typeof from, lit: (m: number) => boolean, tone: number) => {
      const cells = t.months.map((n, m) =>
        m >= shown
          ? '  '
          : ink(' ' + (n ? '▁▂▃▄▅▆▇█'[Math.ceil((8 * n) / max) - 1]! : '·'), n && lit(m) ? tone : muted, color)
      )
      return ink(t.name.padEnd(offset), lit(shown - 1) ? tone : muted, color) + cells.join(gap)
    }
    const title = `${month + 1} 月换角：${from.name} → ${to.name}`
    const facts =
      `${month} 月 ${from.months[month - 1]}:${to.months[month - 1]}` +
      ` → ${month + 1} 月 ${from.months[month]}:${to.months[month]}`
    return [
      done ? ink(title, gold, color) : '',
      row(from, (m) => m < month, sky),
      row(to, (m) => m >= month, gold),
      done ? ink(' '.repeat(offset) + facts, muted, color) : '',
      ...blank
    ]
  })
  const rows = [ink(' '.repeat(offset) + months, muted, color), ...scenes]
  return rows.map((r) => r + ' '.repeat(Math.max(0, w - columns(r))))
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
