import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseArgs } from '../src/cli/args.ts'
import { explorer } from '../src/play/explore.ts'
import { partnerPanel, partnersPage, ribbon } from '../src/play/partners.ts'
import { constellation } from '../src/play/scenes.ts'
import { columns } from '../src/render/terminal.ts'
import { wordmark } from '../src/render/wordmark.ts'
import { portrait } from '../src/report/portrait.ts'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'

const calendar = localCalendar(new Date('2026-12-31T12:00:00Z'), 'Asia/Shanghai')
const tools = ['codex', 'pi', 'omp', 'claude', 'agy', 'grok', 'opencode', 'cline', 'gemini']
// The n-th tool is used on fewer days, but the fourth one is called more often.
const rows = (dated = true) =>
  tools.flatMap((tool, i) =>
    Array.from({ length: 40 - i * 4 }, (_, d) =>
      Array.from({ length: i === 3 ? 3 : 1 }, (_, k) => {
        const cmd = tool + ' "PRIVATE prompt"'
        return dated ? ': ' + (Date.UTC(2026, 5 + (d % 6), 1 + d / 2, 2) / 1000 + k) + ':0;' + cmd : cmd
      })
    ).flat()
  )
const sizes = [
  [36, 10],
  [56, 14],
  [76, 10],
  [76, 18],
  [99, 33],
  [150, 42]
] as const

test('partners are listed by the days shown, and choosing one never moves the page', async () => {
  const data = await aggregate(rows(), 2026, calendar)
  for (const color of [true, false])
    for (const [w, h] of sizes) {
      const shapes = new Set<string>()
      for (let i = 0; i <= data.ai.tools.length; i++) {
        const page = partnersPage(data, i, w, h, color)
        const text = page.join('\n')
        assert.ok(page.length <= h, w + '×' + h + ' ' + page.length)
        assert.doesNotMatch(text, /PRIVATE|NaN|undefined|Infinity/)
        shapes.add(page.length + '×' + Math.max(...page.map(columns)))
        if (!color) assert.equal(text.split('›').length, 2)
      }
      assert.equal(shapes.size, 1, w + '×' + h + ' ' + [...shapes])
      assert.ok(Number([...shapes][0]!.split('×')[1]) <= w)
    }
  const list = partnersPage(data, 0, 99, 33, false).join('\n')
  const days = [...list.matchAll(/● .*? (\d+) 天/g)].map((m) => Number(m[1]))
  assert.equal(days.length, tools.length)
  assert.deepEqual(days, days.toSorted((a, b) => b - a))
})

test('long tied names and four large mode counts stay inside the partner panel', async () => {
  const sample = (calls: string[]) =>
    aggregate(calls.map((cmd) => ': 1767319200:0;' + cmd), 2026, calendar)
  const tied = await sample(['claude', 'agy'])
  const busy = await sample(
    Array(100).fill(['codex', 'codex resume', 'codex exec test', 'codex review']).flat()
  )
  for (const color of [true, false]) {
    const leaders = partnersPage(tied, 0, 70, 10, color)
    assert.ok(leaders.every((row) => columns(row) <= 70))
    assert.match(leaders.join('\n'), /Antigravity \/ Claude Code/)
    for (const [width, height, lines] of [
      [70, 18, partnersPage(busy, 1, 70, 18, color)],
      [36, 10, partnerPanel(busy, 0, 36, 10, color)]
    ] as const) {
      assert.ok(lines.length <= height && lines.every((row) => columns(row) <= width))
      for (const mode of ['交互', '恢复', '单次', '审查'])
        assert.ok(lines.join('\n').includes(mode + ' 100'))
    }
  }
})

test('the ribbon gives every partner a visible share that adds up to the full width', () => {
  for (const [counts, width] of [
    [[1000, 1, 1], 36],
    [[5, 5, 5, 5, 5, 5, 5], 40],
    [[1], 12]
  ] as const) {
    const sizes = ribbon([...counts], width)
    assert.equal(sizes.reduce((a, b) => a + b, 0), width)
    assert.ok(sizes.every((n) => n >= 1))
  }
})

test('a partner without timestamps falls back to calls and skips the calendar', async () => {
  const data = await aggregate(rows(false), 'all', calendar)
  const page = partnersPage(data, 1, 99, 33, false).join('\n')
  assert.match(page, /Codex.* 40 次/)
  assert.doesNotMatch(page, /月活跃天数|undefined|NaN| 0 天/)
  const dated = await aggregate(rows(), 2026, calendar)
  const panel = partnerPanel(dated, 0, 60, 20, false).join('\n')
  assert.match(panel, /次调用 · 40 天[\s\S]*2026 月活跃天数[\s\S]*交互/)
})

test('the star map spaces partners by one line where there is room', async () => {
  const p = portrait(await aggregate(rows(), 2026, calendar))
  const lines = (h: number) => constellation(p, 90, h, false, 1)
  const at = (list: string[], name: string) => list.findIndex((l) => l.startsWith(name))
  const tall = lines(30)
  assert.equal(at(tall, 'Pi') - at(tall, 'Codex'), 2)
  const short = lines(14)
  assert.ok(short.length <= 14)
  assert.equal(at(short, 'Pi') - at(short, 'Codex'), 1)
})

test('the signature sits at the lower right of the title, smaller and apart', async () => {
  // Same strokes and shadow as the title, one row shorter, on the same baseline.
  const full = wordmark(90, 6, false)
  assert.equal(full.length, 6)
  assert.ok(!full[0]!.slice(57).trim())
  assert.ok(full.every((r) => !r.slice(57, 60).trim()))
  assert.match(full.slice(1).map((r) => r.slice(60)).join('\n'), /^██╗ ██╗██╗ ██╗ █████╗██╗\n/)
  assert.match(full[5]!.slice(60), /^ +╚═╝ +╚═══╝ +╚════╝╚═╝$/)
  // Every row keeps one shade across both words.
  for (const row of wordmark(90, 6, true).slice(1, 5)) {
    const shades = [...row.matchAll(/\x1b\[38;5;(\d+)m█/g)].map((m) => m[1])
    assert.equal(new Set(shades).size, 1)
  }
  // 80 columns only have room for the compact letters.
  assert.match(wordmark(76, 6, false)[3]!.slice(60), /^█ █ █ █ █▀▀ █$/)
  // The pair is one block, whatever the window, so the page can centre it.
  assert.deepEqual(wordmark(160, 6, false), full)
  for (const [w, h] of [
    [36, 3],
    [60, 6],
    [60, 12],
    [160, 12]
  ] as const) {
    const mark = wordmark(w, h, true)
    assert.ok(mark.length <= h && mark.every((r) => columns(r) <= w), w + '×' + h)
    assert.equal(new Set(mark.map(columns)).size, 1)
  }
  const data = await aggregate(rows(), 2026, calendar)
  const ui = explorer(data, parseArgs(['2026', '-i', '--no-motion'], 2026), false)
  assert.equal(ui.page(99, 33)!.label, '◈  行影')
})
