import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { linkSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { candidates } from '../src/history/source.ts'
import { decode, type Shell } from '../src/history/formats.ts'
import { scanHistory } from '../src/history/classify.ts'

function setup(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), 'cmdfilm-private-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const env = {
    HOME: home, USERPROFILE: home, TZ: 'UTC', SHELL: '/bin/bash', HISTFILE: '',
    APPDATA: join(home, 'roaming'), XDG_DATA_HOME: join(home, 'data')
  }
  function write(name: string, data: string) {
    const path = join(home, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, data)
    return path
  }
  function run(args: string[], input = '', code = 0) {
    const result = spawnSync(process.execPath, ['dist/cli/main.js', ...args], {
      env, input, encoding: 'utf8', timeout: 5000
    })
    assert.ifError(result.error)
    assert.equal(result.status, code, result.stderr)
    assert.doesNotMatch(result.stdout + result.stderr, /private|SESSION|SECRET|\\Users|\x1b/)
    return code ? result.stderr : result.stdout
  }
  return { env, run, write, home }
}

test('merge five histories once per inode with independent decoders and date scopes', (t) => {
  const { env, run, write, home } = setup(t)
  const bash = write('.bash_history', 'pwd\n#1767319200\ngit log\n#1767319210\ncodex resume SESSION')
  env.HISTFILE = join(home, 'private')
  linkSync(bash, env.HISTFILE)
  write('.zsh_history', ': 1767319200:0;git log\n: 1767319201:0;ls\\')
  write('data/fish/fish_history', '- cmd: git status\n  when: 1767405600\n  paths:\n    - SECRET\n')
  const psDir = process.platform === 'win32'
    ? 'roaming/Microsoft/Windows/PowerShell'
    : 'data/powershell'
  write(psDir + '/PSReadLine/ConsoleHost_history.txt',
    '\uFEFFGet-ChildItem SECRET\r\n& "C:\\Users\\private\\Git.exe" log\r\n')
  write('.cmd_history', 'DIR\r\nCODEX.CMD exec SECRET')
  const doctor = run(['--doctor'])
  assert.match(doctor, /5 份历史/)
  assert.match(doctor, /共 10 条 · 有时间 4 · 无时间 5 · 跳过 1/)
  for (const name of ['Zsh', 'Bash', 'Fish', 'PowerShell', 'CMD']) assert.ok(doctor.includes(name))
  assert.match(run(['2026']), /4 条命令 · 2 天活跃/)
  assert.match(run(['--all', '--top', '10']), /git +4 条/)
  assert.match(run(['--all', '--ai']), /2 条调用记录 · 1 个相伴日/)
  assert.match(run(['--shell', 'bash', '--all']), /有效 3 条/)
  assert.match(run(['--shell', 'fish', '2026']), /1 条命令/)
  assert.match(run(['--shell', 'pwsh']), /get-childitem +1 条/)
  assert.match(run(['--shell', 'cmd']), /dir +1 条/)
  assert.match(run(['--all', '-f', bash]), /有效 3 条/)
})

test('CMD pipe takes precedence over saved history and never assigns dates', (t) => {
  const { run, write } = setup(t)
  assert.match(run(['--shell', 'cmd'], '', 1), /doskey/)
  write('.cmd_history', 'ls')
  const input = 'DIR\r\nC:\\Users\\private\\GIT.EXE log\r\nCodex.cmd exec SECRET\r\n'
  const report = run(['--shell', 'cmd'], input)
  assert.match(report, /有效 3 条/)
  assert.match(report, /git +1 条/)
  assert.match(run(['--shell', 'cmd', '--ai'], input), /无时间戳 1 条/)
  assert.match(run(['--shell', 'cmd', '--top', '2'], input), /前 2 名/)
  assert.match(run(['--shell', 'cmd', '--all', '--ai'], input), /无时间戳 1 条/)
  assert.match(run(['--shell', 'cmd', '2026'], input), /缺少时间/)
  const file = write('private', 'GIT.exe diff')
  assert.match(run(['--shell', 'cmd', '-f', file], input), /有效 1 条/)
  assert.match(run(['--shell', 'unknown'], '', 2), /参数无效/)
})

