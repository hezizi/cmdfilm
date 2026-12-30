import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layoutScreens, relocate } from '../src/play/screens.ts'
import { navigate, initial } from '../src/play/navigation.ts'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { buildAnnualReport } from '../src/report/annual.ts'
import { fixture } from './samples.ts'
import { columns } from '../src/render/terminal.ts'

const cal = localCalendar(new Date('2026-07-01'), 'Asia/Shanghai')
test('count visible chapters, split by viewport and preserve the current shot', async () => {
  const trends = await Array.fromAsync(fixture('trends'))
  const report = buildAnnualReport(await aggregate([...trends, ': 1767229800:0;codex'], 2026, cal))
  const normal = layoutScreens(report, 80, 24, true)
  assert.equal(normal[0]?.chapter, 0)
  assert.equal(normal.at(-1)?.chapter, 9)
  for (const sample of ['annual', 'trends']) {
    const r = buildAnnualReport(await aggregate(fixture(sample), 2026, cal))
    assert.equal(layoutScreens(r, 80, 24, false).at(-1)?.chapter, 8)
  }
  const wide = normal.findIndex((s) => s.id === 'calendar')
  assert.ok(normal[wide]!.pages >= 2)
  for (const [w, h] of [
    [100, 30],
    [80, 24],
    [60, 20],
    [40, 16]
  ] as const) {
    const list = layoutScreens(report, w, h, true)
    const points = list.filter((s) => s.id === 'calendar')
    if (w === 40) assert.ok(points.length > 2)
    assert.equal(points.length, points[0]?.pages)
    const same = list[relocate(normal[wide]!, list)]!
    assert.equal(same.id, 'calendar')
    assert.equal(same.panel, 0)
    for (const screen of list) {
      const rows = screen.lines(1)
      assert.ok(rows.length <= h - 6)
      assert.ok(rows.every((l) => columns(l) <= w - 4))
    }
  }
})

test('Space finishes a reveal exactly once, arrows bypass and back does not replay', async () => {
  const list = layoutScreens(
    buildAnnualReport(await aggregate(fixture('annual'), 2026, cal)),
    80,
    24,
    false
  )
  let state = initial()
  const key = (key: string) => (state = navigate(list, state, key))
  key('space')
  assert.equal(state.index, 1)
  key('down')
  key('down')
  const map = state.index
  assert.ok(state.animating)
  key('space')
  assert.equal(state.index, map)
  assert.ok(!state.animating)
  key('return')
  assert.equal(state.index, map + 1)
  key('left')
  assert.equal(state.index, map)
  assert.equal(state.animating, false)
  key('r')
  assert.ok(state.animating)
  key('right')
  assert.equal(state.index, map + 1)
  key('?')
  key('escape')
  assert.equal(state.exit, null)
  assert.equal(state.help, false)
  key('end')
  key('space')
  assert.equal(state.index, list.length - 1)
  key('home')
  assert.equal(state.index, 1)
  key('q')
  assert.equal(state.exit, 0)
})
