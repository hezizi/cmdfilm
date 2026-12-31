import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { buildAnnualReport } from '../src/report/annual.ts'
import { renderText } from '../src/render/text.ts'
import { fixture, clock } from './samples.ts'

const cal = localCalendar(clock, 'Asia/Shanghai')
test('narrative starts and ends at retained records; no forced storyline', async () => {
  const report = buildAnnualReport(await aggregate(fixture('annual'), 2026, cal))
  const text = renderText(report)
  assert.match(text, /之间.*6 条/)
  assert.match(text, /并列/)
  assert.match(text, /TO BE CONTINUED/)
  assert.ok(!text.includes('第五章'))
  const one = renderText(
    buildAnnualReport(await aggregate([': 1767196799:1;/a/PRIVATE'], 2025, cal))
  )
  assert.match(one, /FIN\./)
  assert.ok(!/PRIVATE|之间|工作时长|NaN/.test(one))
})

test('F06: require consecutive covered, closed months and a change of leader', async () => {
  const lines = await Array.fromAsync(fixture('trends'))
  const annual = async (data: string[], now = '2026-07-01') =>
    buildAnnualReport(await aggregate(data, 2026, localCalendar(new Date(now), 'Asia/Shanghai')))
  const report = await annual(lines)
  assert.deepEqual(
    report.chapters.map((c) => c.id),
    ['opening', 'overview', 'calendar', 'hours', 'cast', 'transition', 'focus', 'closing']
  )
  assert.match(renderText(report), /2 月.*npm.*6.*2/)
  assert.match(renderText(report), /3 月.*pnpm.*5.*2/)
  const missing = lines.map((l, i) =>
    i >= 9 && i < 16 ? l.replace(/\d+/, String(Date.UTC(2026, 3, i) / 1000)) : l
  )
  for (const r of [
    await annual(missing),
    await annual(lines.filter((_, i) => i < 13 || i > 15)),
    await annual(lines, '2026-03-15')
  ]) {
    assert.ok(!r.chapters.some((c) => c.id === 'transition'))
  }
})

test('stories compare disjoint active days and require enough evidence for a change', async () => {
  const lines = await Array.fromAsync(fixture('trends'))
  const report = async (rows: string[]) =>
    renderText(
      buildAnnualReport(
        await aggregate(rows, 2026, localCalendar(new Date('2026-07-01'), 'Asia/Shanghai'))
      )
    )
  const editors = lines.map((line) => line.replace(';npm', ';vim').replace(';pnpm', ';nvim'))
  const result = await report(editors)
  assert.match(result, /nvim 的留存记录数反超/)
  assert.match(result, /前后各 8 个活跃日[\s\S]*nvim 比最初多出现了 4 天/)
  assert.doesNotMatch(
    await report(editors.filter((_, i) => [0, 1, 11, 16].includes(i))),
    /反超|前后各/
  )
  assert.match(await report(lines.map((s) => s.replace(/;.*/, ';git'))), /连续 8 天，每天都有 git/)
})

test('a gap refers to missing records and never discloses an unknown command', async () => {
  const report = async (cmd: string) =>
    renderText(
      buildAnnualReport(
        await aggregate(
          [1, 2, 3, 4, 21].map(
            (day) => ': ' + Date.UTC(2026, 0, day) / 1000 + ':0;' + (day === 21 ? cmd : 'git')
          ),
          2026,
          cal
        )
      )
    )
  assert.match(await report('ls'), /\$ ls\s+中间有 16 天没有记录/)
  assert.doesNotMatch(await report('PRIVATE_TOOL'), /PRIVATE|中间有/)
})
