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
  assert.deepEqual(names, ['git', 'pnpm', 'node', 'echo', null, null, null])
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
