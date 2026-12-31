import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { buildAnnualReport } from '../src/report/annual.ts'
import { buildShareReport } from '../src/report/share.ts'
import { layoutScreens } from '../src/play/screens.ts'
import { columns, renderTerminal } from '../src/render/terminal.ts'
import { frame } from '../src/play/motion.ts'
import { quizGame } from '../src/play/quiz.ts'
import { portrait } from '../src/report/portrait.ts'
import { fixture, clock } from './samples.ts'

const calendar = localCalendar(clock, 'Asia/Shanghai')
const row = (day: number, cmd: string) => ': ' + Date.UTC(2026, 0, day, 16) / 1000 + ':0;' + cmd

test('portrait explains the keyword and counts co-occurrence only once per day', async () => {
  const lines = Array.from({ length: 6 }, (_, i) => row(i + 1, 'git diff'))
  const data = await aggregate([...lines, row(1, 'ls'), row(1, 'ls'), row(2, 'ls')], 2026, calendar)
  const p = portrait(data)
  assert.equal(p.word, '夜色')
  assert.equal(p.pairs[0]?.joint, 2)
  assert.deepEqual(p.pairs[0]?.right.counts.slice(0, 2), [3, 3])
  assert.equal(p.days[0]?.count, 3)
  assert.equal(buildShareReport(data).portrait, undefined)
  assert.doesNotMatch(renderTerminal(buildShareReport(data), 80, false), /夜色|关键词/)
})

test('a single unrecognized command still has its own film and cannot leak into a scene or quiz', async () => {
  const data = await aggregate([row(1, '/PRIVATE_PATH/PRIVATE_TOOL --key SECRET')], 2026, calendar)
  const report = buildAnnualReport(data)
  assert.equal(report.portrait?.word, '初见')
  assert.equal(report.portrait?.pairs.length, 0)
  const list = layoutScreens(report, 40, 16, true)
  assert.ok(list.some((s) => s.scene === 'rewind'))
  assert.ok(list.some((s) => s.scene === 'keyword'))
  assert.equal(list.at(-1)?.scene, 'credits')
  assert.ok(!list.some((s) => s.scene === 'duel'))
  const game = quizGame(data)
  game.press('g')
  assert.doesNotMatch(
    JSON.stringify([game.question(), report, list.map((s) => s.lines(1))]),
    /PRIVATE|SECRET/
  )
})

test('ties are skipped and the annual game counts answers only once, never skipped rounds', async () => {
  const data = await aggregate(fixture('annual'), 2026, calendar)
  const game = quizGame(data)
  game.arrive('focus')
  assert.equal(game.question(), undefined)
  game.arrive('cast')
  game.press('enter')
  assert.equal(game.score(), '0 / 1')
  game.press('enter')
  game.arrive('cast')
  assert.equal(game.question(), undefined)
  game.press('g')
  while (game.question()) game.press('space')
  assert.equal(game.score(), '0 / 1')
  game.reset()
  assert.equal(game.score(), undefined)
})

test('all scenes handle minimum, intermediate and large layouts with long command names', async () => {
  const data = await aggregate(
    Array.from({ length: 60 }, (_, i) =>
      [
        'get-childitem',
        'set-location',
        'get-content',
        'docker-compose',
        'claude',
        'codex',
        'gemini',
        'pi',
        'opencode',
        'cline',
        'grok',
        'omp',
        'agy'
      ].map((c) => row(i + 1, c))
    ).flat(),
    2026,
    calendar
  )
  const report = buildAnnualReport(data)
  for (const [cols, rows] of [
    [40, 16],
    [41, 17],
    [51, 19],
    [60, 20],
    [80, 24],
    [120, 32]
  ] as const) {
    const list = layoutScreens(report, cols, rows, true)
    const stars = list.find((s) => s.scene === 'constellation')!.lines(1)
    assert.ok(stars.length <= rows - 6, 'constellation ' + cols + '×' + rows)
    assert.doesNotMatch(stars.join(''), /undefined/)
    for (const [index, s] of list.entries()) {
      for (const elapsed of [0, 320, 2000]) {
        const state = {
          index,
          help: false,
          exit: null,
          animating: !!s.effect,
          cursor: s.steps ? s.steps - 1 : undefined
        }
        const view = frame(list, state, cols, rows, true, elapsed, '5 / 5')
        assert.equal(view.text.split('\r\n').length, rows - 1, s.title)
        for (const line of view.text.split('\r\n'))
          assert.ok(columns(line) <= cols - 2, s.title + ' ' + line)
      }
    }
  }
})
