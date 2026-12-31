import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stripVTControlCharacters } from 'node:util'
import { parseArgs } from '../src/cli/args.ts'
import { demoHistory } from '../src/cli/demo.ts'
import { dashboard, type Section } from '../src/play/dashboard.ts'
import { explorer } from '../src/play/explore.ts'
import { skyline } from '../src/play/scenes.ts'
import { columns } from '../src/render/terminal.ts'
import { portrait } from '../src/report/portrait.ts'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'

const calendar = localCalendar(new Date('2027-01-01T00:00:00Z'), 'Asia/Shanghai')
const demo = () => aggregate(demoHistory(), 2026, calendar)
const menu: Section[] = ['film', 'calendar', 'top', 'ai', 'focus', 'share', 'doctor']
const sizes = [
  [36, 10],
  [47, 13],
  [56, 14],
  [56, 20],
  [70, 26],
  [76, 10],
  [76, 18],
  [76, 24],
  [88, 35],
  [88, 60],
  [106, 28],
  [146, 42],
  [160, 62]
] as const

test('choosing any entry never moves the page, at every size', async () => {
  const data = await demo()
  const p = portrait(data)
  for (const color of [true, false])
    for (const [w, h] of sizes) {
      const shapes = new Set<string>()
      for (let i = 0; i < 12; i++) {
        const [selected, activity] = i < 7 ? [i, undefined] : [0, i - 7]
        const rows = dashboard(data, p, menu, selected, false, w, h, color, activity)
        const size = Math.max(...rows.map(columns))
        assert.ok(rows.length <= h && size <= w, `${w}×${h} entry ${i}: ${size}×${rows.length}`)
        shapes.add(size + '×' + rows.length)
        if (!color) assert.equal(rows.join('\n').split('›').length, 2)
      }
      assert.equal(shapes.size, 1, `${w}×${h}: ${[...shapes]}`)
    }
})

test('icons keep their own colors, and only the current entry is filled', async () => {
  const data = await demo()
  const rows = dashboard(data, portrait(data), menu, 4, false, 76, 18, true).join('\n')
  for (const [icon, tone] of [
    ['▶', 215],
    ['▦', 117],
    ['✦', 115],
    ['✂', 210],
    ['◆', 115]
  ] as const)
    assert.ok(rows.includes(`\x1b[38;5;${tone}m${icon}\x1b[0m`), icon)
  assert.equal(rows.split('\x1b[7;').length, 2)
  assert.match(rows, /\x1b\[7;38;5;210m +◎  最活跃的一天/)
})

test('the ridge is the year itself: tallest at the busiest month, flat without records', () => {
  const months = [10, 0, 0, 20, 20, 20, 5, 5, 100, 5, 5, 5]
  // The sun is drawn with ░ in monochrome, so solid blocks are the ridge.
  const heights = (f: number, w = 72) => {
    const rows = skyline(months, w, 12, false, f)
    assert.ok(rows.every((r) => columns(r) === w))
    return Array.from({ length: w }, (_, x) => rows.filter((r) => /[▁-█]/.test([...r][x]!)).length)
  }
  const full = heights(1)
  const at = (month: number) => full[Math.floor((month + 0.5) * 6)]!
  assert.equal(at(8), Math.max(...full))
  assert.equal(at(1), 0)
  assert.ok(at(3) > at(6))
  assert.equal(Math.max(...heights(0)), 0)
  // January rises before December.
  const half = heights(0.5)
  assert.ok(half[3]! > 0 && half[69] === 0)
  for (const [w, h] of [
    [35, 5],
    [56, 4],
    [88, 18]
  ] as const) {
    const rows = skyline(Array(12).fill(0), w, h, true, 1)
    assert.equal(rows.length, h)
    assert.doesNotMatch(rows.join(''), /undefined|NaN/)
  }
})

test('the large page shows all twelve months, and the opening plays only once', async () => {
  const data = await demo()
  const args = ['--demo', '-i']
  const page = (ui: ReturnType<typeof explorer>) => ui.page(88, 35)!
  const ui = explorer(data, parseArgs(args, 2026), false)
  assert.equal(page(ui).animating, true)
  await new Promise((resolve) => setTimeout(resolve, 1300))
  const text = page(ui).content.map(stripVTControlCharacters).join('\n')
  assert.match(text, /01 +02 +03 +04 +05 +06 +07 +08 +09 +10 +11 +12/)
  // The shadowed title keeps its shape: seven letters, six rows.
  assert.match(text, /███╗   ███╗██████╗ ███████╗██╗██╗     ███╗   ███╗/)
  assert.match(text, /8236 条命令 · 229 天活跃 · 最长连续 26 天/)
  assert.equal(page(ui).animating, false)
  ui.press('down')
  ui.press('enter')
  ui.press('escape')
  assert.equal(page(ui).animating, false)
  const still = explorer(data, parseArgs([...args, '--no-motion'], 2026), false)
  assert.equal(page(still).animating, false)
  assert.equal(page(still).content.join('\n').replace(/›/g, ' ').length > 0, true)
})
