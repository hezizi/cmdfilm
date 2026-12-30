import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localCalendar, longestStreak, peak } from '../src/stats/calendar.ts'
import { clock } from './samples.ts'

test('calendar uses configured local midnight, never a rolling 24h bucket', () => {
  const cal = localCalendar(clock, 'Asia/Shanghai')
  assert.equal(cal.today, '2026-01-03')
  assert.equal(cal.at(1767196799).date, '2025-12-31')
  assert.equal(cal.at(1767196801).date, '2026-01-01')
  assert.equal(cal.at(1767196801).weekday, 3)
  assert.equal(cal.at(1767196799).time, '23:59')
  assert.equal(cal.at(1767196801).time, '00:00')
})

test('F03: streaks count leap day, month boundaries and DST in calendar days', () => {
  for (const dates of [
    ['2024-02-29', '2024-03-01', '2024-02-28'],
    ['2025-12-31', '2026-01-01', '2026-01-02']
  ]) {
    assert.equal(longestStreak(dates)?.count, 3)
  }
  const ny = localCalendar(clock, 'America/New_York')
  const dates = ['2026-03-07T23:30-05:00', '2026-03-08T23:30-04:00', '2026-03-09T23:30-04:00'].map(
    (t) => ny.at(Date.parse(t) / 1000).date
  )
  assert.equal(longestStreak(dates)?.count, 3)
  assert.equal(longestStreak([]), null)
  assert.deepEqual(peak([1, 3, 0, 3]), { index: 1, count: 3, tied: true })
  assert.equal(peak([0, 0]), null)
})
