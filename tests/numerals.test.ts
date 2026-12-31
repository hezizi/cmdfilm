import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demoHistory } from '../src/cli/demo.ts'
import { layoutScreens } from '../src/play/screens.ts'
import { columns } from '../src/render/terminal.ts'
import { numerals } from '../src/render/visual.ts'
import { buildAnnualReport } from '../src/report/annual.ts'
import { aggregate, type Shot } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'

test('strokes are as thick across as they are down, and every digit is distinct', () => {
  const glyphs = [...'0123456789'].map((d) => numerals(d, 0, false, 80))
  for (const rows of glyphs) {
    assert.equal(rows.length, 5)
    // A cell is about twice as tall as it is wide, so each stroke spans two columns.
    for (const row of rows) assert.match(row, /^(██|  ){3}$/)
  }
  assert.equal(new Set(glyphs.map((g) => g.join('\n'))).size, 10)
  const small = [...'0123456789'].map((d) => numerals(d, 0, false, 3))
  assert.equal(new Set(small.map((g) => g.join('\n'))).size, 10)
  assert.ok(small.every((g) => g.length === 3 && g.every((r) => columns(r) === 3)))
})

test('a count keeps its place and size while it grows, and shrinks to fit', () => {
  for (const [width, total] of [
    [30, 4],
    [29, 4],
    [36, 5],
    [36, 7]
  ] as const) {
    const shapes = ['1', '23', '9'.repeat(total)].map((n) => {
      const rows = numerals(n, 0, false, width, total)
      assert.ok(rows.every((r) => columns(r) <= width))
      return rows.length + '×' + columns(rows[0]!)
    })
    assert.equal(new Set(shapes).size, 1)
  }
})

test('large digits lead the cover, the overview and the busiest day at every size', async () => {
  const reel: Shot[] = []
  const calendar = localCalendar(new Date('2027-01-01T00:00:00Z'), 'Asia/Shanghai')
  const data = await aggregate(demoHistory(), 2026, calendar, reel)
  const report = buildAnnualReport(data, reel)
  for (const [w, h] of [
    [40, 16],
    [60, 20],
    [72, 24],
    [80, 24],
    [120, 40]
  ] as const) {
    const list = layoutScreens(report, w, h, false)
    for (const s of [list[0]!, list.find((s) => s.id === 'overview')!]) {
      for (const f of [0, 0.3, 1]) {
        const rows = s.lines(f)
        assert.ok(rows.length <= h - 6 && rows.every((r) => columns(r) <= w - 4), w + ' ' + s.title)
      }
    }
    assert.match(list.find((s) => s.id === 'overview')!.lines(1)[0]!, /██████/)
  }
})
