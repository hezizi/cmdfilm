import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { buildAnnualReport } from '../src/report/annual.ts'
import { samplePath, clock, fixture } from './samples.ts'
import { cli } from './harness.ts'

const cal = localCalendar(clock, 'Asia/Shanghai')
test('F05: filter management verbs, not option values or prompt text', async () => {
  const queries = [
    'codex -m example login',
    'codex --config x=y mcp list',
    'claude --model example doctor',
    'gemini --model example extensions list',
    'pi -p --model example',
    'pi --print --mode rpc'
  ]
  assert.equal((await aggregate(queries, 'all', cal)).ai.total, 0)
  const calls = await aggregate(
    [
      'claude -p "help"',
      'gemini --prompt "update"',
      'pi -p "status"',
      'codex exec review',
      'codex --model example resume --last'
    ],
    'all',
    cal
  )
  assert.deepEqual(calls.ai.modes, { interactive: 0, resume: 1, task: 3, review: 1 })
})

test('a management command cannot be promoted by trailing task flags', async () => {
  const queries = [
    'claude mcp add demo -- docker run -p 8080:80 demo',
    'claude mcp add demo --print',
    'pi install demo --mode json',
    'pi --mode json install demo',
    'gemini --delete-session 1',
    'pi -- --print fake'
  ]
  assert.equal((await aggregate(queries, 'all', cal)).ai.total, 0)
  const regular = await aggregate(
    ['claude -- -p', 'codex -- --help', 'gemini -p "help"'],
    'all',
    cal
  )
  assert.deepEqual(regular.ai.modes, { interactive: 2, resume: 0, task: 1, review: 0 })
})

test('simple compound calls and management verbs survive physical line breaks', async () => {
  const s = await aggregate(
    [
      'git diff |\\',
      '  claude -p "check"',
      'git status &&\\',
      '  gemini -p "review"',
      'codex \\\\',
      ' login'
    ],
    'all',
    cal
  )
  assert.equal(s.stats.total, 3)
  assert.equal(s.stats.rank[0]?.count, 2)
  assert.deepEqual(s.ai.modes, { interactive: 0, resume: 0, task: 2, review: 0 })
})

test('earliest tool follows timestamp and file order, not the annual ranking', async () => {
  const s = await aggregate(
    [
      ': 1767196802:0;claude',
      ': 1767196801:0;codex',
      ': 1767196801:0;claude',
      ': 1767319200:0;claude'
    ],
    2026,
    cal
  )
  assert.match(JSON.stringify(buildAnnualReport(s)), /最早留存 · Codex/)
})

test('F05: four supported tools, one call per simple segment, fixed priority', async () => {
  const lines = [
    'codex',
    '/tmp/codex resume --last',
    'codex exec "test"',
    'codex review',
    'claude',
    'env KEY=secret claude -c -p "query"',
    'command claude -r',
    'gemini -i "query"',
    'gemini -r latest',
    'gemini -p "query"',
    'pi --mode json query',
    'pi --print query',
    'pi -p "test"',
    'git diff | claude -p "query"',
    'codex && claude'
  ]
  const { stats, ai } = await aggregate(lines, 'all', cal)
  assert.equal(stats.total, 15)
  assert.equal(ai.total, 16)
  assert.equal(ai.undated, 16)
  assert.equal(ai.days, 0)
  assert.equal(ai.leaders.length, 0)
  assert.deepEqual(ai.modes, { interactive: 5, resume: 3, task: 7, review: 1 })
  assert.equal(ai.tools.length, 4)
})

test('F05: no false triggers for metadata, scripts or nested commands', async () => {
  const lines = [
    'pi',
    'pi --mode rpc',
    'pi -p',
    'codex --version',
    'codex login',
    'claude --help',
    'claude mcp list',
    'gemini extensions',
    'gemini update',
    'cc',
    'echo codex',
    'echo "test && claude"',
    'npm install -g @openai/codex',
    'which claude',
    'git log # && codex',
    '$(codex)',
    'echo "$(claude)"',
    'codex auth login'
  ]
  const { ai } = await aggregate(lines, 'all', cal)
  assert.equal(ai.total, 0)
})

test('union of dates, companion ranking, ties and optional interlude', async () => {
  const data = await aggregate(fixture('annual'), 2026, cal)
  assert.deepEqual([data.ai.total, data.ai.days, data.ai.multi], [3, 2, 1])
  assert.deepEqual(data.ai.leaders, ['Claude Code'])
  assert.equal(data.stats.total, 8)
  assert.equal(buildAnnualReport(data).chapters[5]?.id, 'ai')
  const ties = await aggregate([': 1767319200:0;codex && claude'], 2026, cal)
  assert.equal(ties.ai.leaders.length, 2)
  assert.equal(ties.ai.multi, 1)
  const one = await aggregate([': 1767319200:0;codex'], 2026, cal)
  assert.equal(buildAnnualReport(one).chapters.filter((c) => c.id === 'ai').length, 1)
  const no = await cli(['2026', '--ai', '-f', samplePath('trends')])
  assert.match(no.out, /未发现/)
  const yes = await cli(['2026', '--ai', '-f', samplePath('annual')])
  assert.match(yes.out, /66.7%/)
  assert.match(yes.out, /Claude Code/)
  assert.match(yes.out, /Claude Code　2 条[^\n]*\n交互 1 · 恢复 0 · 单次 1 · 审查 0/)
  assert.match(yes.out, /Codex　1 条[^\n]*\n交互 0 · 恢复 1 · 单次 0 · 审查 0/)
  assert.ok(!yes.out.includes('FICTIONAL'))
})
