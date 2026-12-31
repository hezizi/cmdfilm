import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scanHistory, type SafeEvent } from '../src/history/classify.ts'
import { fixture } from './samples.ts'

test('count the leading executable once, dropping wrappers and paths', async () => {
  const rows: SafeEvent[] = []
  const result = await scanHistory(fixture('annual'), (e) => rows.push(e))
  assert.deepEqual([result.dated, result.undated, result.broken], [9, 1, 1])
  assert.equal(rows[1]?.command, 'git')
  assert.equal(rows[7]?.command, null)
  assert.equal(rows.length, 10)
  const names: (string | null)[] = []
  await scanHistory(
    [
      'K=value git diff',
      'env A="space here" /tmp/bin/pnpm dev',
      'command node script',
      'echo git',
      '$(echo git)',
      'pi',
      'alias-secret'
    ],
    (e) => names.push(e.command)
  )
  assert.deepEqual(names, ['git', 'pnpm', 'node', 'echo', null, 'pi', null])
})

test('known main commands still count when later arguments require shell evaluation', async () => {
  const rows: SafeEvent[] = []
  await scanHistory(
    [
      'git checkout $(git branch --show-current)',
      'git diff && echo $(pwd)',
      'command git log "`codex`"',
      'git$(echo x) diff',
      'echo "$(claude)"'
    ],
    (e) => rows.push(e)
  )
  assert.deepEqual(
    rows.map((r) => r.command),
    ['git', 'git', 'git', null, 'echo']
  )
  assert.ok(rows.every((r) => !r.ai.length))
})

test('F04: only safe fields leave the history boundary', async () => {
  const marks = [
    'PRIVATE_NAME',
    'PRIVATE_PATH',
    'TOKEN_FIXTURE',
    'PROMPT_FIXTURE',
    'SESSION_FIXTURE',
    '\\u001b'
  ]
  const events: SafeEvent[] = []
  const quality = await scanHistory(
    [
      ': 100:0;/PRIVATE_PATH/PRIVATE_NAME TOKEN_FIXTURE',
      'SECRET=TOKEN_FIXTURE codex resume SESSION_FIXTURE',
      'claude -p "PROMPT_FIXTURE"',
      'git \x1b]0;PRIVATE_NAME\x07',
      ': 105:0;PRIVATE_NAME'
    ],
    (e) => events.push(e)
  )
  for (const marker of marks)
    assert.equal(JSON.stringify({ events, quality }).includes(marker), false)
  assert.equal(quality.undated, 3)
  assert.equal(events[0]?.command, null)
  assert.equal(events.at(-1)?.command, null)
})

test('everyday commands are recognised without looking at this machine', async () => {
  const lines = [
    'which node',
    'fnm use 24',
    'sudo apt update',
    'kubectl get pods',
    'terraform plan',
    'gh pr list',
    'uv run main.py',
    'tmux attach',
    'find . -name x',
    'docker-compose up',
    'll',
    'lc',
    'opencode',
    'cline',
    'grok'
  ]
  const names: (string | null)[] = []
  await scanHistory(lines, (e) => names.push(e.command))
  assert.deepEqual(
    names,
    lines.map((l) => l.split(' ')[0])
  )
})

test('an installed command is named only when typed bare, short and printable', async () => {
  const asked: string[] = []
  const installed = (name: string) => {
    asked.push(name)
    return name !== 'typo'
  }
  async function* files() {
    yield {
      format: 'zsh' as const,
      lines: [
        'acme --token SECRET',
        'typo',
        './acme',
        '/PRIVATE/acme',
        'a-very-long-private-name',
        'ac\x1bme',
        '密码',
        'git status'
      ]
    }
  }
  const names: (string | null)[] = []
  await scanHistory({ files: files(), diagnostics: { unreadable: 0 }, installed }, (e) =>
    names.push(e.command)
  )
  assert.deepEqual(names, ['acme', null, null, null, null, null, null, 'git'])
  assert.deepEqual(asked, ['acme', 'typo'])
})

test('typing a folder counts as cd, while a possible script stays unnamed', async () => {
  const asked: string[] = []
  const folder = (path: string) => {
    asked.push(path)
    return path === 'Desktop/PRIVATE' || path === '~/PRIVATE/git'
  }
  const cases: [string, string | null][] = [
    ['~', 'cd'],
    ['..', 'cd'],
    ['...', 'cd'],
    ['../..', 'cd'],
    ['-', 'cd'],
    ['/PRIVATE/', 'cd'],
    ['.. && ls', 'cd'],
    ['Desktop/PRIVATE', 'cd'],
    ['~/PRIVATE/git', 'cd'],
    ['bin/PRIVATE', null],
    ['Desktop/PRIVATE --token SECRET', null],
    ['PRIVATE', null],
    ['$PRIVATE/', null],
    ['.', null]
  ]
  async function* files(format: 'zsh' | 'cmd', lines: string[]) {
    yield { format, lines }
  }
  const scan = async (format: 'zsh' | 'cmd', lines: string[]) => {
    const names: (string | null)[] = []
    const input = { files: files(format, lines), diagnostics: { unreadable: 0 }, folder }
    await scanHistory(input, (e) => names.push(e.command))
    return names
  }
  assert.deepEqual(
    await scan(
      'zsh',
      cases.map(([line]) => line)
    ),
    cases.map(([, name]) => name)
  )
  assert.deepEqual(asked, ['Desktop/PRIVATE', '~/PRIVATE/git', 'bin/PRIVATE'])
  // CMD and PowerShell can't change folder this way.
  assert.deepEqual(await scan('cmd', ['..', 'Desktop/PRIVATE']), [null, null])
})

test('a directory jump preserves subsequent AI calls in the same record', async () => {
  const events: SafeEvent[] = []
  await scanHistory(['.. && codex', 'projects/ && claude -p "PRIVATE"'], (e) => events.push(e))
  assert.deepEqual(events.map((e) => e.command), ['cd', 'cd'])
  assert.deepEqual(events.flatMap((e) => e.ai), [
    { tool: 'Codex', mode: 'interactive' },
    { tool: 'Claude Code', mode: 'task' }
  ])
})
