import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stripVTControlCharacters } from 'node:util'
import { buildView } from '../src/report/views.ts'
import { parseArgs } from '../src/cli/args.ts'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { renderTerminal, columns, calendarRows } from '../src/render/terminal.ts'
import { cli } from './harness.ts'
import { fixture, samplePath, clock } from './samples.ts'

const cal = localCalendar(clock, 'Asia/Shanghai')
test('narrow and colorless layouts keep numbers intact', async () => {
  const report = buildView(await aggregate(fixture('annual'), 2026, cal), parseArgs(['2026'], 2026))
  assert.equal(columns('甲乙 git'), 8)
  for (const width of [100, 80, 60, 40]) {
    const colored = renderTerminal(report, width, true)
    const plain = renderTerminal(report, width, false)
    assert.match(colored, /\x1b\[/)
    assert.equal(stripVTControlCharacters(colored), plain)
    assert.ok(plain.includes('37.5%') && plain.includes('2026-01-03'))
    assert.ok(plain.split('\n').every((l) => columns(l) <= width))
  }
  const home = buildView(await aggregate(fixture('annual'), 'overview', cal), parseArgs([], 2026))
  assert.ok(renderTerminal(home, 80, true).split('\n').length <= 24)
})

test('calendar accounts for every day once, even when split', () => {
  for (const year of ['1969', '2024', '2026']) {
    const heat = {
      year,
      from: year + '-01-03',
      to: year + '-12-29',
      today: year + '-12-30',
      days: [
        { date: year + '-01-03', count: 1 },
        { date: year + '-12-29', count: 2 }
      ]
    }
    for (const width of [80, 36]) {
      const rows = calendarRows(heat, width, false)
      const cells = rows.join('').match(/[░▒▓█·×+]/g) ?? []
      assert.equal(cells.length, year === '2024' ? 366 : 365)
      assert.equal(cells.filter((c) => c === '×').length, 3)
      assert.equal(cells.filter((c) => c === '+').length, 1)
      assert.ok(rows.every((l) => columns(l) <= width))
      assert.ok(rows.join('').includes('01') && rows.join('').includes('12'))
    }
  }
})

test('plain heatmap has exact daily counts, no escape sequences', async () => {
  const r = await cli(['2026', '--heatmap', '--plain', '-f', samplePath('annual')])
  assert.equal(r.code, 0)
  assert.match(r.out, /2026-01-02 +2 条/)
  assert.doesNotMatch(r.out, /\x1b|第四章/)
})
