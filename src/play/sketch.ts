import { wrap } from '../render/terminal.ts'
import { gold, histogram, ink, iris, jade, muted } from '../render/visual.ts'
import { pad } from '../stats/calendar.ts'
import type { Page } from './motion.ts'
import { axis, barSpacing, inset } from './screens.ts'

const top = 8
const duration = 900
const parts = ['凌晨 0–5 时', '上午 6–11 时', '下午 12–17 时', '晚上 18–23 时']
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const share = (values: number[]) => values.map((n) => n / sum(values))
const percent = (n: number) => Math.round(n * 100) + '%'

// Draw your own day first, then compare it with the recorded one.
export function sketchGame(hours: number[], color: boolean, motion: boolean) {
  // Fewer records than hours say little about the shape of a day.
  const enough = sum(hours) >= hours.length
  let drawn: (number | undefined)[] = []
  let cursor = 0
  let phase: 'idle' | 'draw' | 'result' | 'played' = 'idle'
  let start = 0
  const levels = () => hours.map((_, i) => drawn[i] ?? 0)
  const active = () => phase === 'draw' || phase === 'result'

  function reset() {
    drawn = []
    cursor = 0
    phase = 'idle'
  }
  function arrive(id: string) {
    if (id === 'hours' && enough && phase === 'idle') phase = 'draw'
  }
  function press(key: string) {
    if (!active()) return false
    const enter = key === 'enter' || key === 'return'
    if (key === 'escape' || key === 'space') phase = 'played'
    else if (phase === 'result') {
      if (enter || key === 'right') phase = 'played'
    } else if (enter) {
      if (sum(levels())) {
        phase = 'result'
        start = performance.now()
      }
    } else if (key === 'up' || key === 'down') {
      const level = (drawn[cursor] ?? 0) + (key === 'up' ? 1 : -1)
      drawn[cursor] = Math.min(top, Math.max(0, level))
    } else if (key === 'left' || key === 'right') {
      // The pen stays down on a new hour, and never overwrites a finished one.
      const pen = drawn[cursor]
      cursor = (cursor + (key === 'right' ? 1 : -1) + hours.length) % hours.length
      drawn[cursor] ??= pen
    }
    return true
  }

  function verdict() {
    const mine = share(levels()),
      real = share(hours)
    const overlap = sum(mine.map((n, i) => Math.min(n, real[i]!)))
    const gaps = parts.map((name, i) => {
      const a = sum(mine.slice(i * 6, i * 6 + 6)),
        b = sum(real.slice(i * 6, i * 6 + 6))
      return { name, a, b, size: Math.abs(a - b) }
    })
    const widest = gaps.reduce((a, b) => (b.size > a.size ? b : a))
    const comment =
      overlap >= 0.8 ? '你很清楚自己的作息。' : overlap >= 0.5 ? '轮廓对了。' : '和记录差得有点远。'
    return {
      mine,
      real,
      title: '重合 ' + percent(overlap) + '。' + comment,
      detail:
        widest.size < 0.05
          ? '四个时段都和记录差不多。'
          : `${widest.name}的记录比你画的${widest.b > widest.a ? '多' : '少'}：` +
            `占 ${percent(widest.b)}，你画了 ${percent(widest.a)}。`
    }
  }

  function page(width: number, height: number): Page | undefined {
    if (!active()) return
    const spacing = barSpacing(width, hours.length)
    const labels = hours.map((count, i) => ({ label: pad(i) + ' 时', count }))
    const scale = ink(axis(labels, spacing), muted, color)
    const gap = height >= 14 ? [''] : []
    const base = { label: '◐  先画一笔', page: '', accent: iris }
    if (phase === 'draw') {
      const size = Math.min(Math.max(8, Math.round(height * 0.5)), height - 5 - gap.length * 2)
      return {
        ...base,
        content: [
          ink('你以为自己几点最常敲命令？', iris, color),
          ...gap,
          ...histogram(levels(), size, spacing, color, iris, cursor, 1, top),
          ' '.repeat(cursor * spacing + inset(spacing)) + ink('▲', gold, color),
          scale,
          ...gap,
          sum(levels())
            ? ink(pad(cursor) + ' 时', gold, color)
            : ink('按 ↑ 抬笔，左右移动就能画。', muted, color)
        ],
        prompt:
          width >= 48
            ? '↑↓ 高低  ←→ 移动  Enter 揭晓  Space 跳过'
            : '↑↓ 画  ←→ 移  Enter 揭晓  Space 跳过'
      }
    }
    const { mine, real, title, detail } = verdict()
    const progress = motion ? Math.min(1, (performance.now() - start) / duration) : 1
    const done = progress === 1
    const result = [
      ...wrap(title, width, true).map((l) => ink(l, gold, color)),
      ...wrap(detail, width, true)
    ]
    // Both curves share one scale, so equal heights mean equal shares.
    const max = Math.max(...mine, ...real)
    const size = Math.max(
      1,
      Math.min(Math.max(5, Math.round(height * 0.25)), Math.floor((height - 3 - result.length - gap.length * 2) / 2))
    )
    return {
      ...base,
      animating: !done,
      content: [
        ink('你以为', iris, color),
        ...histogram(mine, size, spacing, color, iris, -1, 1, max),
        ...gap,
        ink('实际上', jade, color),
        ...histogram(real, size, spacing, color, jade, -1, progress, max),
        scale,
        ...gap,
        // Reserve the space while the real curve is still growing.
        ...(done ? result : result.map(() => ' '))
      ],
      prompt: 'Enter 继续放映  ·  q 退出'
    }
  }
  return { arrive, active, press, reset, page, levels }
}
