import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aggregate, percent } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { fixture, clock } from './samples.ts'

const cal = localCalendar(clock, 'Asia/Shanghai')
test('F01 all buckets reconcile and ranking uses complete denominator', async () => {
  const { stats: s, daily, monthly } = await aggregate(fixture('annual'), 'overview', cal)
  assert.equal(s.total, 8)
  assert.equal(s.unknown, 1)
  assert.equal(s.rank.length, 4)
  assert.equal(s.rank[0]?.name, 'git')
  assert.equal(percent(s.rank[0]!.count, s.total), '37.5%')
  assert.equal(daily.total, 3)
  assert.equal(daily.rank.length, 2)
  assert.equal(monthly.total, 8)
  assert.equal(s.streak?.count, 3)
  assert.deepEqual(
    s.days.map((d) => d.count),
    [3, 2, 3]
  )
  assert.deepEqual(s.weekdays, [0, 0, 0, 3, 2, 3, 0])
  assert.equal(s.hours[22], 3)
  for (const values of [s.months, s.weekdays, s.hours])
    assert.equal(
      values.reduce((a, b) => a + b, 0),
      8
    )
  assert.equal((await aggregate(fixture('annual'), 2025, cal)).stats.total, 1)
  const all = (await aggregate(fixture('annual'), 'all', cal)).stats
  assert.equal(all.total, 10)
  assert.equal(all.rank[0]?.count, 4)
  assert.equal(
    all.hours.reduce((a, b) => a + b, 0),
    9
  )
})

test('stable ties, unsorted input and missing year', async () => {
  const { stats: s } = await aggregate([': 12:0;git', ': 11:0;ls', ': 12:0;npm'], 'all', cal)
  assert.equal(s.total, 3)
  assert.equal(s.first?.command, 'ls')
  assert.equal(s.last?.command, 'npm')
  assert.deepEqual(
    s.rank.map((r) => r.name),
    ['git', 'ls', 'npm']
  )
  const empty = (await aggregate(fixture('annual'), 2001, cal)).stats
  assert.deepEqual(empty.rank, [])
  assert.equal(empty.first, null)
  assert.equal(percent(0, 0), '—')
})
