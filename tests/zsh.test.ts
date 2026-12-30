import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { decodeZsh } from '../src/history/zsh.ts'

const sample = (name: string) =>
  createInterface({
    input: createReadStream(`tests/fixtures/${name}.zsh_history`),
    crlfDelay: Infinity
  })
const decode = (lines: AsyncIterable<string> | string[]) => Array.fromAsync(decodeZsh(lines))

test('F01: 11 logical entries = 9 dated + 1 undated + 1 broken', async () => {
  const rows = await decode(sample('annual'))
  assert.equal(rows.length, 11)
  assert.equal(rows.filter((r) => r.kind === 'dated').length, 9)
  assert.equal(rows[9]?.kind, 'undated')
  assert.equal(rows[10]?.kind, 'broken')
  const multi = rows[4]!
  assert.ok(
    multi.kind === 'dated' &&
      multi.seconds === 1767319200 &&
      multi.duration === 1 &&
      multi.body.includes('\n')
  )
  assert.equal((await decode(sample('empty'))).length, 0)
  assert.ok((await decode(sample('undated'))).every((r) => r.kind === 'undated'))
})

test('escaped newline owns the following physical line even if it resembles a header', async () => {
  const rows = await decode([': 11:0;git log\\', ': 12:1;claude', ': 13:0;ls'])
  assert.equal(rows.length, 2)
  assert.ok(rows[0]?.kind === 'dated' && rows[0].body === 'git log\n: 12:1;claude')
  assert.ok(rows[1]?.kind === 'dated' && rows[1].seconds === 13)
})

test('truncated rows stay separate, including a header with invalid duration', async () => {
  const rows = await decode([': 100:', ': 123:0;ls', ': 123:-1;pwd', ': 123:0;', ': 123:0;git\\'])
  assert.deepEqual(
    rows.map((r) => r.kind),
    ['broken', 'dated', 'broken', 'broken', 'broken']
  )
  assert.deepEqual(
    (await decode([': 20:0;git status'])).map((r) => r.kind),
    ['dated']
  )
})

test('an invalid continued header cannot swallow the next valid record', async () => {
  for (const bad of [': 100:\\', ': 100:x;hi\\', ': 9999999999999999:0;ls\\']) {
    const rows = await decode([bad, ': 101:0;git\\', 'status'])
    assert.deepEqual(
      rows.map((r) => r.kind),
      ['broken', 'dated']
    )
    assert.equal(rows[1]?.kind === 'dated' && rows[1].seconds, 101)
  }
  const intact = await decode([': 10:0;\\', ': 11:0;git'])
  assert.equal(intact.length, 1)
  assert.equal(intact[0]?.kind === 'dated' && intact[0].seconds, 10)
})

test('reject invalid times and durations and skip empty lines', async () => {
  const rows = await decode(['', '   ', ': 9999999999999999:0;ls', ': a:1;ls', ': 1:x;ls', 'git'])
  assert.deepEqual(
    rows.map((r) => r.kind),
    ['broken', 'broken', 'broken', 'undated']
  )
})
