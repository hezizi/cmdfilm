import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cli } from './harness.ts'
import { samplePath } from './samples.ts'

test('minimal annual CLI is private, plain and reconcilable', async () => {
  const { out, err, code } = await cli(['2026', '--file', samplePath('annual'), '--plain'])
  assert.equal(code, 0)
  assert.equal(err, '')
  assert.ok(!/FAKE_|FICTIONAL|fixtures|secret-helper|\x1b/.test(out))
  for (const value of ['2026-01-01', '2026-01-03', '8 条', '3 天', 'git', '37.5%'])
    assert.ok(out.includes(value), value)
})

test('do not touch files on help, version or invalid flags', async () => {
  for (const arg of ['--help', '-h', '--version', '-v', '--UNKNOWN_PRIVATE', 'abcd']) {
    const result = await cli([arg], true)
    assert.equal(result.reads, 0)
    assert.equal(result.code, /PRIVATE|abcd/.test(arg) ? 2 : 0)
    assert.ok(!result.err.includes('PRIVATE'))
  }
  const missing = await cli(['2026', '-f', 'PRIVATE_PATH'], true)
  assert.equal(missing.code, 1)
  assert.ok(!missing.err.includes('PRIVATE_PATH'))
})

test('reject conflicting ranges, duplicate options and invalid counts before opening', async () => {
  for (const args of [
    ['2026', '--today'],
    ['--year', '--all'],
    ['--top'],
    ['--all', '--all'],
    ['--doctor', '2026'],
    ['--deep'],
    ['--today', '--doctor'],
    ['-f', ''],
    ...['0', '-1', '3.5', '1e4', '9007199254740992'].map((n) => ['--top', n])
  ]) {
    const r = await cli(args, true)
    assert.equal(r.code, 2)
    assert.equal(r.reads, 0)
  }
})

test('interactive mode falls back to text and rejects competing views before reading', async () => {
  for (const flag of ['--play', '--ai', '--top', '--share', '--doctor', '--all', '--today', '-i']) {
    const result = await cli(['-i', flag, ...(flag === '--top' ? ['5'] : [])], true)
    assert.equal(result.code, 2)
    assert.equal(result.reads, 0)
  }
  for (const args of [[], ['2026'], ['--year']]) {
    const command = [...args, '-f', samplePath('annual')]
    assert.deepEqual(await cli([...command, '-i']), await cli(command))
  }
})

test('demo is deterministic and cannot combine with real history sources', async () => {
  const sample = await cli(['--demo'], true)
  assert.equal(sample.code, 0)
  assert.equal(sample.reads, 0)
  assert.match(sample.out, /演示 · 虚构数据[\s\S]*年度关键词/)
  assert.match(sample.out, /反超/)
  assert.deepEqual(sample, await cli(['--demo', '--plain'], true))
  for (const args of [
    ['--file', 'PRIVATE'],
    ['--shell', 'bash'],
    ['--all'],
    ['2026'],
    ['--export', 'png']
  ]) {
    const r = await cli(['--demo', ...args], true)
    assert.equal(r.code, 2)
    assert.equal(r.reads, 0)
  }
})
