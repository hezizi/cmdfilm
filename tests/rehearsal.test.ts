import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demoHistory } from '../src/cli/demo.ts'
import { frame } from '../src/play/motion.ts'
import { initial } from '../src/play/navigation.ts'
import { rehearsal } from '../src/play/rehearsal.ts'
import { layoutScreens } from '../src/play/screens.ts'
import { director } from '../src/play/studio/director.ts'
import { columns } from '../src/render/terminal.ts'
import { buildAnnualReport } from '../src/report/annual.ts'
import { takeOf } from '../src/report/take.ts'
import { aggregate, type Shot, type Summary } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'

const calendar = localCalendar(new Date('2027-01-01T00:00:00Z'), 'Asia/Shanghai')
async function load(lines: Iterable<string>) {
  const reel: Shot[] = []
  const data = await aggregate([...lines], 2026, calendar, reel)
  return { data, reel, report: buildAnnualReport(data, reel) }
}
// 2026-03-01 10:00 in Shanghai, plus a number of seconds.
const at = (seconds: number, cmd = 'git') =>
  ': ' + (Date.UTC(2026, 2, 1, 2) / 1000 + seconds) + ':0;' + cmd

test('the busiest day replays in order, at its own pace, and ends on the exact totals', async () => {
  const { report } = await load(demoHistory())
  const take = report.take!
  assert.equal(take.date, '2026-06-14')
  assert.equal(take.beats.length, 183)
  assert.equal(take.beats[0]!.at, 0)
  assert.equal(take.beats.at(-1)!.at, 1)
  assert.ok(take.beats.every((b, i) => !i || b.at >= take.beats[i - 1]!.at))
  const list = layoutScreens(report, 90, 30, false)
  const index = list.findIndex((s) => s.scene === 'rehearsal')
  const text = (elapsed: number) =>
    frame(list, { ...initial(), index, animating: true }, 90, 30, false, elapsed)
  assert.ok(!text(4000).done)
  assert.doesNotMatch(text(4000).text, /平均/)
  assert.ok(text(8000).done)
  assert.match(text(8000).text, /从 14:00 到 14:39，平均 13 秒一条。/)
  assert.match(text(8000).text, /183 条命令 · 4 种主命令/)
})

test('long breaks are shortened, and ties, single or unknown commands never divide by zero', async () => {
  const broken = await load([...Array.from({ length: 20 }, (_, i) => at(i)), at(8 * 3600)])
  const beats = broken.report.take!.beats
  assert.ok(beats[20]!.at - beats[19]!.at < 0.2)

  const same = await load(Array.from({ length: 5 }, () => at(0)))
  const single = await load([at(0, '/PRIVATE_PATH/PRIVATE_TOOL')])
  const burst = await load(Array.from({ length: 30 }, (_, i) => at(Math.floor(i / 10))))
  const pages = [same, single, burst].map(({ report }) =>
    [0, 0.5, 1].map((f) => rehearsal(report.take!, 60, 18, false, f).join('\n')).join('\n')
  )
  assert.match(pages[0]!, /5 条记录都落在 10:00。/)
  assert.match(pages[1]!, /这一天只留下一条命令。/)
  assert.match(pages[2]!, /平均每秒不止一条/)
  for (const page of pages) assert.doesNotMatch(page, /NaN|Infinity|undefined|PRIVATE|平均 0/)
})

test('every phase keeps the same footprint at each size', async () => {
  const { report } = await load(demoHistory())
  for (const [w, h] of [
    [36, 10],
    [37, 11],
    [56, 14],
    [76, 18],
    [88, 34]
  ] as const) {
    const heights = [0, 0.01, 0.3, 0.8, 0.95, 1].map((f) => {
      const rows = rehearsal(report.take!, w, h, true, f)
      assert.ok(rows.every((l) => columns(l) <= w))
      return rows.length
    })
    assert.equal(new Set(heights).size, 1)
    assert.ok(heights[0]! <= h, w + '×' + h)
  }
})

test('the director’s cut only rehearses commands that were kept', async () => {
  const { data, reel } = await load(demoHistory())
  let result: { cut: Summary; kept: readonly Shot[] } | undefined
  const desk = director(data, reel, false, (cut, kept) => (result = { cut, kept }))
  desk.press('space')
  desk.press('enter')
  assert.equal(result!.kept.length, result!.cut.stats.total)
  const report = buildAnnualReport(result!.cut, result!.kept)
  assert.ok(report.take!.beats.every((b) => b.name !== 'git'))
  assert.equal(report.take!.beats.length, Math.max(...result!.cut.stats.days.map((d) => d.count)))
  assert.equal(takeOf([], '2026-01-01'), undefined)
})