test('content detection, manual override, and no implicit fallback to another shell', (t) => {
  const { run, write } = setup(t)
  const file = write('private', 'ls\n#1767319200\ngit log')
  assert.match(run(['--doctor', '-f', file]), /Bash · 有时间 1 · 无时间 1/)
  assert.match(run(['--doctor', '--shell', 'cmd', '-f', file]), /CMD · 有时间 0 · 无时间 3/)
  write('.bash_history', 'pwd\ngit')
  assert.match(run([]), /有效 2 条/)
  assert.match(run(['--shell', 'fish'], '', 1), /找不到/)
})

test('multiline, metadata and invalid timestamps stay inside their own records', async () => {
  const rows = await Array.fromAsync(decode({
    format: 'bash', lines: ['ls', '#10', 'echo "one', 'two"', '#11', '#999999999999', 'pwd', '#12']
  }))
  assert.deepEqual(rows.map(r => r.kind), ['undated', 'dated', 'broken', 'broken', 'broken'])
  assert.equal(rows[1]?.kind === 'dated' && rows[1].body, 'echo "one\ntwo"')
  const fish = await Array.fromAsync(decode({
    format: 'fish', lines: ['- cmd: ls |\\ncat', '  when: 10', '  paths:', '    - pwd',
      '- cmd: git', '  when: invalid', '- cmd: pwd']
  }))
  assert.deepEqual(fish.map(r => r.kind), ['dated', 'broken', 'undated'])
  assert.equal(fish[0]?.kind === 'dated' && fish[0].body, 'ls |\ncat')
  const ps = await Array.fromAsync(decode({ format: 'powershell', lines: ['git |`', 'cat', 'ls`'] }))
  assert.deepEqual(ps.map(r => r.kind), ['undated', 'broken'])
})

test('custom history format overrides login shell and unreadable sources are reported', (t) => {
  const { run, env, write, home } = setup(t)
  env.HISTFILE = write('private', '- cmd: pwd\n  when: 1767319200\n')
  mkdirSync(join(home, '.zsh_history'))
  write('.bash_history', 'ls')
  assert.match(run(['--doctor']), /1 个历史文件无法读取/)
  assert.match(run(['--shell', 'fish', '--doctor']), /Fish · 有时间 1/)
  assert.match(run(['--shell', 'bash', '--all']), /有效 1 条/)
})

test('Windows separates redirected AppData, native profile and Git Bash HOME', () => {
  const env = {
    HOME: 'D:\\Git Home', USERPROFILE: 'C:\\Users\\小明', APPDATA: 'E:\\Roaming',
    SHELL: 'C:\\Program Files\\Git\\bin\\bash.exe'
  }
  const paths = candidates(env, undefined, 'win32').map(([, path]) => path)
  assert.equal(paths[0], 'D:\\Git Home\\.bash_history')
  assert.ok(paths.includes('C:\\Users\\小明\\.bash_history'))
  assert.ok(paths.includes('C:\\Users\\小明\\.cmd_history'))
  const base = 'E:\\Roaming\\Microsoft\\Windows\\PowerShell\\PSReadLine\\'
  assert.ok(paths.includes(base + 'ConsoleHost_history.txt'))
  assert.ok(paths.includes(base + 'Visual Studio Code Host_history.txt'))
  assert.ok(paths.includes('E:\\Roaming\\Microsoft\\PowerShell\\PSReadLine\\ConsoleHost_history.txt'))
  assert.ok(!paths.some(path => path.includes('.local\\share\\powershell')))
})

