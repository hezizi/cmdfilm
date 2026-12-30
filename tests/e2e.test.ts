import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { samplePath } from './samples.ts'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const bin = resolve(pkg.bin.cmdfilm)

function sandbox(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), 'cmdfilm-e2e-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const file = join(home, 'PRIVATE_SOURCE')
  copyFileSync(samplePath('annual'), file)
  const env = { HOME: home, HISTFILE: file, TZ: 'Asia/Shanghai' }
  function run(args: string[], status = 0, source = file) {
    const child = spawnSync(
      process.execPath,
      [
        '--permission',
        '--allow-fs-read=' + resolve('dist'),
        '--allow-fs-read=' + resolve('package.json'),
        '--allow-fs-read=' + source,
        bin,
        ...args
      ],
      { env, cwd: home, encoding: 'utf8', timeout: 5000 }
    )
    assert.ifError(child.error)
    assert.equal(child.status, status, args.join(' '))
    const { stdout, stderr } = child
    assert.doesNotMatch(
      stdout + stderr,
      /\x1b|PRIVATE|FAKE_|FIXTURE|secret-helper|FICTIONAL|fixtures|NaN|Infinity/
    )
    assert.equal(status === 0 ? stderr : stdout, '')
    return status === 0 ? stdout : stderr
  }
  return { run, file, home }
}

test('packaged CLI: offline, read-only and safe when redirected', (t) => {
  const { run, file, home } = sandbox(t)
  const before = statSync(file)
  assert.equal(pkg.dependencies, undefined)
  const annual = run(['2026', '--file', file])
  assert.match(annual, /8 条命令 · 3 天活跃/)
  assert.match(annual, /首尾.*6 条/)
  assert.equal(run(['2026', '--play']), annual)
  assert.equal(run(['2026', '-p', '-f', file, '--no-color']), annual)
  assert.equal(run(['2026', '--plain']), annual)
  assert.match(run(['2025']), /1 条命令/)
  assert.match(run(['--all']), /有效 10 条/)
  assert.match(run(['--doctor']), /11 条.*9.*1.*1/)
  assert.match(run(['2026', '--top', '20']), /git +3 条 +37.5%/)
  assert.match(run(['--all', '-t', '1']), /git +4 条 +40.0%/)
  assert.match(run(['2026', '--ai']), /3 条调用记录 · 2 个相伴日/)
  assert.match(run(['2026', '--heatmap']), /2026-01-02 +2 条/)
  assert.match(run(['2026', '-s']), /37.5%/)
  assert.doesNotMatch(run(['2026', '--share']), /\d\d:\d\d|codex|claude/)
  assert.match(run(['2024']), /没有留存/)
  assert.equal(statSync(file).mtimeMs, before.mtimeMs)
  assert.deepEqual(readFileSync(file), readFileSync(samplePath('annual')))
  assert.deepEqual(readdirSync(home), ['PRIVATE_SOURCE'])
})

test('a closed downstream pipe never prints a stack or local path', async (t) => {
  const { home, file } = sandbox(t)
  const child = spawn(process.execPath, [bin, '2026', '--play', '--file', file], {
    env: { HOME: home, HISTFILE: file, TZ: 'Asia/Shanghai' },
    cwd: home,
    timeout: 5000
  })
  const closed = once(child, 'close')
  let err = ''
  child.stderr.on('data', (chunk) => {
    err += chunk
  })
  child.stdout.destroy()
  const [status] = await closed
  assert.equal(status, 1)
  assert.ok(!err.includes('EPIPE') && !err.includes('file:') && !err.includes(home))
})

