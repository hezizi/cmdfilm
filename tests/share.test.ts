import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildShareReport } from '../src/report/share.ts'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { renderTerminal } from '../src/render/terminal.ts'
import { renderText } from '../src/render/text.ts'
import { cli } from './harness.ts'
import { samplePath, clock } from './samples.ts'

test('F04: public model is safe even with private first, last and most frequent input', async () => {
  const data = await aggregate(
    [
      ': 1767196801:0;/PRIVATE_DIR/PRIVATE_NAME TOKEN_FIXTURE',
      ': 1767229800:0;claude -p "\x1b[1mPROMPT_FIXTURE"',
      ': 1767229801:0;ssh PRIVATE_HOST',
      ': 1767319200:0;PRIVATE_NAME SESSION_FIXTURE'
    ],
    2026,
    localCalendar(clock, 'Asia/Shanghai')
  )
  const report = buildShareReport(data)
  for (const value of [
    JSON.stringify(report),
    renderText(report),
    renderTerminal(report, 80, false)
  ]) {
    assert.ok(!/PRIVATE|FIXTURE|ssh|claude|\x1b|\d\d:\d\d/.test(value))
    assert.match(value, /4 条/)
  }
})

test('public ranking keeps full denominator; refuse unsafe combinations', async () => {
  const r = await cli(['2026', '-s', '-f', samplePath('annual')])
  assert.equal(r.code, 0)
  assert.match(r.out, /8 条/)
  assert.match(r.out, /37.5%/)
  for (const flag of ['--play', '--ai', '--heatmap', '--today', '--all']) {
    const bad = await cli(['--share', flag], true)
    assert.equal(bad.code, 2)
    assert.equal(bad.reads, 0)
  }
})
