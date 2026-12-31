import { columns, wrap } from '../render/terminal.ts'
import { coral, gold, ink, iris, jade, muted, numerals, sky } from '../render/visual.ts'
import { stage } from '../render/viewport.ts'
import type { Take } from '../report/take.ts'

const tones = [jade, sky, coral, iris]

// Leave a short beat at the end, before the conclusion appears.
const curtain = 0.92

export function runtime({ beats }: Take) {
  return Math.min(8000, Math.max(1200, beats.length * 120))
}

function conclusion({ beats, pace, first, last }: Take) {
  if (beats.length === 1) return '这一天只留下一条命令。'
  if (!pace) return `${beats.length} 条记录都落在 ${first}。`
  const seconds = Math.round(pace)
  const every =
    pace < 1
      ? '平均每秒不止一条'
      : seconds < 60
        ? `平均 ${seconds} 秒一条`
        : pace < 3600
          ? `平均 ${Math.round(pace / 60)} 分钟一条`
          : `平均 ${(pace / 3600).toFixed(1)} 小时一条`
  return (first === last ? `${first} 这一分钟里，` : `从 ${first} 到 ${last}，`) + every + '。'
}

// Commands pour onto the stage at the pace they were typed.
export function rehearsal(
  take: Take,
  width: number,
  height: number,
  color: boolean,
  f: number,
  note = ''
) {
  const { beats } = take
  const w = stage(width, 64, 0.85)
  const clock = Math.min(1, f / curtain)
  const count = beats.filter((b) => b.at <= clock).length
  const done = f >= 1

  const totals = `${beats.length} 条命令 · ${take.kinds} 种主命令`
  const ending = [
    ...wrap(conclusion(take), w, true).map((l) => ink(l, gold, color)),
    ...wrap(note ? totals + ' · ' + note : totals, w)
  ]
  const big = height >= 18
  const airy = height >= 14
  const digits = big
    ? numerals(String(count), gold, color, w, String(beats.length).length)
    : []

  const tally = new Map<string, number>()
  for (const { name } of beats) if (name) tally.set(name, (tally.get(name) ?? 0) + 1)
  const cast = [...tally].sort((a, b) => b[1] - a[1]).map(([name]) => name)
  const tone = (name: string | null) => tones[name ? cast.indexOf(name) : -1] ?? muted

  // Break the lines once for the whole day, so names never jump while they arrive.
  const wall: { name: string | null; index: number }[][] = [[]]
  let used = 0
  for (const [index, { name }] of beats.entries()) {
    const size = (name ?? '·').length + 2
    if (used + size > w + 2 && used) {
      wall.push([])
      used = 0
    }
    wall.at(-1)!.push({ name, index })
    used += size
  }
  const fixed = 2 + ending.length + (airy ? 2 : 0) + (big ? digits.length + 1 : 0)
  const depth = Math.max(1, Math.min(wall.length, 14, height - fixed))
  const current = wall.findLastIndex((row) => row[0]!.index < count)
  const top = Math.max(0, current - depth + 1)
  const board = Array.from({ length: depth }, (_, i) =>
    (wall[top + i] ?? [])
      .filter((t) => t.index < count)
      .map((t) => ink(t.name ?? '·', !done && t.index === count - 1 ? gold : tone(t.name), color))
      .join('  ')
  )

  // The density of the whole day, drawn as the playhead passes.
  const bins = Array<number>(w).fill(0)
  for (const b of beats) bins[Math.min(w - 1, Math.floor(b.at * w))]!++
  const max = Math.max(...bins)
  const head = Math.floor(clock * w)
  const pulse = bins
    .map((n, i) =>
      i > head || (i === head && !done)
        ? ink(i === head ? '▏' : ' ', gold, color)
        : ink(n ? '▁▂▃▄▅▆▇█'[Math.ceil((8 * n) / max) - 1]! : '·', n ? coral : muted, color)
    )
    .join('')

  const label = (done ? '■  ' : '●  ') + take.date
  const time = beats[count - 1]!.time
  const progress = [big ? '' : ink(count + ' 条', gold, color)]
  const foot = done ? ending : [...progress, ...Array<string>(ending.length - 1).fill('')]
  const gap = airy ? [''] : []
  const rows = [
    ink(label, coral, color) + ' '.repeat(w - columns(label + time)) + ink(time, gold, color),
    pulse,
    ...gap,
    ...(big ? [...digits, ''] : []),
    ...board,
    ...gap,
    ...foot
  ]
  // A constant width keeps the block from sliding sideways between frames.
  return rows.map((r) => r + ' '.repeat(Math.max(0, w - columns(r))))
}