test('Windows falls back to the native profile when APPDATA is missing', () => {
  const env = { HOMEDRIVE: 'C:', HOMEPATH: '\\Users\\User', HOME: 'D:\\Git' }
  const paths = candidates(env, 'powershell', 'win32')
  assert.deepEqual(paths[0], [
    'powershell',
    'C:\\Users\\User\\AppData\\Roaming\\Microsoft\\Windows\\PowerShell\\PSReadLine\\ConsoleHost_history.txt'
  ])
  assert.ok(paths.every(([shell]) => shell === 'powershell'))
  assert.deepEqual(candidates({ HOME: '/home/user' }, 'powershell', 'linux')[0], [
    'powershell', '/home/user/.local/share/powershell/PSReadLine/ConsoleHost_history.txt'
  ])
})

test('Zsh history is found under the default names of common setups', (t) => {
  const { run, env, write, home } = setup(t)
  const dotdir = join(home, 'dotdir')
  write('.histfile', ': 1767319200:0;git log')
  assert.match(run(['--doctor']), /1 份历史\nZsh · 有时间 1/)
  write('.zhistory', 'ls |\\\ncat')
  Object.assign(env, { ZDOTDIR: dotdir })
  write('dotdir/.zhistory', 'pwd')
  const doctor = run(['--doctor', '--shell', 'zsh'])
  assert.match(doctor, /3 份历史/)
  assert.match(doctor, /共 3 条 · 有时间 1 · 无时间 2 · 跳过 0/)
})

test('a missing history explains how to pass an unexported HISTFILE', (t) => {
  const { run } = setup(t)
  assert.match(run([], '', 1), /找不到历史文件.*cmdfilm -f "\$HISTFILE"/)
  assert.match(run(['--shell', 'zsh'], '', 1), /HISTFILE/)
  assert.doesNotMatch(run(['--shell', 'fish'], '', 1), /HISTFILE/)
})

test('filter an exported HISTFILE by content before trusting its filename', (t) => {
  const { run, env, write } = setup(t)
  env.SHELL = '/bin/zsh'
  env.HISTFILE = write('.histfile', '#1767319200\ngit log')
  for (const args of [[], ['--shell', 'bash']]) {
    assert.match(run(['--doctor', ...args]), /1 份历史\nBash · 有时间 1/)
  }
  assert.match(run(['--doctor', '--shell', 'zsh'], '', 1), /找不到历史文件/)
  env.HISTFILE = write('custom.bash_history', ': 1767319200:0;pwd')
  assert.match(run(['--doctor', '--shell', 'zsh']), /1 份历史\nZsh · 有时间 1/)
})

test('an undated .histfile exported by Bash is counted once and only for Bash', (t) => {
  const { run, env, write } = setup(t)
  env.HISTFILE = write('.histfile', 'pwd\nls')
  assert.match(run(['--doctor']), /1 份历史\nBash · 有时间 0 · 无时间 2/)
  assert.match(run(['--shell', 'bash', '--all']), /有效 2 条/)
  assert.match(run(['--shell', 'zsh', '--doctor'], '', 1), /找不到历史文件/)
  assert.match(run(['--shell', 'zsh', '--doctor', '-f', env.HISTFILE]), /Zsh · 有时间 0 · 无时间 2/)
})

test('undated Zsh and Bash histories explain how to enable timestamps', (t) => {
  const { run, write } = setup(t)
  const zsh = /Zsh.*setopt EXTENDED_HISTORY/
  const bash = /Bash.*HISTTIMEFORMAT=/
  const zshFile = write('.zsh_history', 'git log')
  for (const args of [['--doctor'], ['2026'], ['--today'], []]) {
    const out = run([...args, '-f', zshFile])
    assert.match(out, zsh, args.join())
    assert.doesNotMatch(out, bash)
  }
  write('.bash_history', 'ls')
  assert.match(run(['--doctor']), zsh)
  const doctor = run(['--doctor'])
  assert.match(doctor, bash)
  assert.match(doctor, /Bash.*重写.*旧命令/)
  assert.doesNotMatch(doctor, /只对新命令生效/)
})

