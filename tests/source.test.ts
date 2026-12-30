import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { mkdtemp, writeFile, rm, stat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { openHistory } from '../src/history/source.ts'
import { cli } from './harness.ts'
import { samplePath } from './samples.ts'

async function* read(file: string | undefined, histfile: string, home: string) {
  const input = openHistory(file, undefined, { HOME: home, HISTFILE: histfile })
  for await (const source of input.files) yield* source.lines
}

test('embedded carriage returns are data, not independent history records', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'cmdfilm-lines-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const file = join(home, 'input')
  const first = ': 101:0;echo "private\r: 102:0;codex\rmore"'
  const long = ': 103:0;git ' + '一'.repeat(32000)
  await writeFile(file, first + '\r\n' + long + '\n: 104:0;ls')
  const rows = await Array.fromAsync(read(file, '', home))
  assert.equal(rows.length, 3)
  assert.ok(rows[0] === first && rows[1] === long && rows[2] === ': 104:0;ls')
})

test('merge visible HISTFILE and home, isolate explicit files and failures', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'cmdfilm-test-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const env = join(home, 'env')
  await writeFile(env, 'git')
  await writeFile(join(home, '.zsh_history'), 'ls')
  assert.deepEqual(await Array.fromAsync(read(undefined, env, home)), ['git', 'ls'])
  assert.deepEqual(await Array.fromAsync(read(undefined, '', home)), ['ls'])
  assert.deepEqual(await Array.fromAsync(read(undefined, env + '-missing', home)), ['ls'])
  const file = samplePath('annual')
  const before = await stat(file)
  const data = await readFile(file)
  assert.equal((await Array.fromAsync(read(file, env, home))).length, 12)
  assert.ok(data.equals(await readFile(file)))
  assert.equal((await stat(file)).mtimeMs, before.mtimeMs)
  await assert.rejects(Array.fromAsync(read(env + '-missing', env, home)), /无法读取指定/)
  await assert.rejects(Array.fromAsync(read(home, env, home)), /无法读取指定/)
})

test('close each history file once when a package manager replaces the file handle', async (t) => {
  // Yarn PnP handles are plain descriptors, so closing one twice fails with EBADF.
  t.mock.method(fs.promises, 'open', async (path: string, flags: number) => {
    const fd = fs.openSync(path, flags)
    return {
      stat: async (options: { bigint: true }) => fs.fstatSync(fd, options),
      createReadStream: (options: object) => fs.createReadStream('', { ...options, fd }),
      close: async () => fs.closeSync(fd)
    }
  })
  syncBuiltinESMExports()
  try {
    const { code, out, err } = await cli(['2026', '--file', samplePath('annual'), '--plain'])
    assert.equal(err, '')
    assert.equal(code, 0)
    assert.ok(out.includes('2026-01-03'))
  } finally {
    t.mock.restoreAll()
    syncBuiltinESMExports()
  }
})