test('no argument, relative scopes and private records in every output', (t) => {
  const { run, file } = sandbox(t)
  const stamp = ': ' + Math.floor(Date.now() / 1000) + ':0;'
  writeFileSync(
    file,
    [
      '/PRIVATE_PATH/PRIVATE_TOOL',
      'codex resume SESSION_FIXTURE',
      'claude -p "PROMPT_FIXTURE"',
      'git \x1b]0;PRIVATE\x07',
      'PRIVATE_TOOL TOKEN_FIXTURE',
      'PRIVATE_TOOL'
    ]
      .map((s) => stamp + s)
      .join('\n')
  )
  assert.match(run([]), /今天.*6 条/)
  assert.match(run(['--today']), /今天.*6 条/)
  assert.match(run(['--year']), /其他 3 条/)
  assert.match(run(['--today', '--ai']), /2 条调用/)
  assert.match(run(['--today', '--top', '20']), /git/)
  assert.match(run(['--play']), /幕间/)
  assert.match(run(['--doctor']), /6 条/)
  assert.match(run(['--share']), /6 条命令/)
})

test('usage, version, unsupported combinations, restricted source and explicit missing file', (t) => {
  const { run, home } = sandbox(t)
  const absent = join(home, 'PRIVATE_MISSING')
  assert.match(run(['-v'], 0, absent), new RegExp(pkg.version))
  assert.equal(run(['-v']), run(['--version']))
  const usage = run(['-h'], 0, absent)
  assert.equal(usage, run(['--help']))
  for (const option of [
    'today',
    'year',
    'all',
    'top',
    'ai',
    'heatmap',
    'play',
    'share',
    'file',
    'doctor',
    'plain',
    'no-color'
  ]) {
    assert.ok(usage.includes('--' + option))
  }
  for (const flags of [
    ['--share', '-p'],
    ['-p', '-t', '1'],
    ['--all', '--play'],
    ['--today', '--heatmap'],
    ['--share', '--today'],
    ['--year', '2026'],
    ['--doctor', '--ai'],
    ['--PRIVATE'],
    ['--top', '0'],
    ['--file']
  ])
    assert.match(run(flags, 2), /--help/)
  assert.match(run(['--doctor'], 1, absent), /权限/)
  assert.match(run(['--file', absent], 1, absent), /无法读取指定/)
  assert.match(usage, /管道.*纯文本/)
  assert.match(usage, /HISTFILE/)
})

test('CLI enforces the declared Node.js minimum even when import.meta.main is available', (t) => {
  const { home } = sandbox(t)
  for (const [version, supported] of [
    ['22.23.1', false],
    ['23.11.1', false],
    ['24.1.9', false],
    ['24.2.0', true],
    ['24.10.0', true],
    ['25.0.0', true]
  ] as const) {
    const hook = `Object.defineProperty(process.versions, 'node', {value: '${version}'})`
    const result = spawnSync(
      process.execPath,
      ['--import', 'data:text/javascript,' + encodeURIComponent(hook), bin, '--version'],
      { env: { HOME: home }, cwd: home, encoding: 'utf8', timeout: 5000 }
    )
    assert.ifError(result.error)
    assert.equal(result.status, supported ? 0 : 1, version)
    assert.equal(result.stdout.trim(), supported ? 'cmdfilm ' + pkg.version : '')
    assert.equal(result.stderr.trim(), supported ? '' : `需要 Node.js 24.2 或更高版本，当前为 v${version}。`)
  }
})

test('a Node.js without import.meta.main reports the version instead of exiting silently', (t) => {
  const { home } = sandbox(t)
  // Reproduce the older runtime by removing the property before the entry body runs.
  const hook = `
    import { registerHooks } from 'node:module'
    registerHooks({
      load(url, context, next) {
        const result = next(url, context)
        if (!url.endsWith('/dist/cli/main.js')) return result
        const source = String(result.source).replace('\\n', '\\ndelete import.meta.main;')
        return { ...result, source }
      }
    })`
  const child = spawnSync(
    process.execPath,
    ['--import', 'data:text/javascript,' + encodeURIComponent(hook), bin, '--version'],
    { env: { HOME: home }, cwd: home, encoding: 'utf8', timeout: 5000 }
  )
  assert.ifError(child.error)
  assert.equal(child.stdout, '')
  assert.ok(child.stderr.includes('24.2') && child.stderr.includes(process.version), child.stderr)
  assert.equal(child.status, 1)
})