test('Zsh setup advice explains the startup file under ZDOTDIR without revealing its value', (t) => {
  const { run, env, home, write } = setup(t)
  Object.assign(env, { ZDOTDIR: join(home, 'SECRET') })
  write('SECRET/.zhistory', 'pwd')
  for (const args of [['--doctor'], ['2026'], ['--all']]) {
    const out = run(args)
    assert.match(out, /\$ZDOTDIR\/\.zshrc/)
    assert.match(out, /setopt EXTENDED_HISTORY/)
  }
})

test('timestamp advice is limited to shells that can act on it', (t) => {
  const { run, write } = setup(t)
  const advice = /EXTENDED_HISTORY|HISTTIMEFORMAT/
  write('.zsh_history', 'ls\n: 1767319200:0;git log')
  write('.cmd_history', 'dir')
  assert.doesNotMatch(run(['--doctor']), advice)
  assert.doesNotMatch(run(['--shell', 'cmd', '--doctor']), advice)
  write('.bash_history', 'ls')
  assert.match(run(['--doctor']), /HISTTIMEFORMAT/)
  assert.doesNotMatch(run(['--all']), advice)
})

async function commands(format: Shell, lines: string[]) {
  const names: (string | null)[] = []
  async function* files() {
    yield { format, lines }
  }
  let ai = 0
  await scanHistory({ files: files(), diagnostics: { unreadable: 0 } }, (e) => {
    names.push(e.command)
    ai += e.ai.length
  })
  return { names, ai }
}

test('Zsh stores some bytes of Chinese folder names escaped', (t) => {
  const { run, write, home } = setup(t)
  mkdirSync(join(home, '文档/项目'), { recursive: true })
  // Written by a real Zsh for: ~/文档/项目
  const stored = Buffer.from(
    '7e2fe683b683a7e68381a32fe98381b9e783bbae'.replace(/^/, Buffer.from(': 1767319200:0;').toString('hex')),
    'hex'
  )
  writeFileSync(write('.zsh_history', ''), stored)
  assert.match(run(['--all', '--top', '3']), /cd +1 条/)
  // Imported histories can hold ordinary UTF-8.
  write('.zsh_history', ': 1767319200:0;~/文档/项目')
  assert.match(run(['--all', '--top', '3']), /cd +1 条/)
  write('.zsh_history', '')
  write('.bash_history', '~/文档/项目')
  assert.match(run(['--all', '--top', '3']), /cd +1 条/)
})

test('CMD and PowerShell accept arguments glued to a command and bare drives', async () => {
  const lines = ['cd..', 'cd\\', 'cd\\Users\\PRIVATE', 'DIR/w', 'echo.', 'D:', 'd:\\', "echo don't", 'more.com x']
  const names = ['cd', 'cd', 'cd', 'dir', 'echo', 'cd', 'cd', 'echo', 'more']
  assert.deepEqual((await commands('cmd', lines)).names, names)
  assert.deepEqual((await commands('powershell', ['cd..', 'D:', '.\\run.ps1'])).names, ['cd', 'cd', null])
  assert.deepEqual((await commands('zsh', ['D:', 'dir/w'])).names, [null, null])
  assert.deepEqual(await commands('cmd', ['cd.. && claude', 'D: && codex exec "x"']), {
    names: ['cd', 'cd'],
    ai: 2
  })
})

test('escaped quotes never hide the command or its AI call', async () => {
  assert.deepEqual(await commands('fish', ["- cmd: claude -p 'it\\\\'s'", "- cmd: git commit -m 'it\\\\'s' | cat"]), {
    names: ['claude', 'git'],
    ai: 1
  })
  assert.deepEqual(await commands('zsh', ["claude -p $'it\\'s'", 'git log "unfinished', '"unfinished']), {
    names: ['claude', 'git', null],
    ai: 1
  })
  // A backslash is an ordinary character between single quotes in Zsh and Bash.
  assert.deepEqual((await commands('bash', ["echo 'a\\' && claude"])).ai, 1)
})

test('Zsh precommand modifiers are not the command', async () => {
  const lines = ['noglob curl x', 'nocorrect rm x', 'builtin cd x']
  assert.deepEqual((await commands('zsh', lines)).names, ['curl', 'rm', 'cd'])
})
