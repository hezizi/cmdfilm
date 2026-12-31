import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { homeFolders, installedCommands } from '../src/history/installed.ts'

const commandFile = process.platform === 'win32' ? 'acme.exe' : 'acme'

function bin(t: { after(fn: () => void): void }) {
  const dir = mkdtempSync(join(tmpdir(), 'cmdfilm-bin-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('find files in absolute PATH folders, never folders or the working directory', (t) => {
  const dir = bin(t)
  writeFileSync(join(dir, commandFile), '')
  mkdirSync(join(dir, 'folder'))
  const installed = installedCommands({ PATH: [join(dir, 'missing'), dir, ''].join(delimiter) })
  assert.equal(installed('acme'), true)
  assert.equal(installed('folder'), false)
  assert.equal(installed('other'), false)
  assert.equal(installedCommands({ PATH: ':.:src' }, 'linux')('cli'), false)
  assert.equal(installedCommands({ PATH: '.:tests' }, 'linux')('harness.ts'), false)
  assert.equal(installedCommands({}, 'linux')('acme'), false)
})

test('Windows commands drop their extension and case', (t) => {
  const dir = bin(t)
  for (const name of ['Acme.EXE', 'tool.cmd', 'notes.txt']) writeFileSync(join(dir, name), '')
  const installed = installedCommands({ PATH: dir }, 'win32')
  assert.equal(installed('acme'), true)
  assert.equal(installed('tool'), true)
  assert.equal(installed('notes'), false)
  writeFileSync(join(dir, 'old.COM'), '')
  assert.equal(installedCommands({ PATH: `"${dir}"` }, 'win32')('old'), true)
})

test('network folders on a Windows PATH are never listed', () => {
  const read: string[] = []
  const list = (dir: string) => {
    read.push(dir)
    return []
  }
  installedCommands({ PATH: '\\\\server\\tools;//server/tools;C:\\bin' }, 'win32', list)('acme')
  assert.deepEqual(read, ['C:\\bin'])
})

test('the packaged CLI names installed commands privately but never in the share view', (t) => {
  const dir = bin(t)
  const file = join(dir, 'log')
  writeFileSync(join(dir, commandFile), '')
  writeFileSync(file, ': 1767319200:0;acme SECRET\n: 1767319201:0;missing SECRET\n')
  const run = (...args: string[]) => {
    const r = spawnSync(process.execPath, ['dist/cli/main.js', '2026', '-f', file, ...args], {
      env: { HOME: dir, PATH: dir, TZ: 'UTC' },
      encoding: 'utf8'
    })
    assert.equal(r.status, 0, r.stderr)
    assert.doesNotMatch(r.stdout, /SECRET|missing/)
    return r.stdout
  }
  assert.match(run('--top', '5'), /acme +1 条[^]*其他 1 条/)
  assert.doesNotMatch(run('--share'), /acme/)
})

test('only folders inside the home folder are confirmed', (t) => {
  const home = bin(t)
  mkdirSync(join(home, 'work/app'), { recursive: true })
  writeFileSync(join(home, 'work/run'), '')
  const folder = homeFolders({ HOME: home })
  assert.equal(folder('work/app'), true)
  assert.equal(folder('~/work/app'), true)
  assert.equal(folder(join(home, 'work/app')), true)
  assert.equal(folder('work/run'), false)
  assert.equal(folder('work/missing'), false)
  assert.equal(folder('work/../../' + home.split('/').at(-1)), false)
  assert.equal(folder(tmpdir()), false)
  assert.equal(homeFolders({})('work/app'), false)
  // CMD and PowerShell set no HOME, but may still read a Git Bash history.
  assert.equal(homeFolders({ USERPROFILE: home })('work/app'), true)
})

test('folder checks do not follow links outside the home folder', (t) => {
  const home = bin(t)
  const outside = bin(t)
  mkdirSync(join(outside, 'app'))
  symlinkSync(outside, join(home, 'link'), process.platform === 'win32' ? 'junction' : 'dir')
  const folder = homeFolders({ HOME: home })
  assert.equal(folder('~/link'), false)
  assert.equal(folder('link/app'), false)
})
