import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demoHistory } from '../src/cli/demo.ts'
import { parseArgs } from '../src/cli/args.ts'
import { explorer } from '../src/play/explore.ts'
import { drawPage } from '../src/play/motion.ts'
import { director } from '../src/play/studio/director.ts'
import { cast, coverage, optimum, survival } from '../src/play/studio/survival.ts'
import { memory, memoryDeck } from '../src/play/studio/memory.ts'
import { milestones, museum } from '../src/play/studio/museum.ts'
import { tickets } from '../src/play/studio/shuffle.ts'
import { viewport } from '../src/render/viewport.ts'
import { columns } from '../src/render/terminal.ts'
import { aggregate, type Shot, type Summary } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { clock } from './samples.ts'

const cal = localCalendar(clock, 'Asia/Shanghai')
const row = (day: number, cmd: string, hour = 10, i = 0) =>
  ': ' + (Date.UTC(2026, 0, day, hour - 8) / 1000 + i) + ':0;' + cmd
async function sample(lines: Iterable<string>) {
  const reel: Shot[] = []
  const data = await aggregate(lines, 2026, cal, reel)
  return { reel, data }
}

test('demo home offers games, explicit -p opens the film', () => {
  assert.ok(parseArgs(['--demo'], 2026).interactive)
  assert.ok(parseArgs(['--demo', '-p'], 2026).play)
})

test('director removes the union of overlapping cuts and recomputes endpoints, streak, modes and ranks', async () => {
  const { data, reel } = await sample([
    row(1, 'git diff && codex exec SECRET', 23),
    row(2, 'git'),
    row(2, 'git', 11),
    row(3, 'claude -p PRIVATE', 4),
    row(4, 'ls'),
    row(5, 'pnpm'),
    row(6, '/PRIVATE/SECRET', 5),
    row(395, 'git'),
    'echo PRIVATE'
  ])
  assert.equal(reel.length, 7)
  assert.doesNotMatch(JSON.stringify(reel), /SECRET|PRIVATE|diff/)
  const movies: Summary[] = []
  const editor = director(data, reel, false, (film) => movies.push(film))
  const run = (...keys: string[]) => {
    for (const key of keys) editor.press(key)
  }
  run('space', 'return', 'down', 'space', 'return')
  assert.equal(movies[0]!.ai.total, 1)
  assert.equal(movies[0]!.ai.modes.task, 1)
  assert.equal(movies[0]!.stats.first!.date, '2026-01-03')
  assert.equal(movies[1]!.stats.total, 3)
  assert.equal(movies[1]!.stats.streak!.count, 3)
  assert.equal(movies[1]!.stats.rank[0]!.name, 'ls')
  assert.equal(movies[1]!.ai.total, 0)
  run('down', 'space', 'down', 'space', 'return')
  assert.equal(movies[2]!.stats.total, 2)
  assert.equal(movies[2]!.stats.first!.command, 'pnpm')
  assert.equal(movies[2]!.stats.unknown, 1)
  run('tab')
  assert.match(editor.page(36, 10).content.join(' '), /整天剪去/)
  run('tab', 'r', 'return')
  assert.equal(movies.length, 3)
  run('z', 'return')
  assert.deepEqual(movies[3], movies[2])
  assert.equal(data.stats.total, 7)
  assert.equal(data.ai.total, 2)
})

test('empty cuts stay editable and never launch an empty report', async () => {
  const { data, reel } = await sample([row(1, 'git')])
  const editor = director(data, reel, false, () => assert.fail())
  editor.press('space')
  editor.press('enter')
  assert.match(editor.page(36, 10).content.join(' '), /留白/)
  editor.press('z')
  assert.match(editor.page(36, 10).page, /剪去 0 条/)
})

test('exact coverage beats greedy choices, counts overlapping days once and includes the 366th bit', async () => {
  const actors = [
    { name: 'git', days: 6, mask: 0b011011011n },
    { name: 'ls', days: 3, mask: 0b000000111n },
    { name: 'cd', days: 3, mask: 0b000111000n },
    { name: 'vim', days: 3, mask: 0b111000000n }
  ]
  assert.equal(coverage(actors.slice(0, 3)), 8)
  assert.equal(optimum(actors).score, 9)
  assert.deepEqual(
    optimum(actors).team.map((a) => a.name),
    ['ls', 'cd', 'vim']
  )
  const data = await aggregate(
    Array.from(
      { length: 366 },
      (_, i) => ': ' + Date.UTC(2024, 0, i + 1) / 1000 + ':0;' + (i === 365 ? 'git' : 'cd')
    ),
    2024,
    cal
  )
  assert.equal(optimum(cast(data.stats)).score, 366)
})

test('demo has a real trade-off, permits a single swap and awards all optimal ties', async () => {
  const { data } = await sample(demoHistory())
  const actors = cast(data.stats)
  const best = optimum(actors)
  assert.ok(best.score > coverage(actors.slice(0, 3)))
  assert.ok(best.score < data.stats.days.length)
  let wins = 0
  const game = survival(data.stats, false, () => wins++)
  const run = (...keys: string[]) => {
    for (const key of keys) game.press(key)
  }
  const screen = () => game.page(76, 18).content.join(' ')
  run('enter')
  assert.match(screen(), /还差 3 位/)
  run('space', 'down', 'space', 'down', 'space', 'enter')
  assert.match(screen(), /距离最优/)
  run('enter', 'down')
  assert.match(screen(), /换入 \+24 天/)
  run('3', 'enter')
  assert.match(screen(), /最佳选角/)
  assert.equal(wins, 1)
  run('n')
  assert.match(screen(), /只留 2 位/)
  run('r')
  assert.match(screen(), /覆盖  0/)
  const tied = await sample(['git', 'cd', 'ls', 'vim'].map((s) => row(2, s)))
  const tie = survival(tied.data.stats, false, () => wins++)
  for (const k of ['end', 'space', 'up', 'space', 'up', 'space', 'enter']) tie.press(k)
  assert.equal(wins, 2)
})

test('memory only uses consecutive records within one file and day, predicting from the past', async () => {
  const { reel } = await sample(
    ['git', 'ls', 'git', 'cd', 'git', 'cd', 'git', 'cd'].map((c, i) => row(1, c, 9, i))
  )
  const names = ['git', 'ls', 'cd']
  const q = memoryDeck(reel.slice(0, 4), names)[0]!
  assert.equal(q.answer, 'cd')
  assert.equal(q.guess, 'ls')
  assert.equal(new Set(q.options).size, 3)
  assert.ok(q.options.includes(q.answer))
  for (const patch of [
    { source: 1 },
    { command: null },
    { date: '2026-01-02' },
    { order: 20 },
    { seconds: 0 }
  ]) {
    assert.equal(
      memoryDeck(
        reel.slice(0, 4).map((s, i) => (i === 2 ? { ...s, ...patch } : s)),
        names
      ).length,
      0
    )
  }
  const game = memory(reel, names, false, () => assert.fail())
  for (let i = 0; i < 3; i++) {
    const page = game.page(36, 10)
    const wrong = page.content.find((l) => /\d  ls$/.test(l))!
    game.press(wrong.match(/\d/)![0])
    assert.match(game.page(36, 10).content.join(' '), /失去一颗心/)
    game.press('return')
  }
  assert.equal(game.page(36, 10).page, '本局结束')
  game.press('r')
  assert.match(game.page(36, 10).page, /♥♥♥/)
})

test('badges and tickets use local dates and observed gaps, never a gap after the last record', async () => {
  const { data, reel } = await sample([
    ...Array.from({ length: 30 }, (_, i) => row(i + 1, 'codex', 23)),
    row(1, 'ls'),
    row(1, 'ls'),
    row(121, 'ls'),
    row(122, 'ls'),
    row(123, 'ls')
  ])
  assert.ok(milestones(data.stats, reel).every((m) => m.value >= m.target))
  const deck = tickets({ ...data, today: '2027-01-01' }, reel)
  assert.ok(deck.some((c) => c.title === '一年前的今天' && c.date === '2026-01-01'))
  assert.ok(deck.some((c) => c.title === '最长空白之后' && c.detail.includes('90 天')))
  assert.ok(deck.some((c) => c.title === '夜场'))
  assert.ok(deck.some((c) => c.title === '最密集的小时'))
  assert.ok(deck.some((c) => c.title === '久违的工具'))
  assert.equal(new Set(deck.map((c) => c.date + c.title)).size, deck.length)
})

test('all studio pages fit a narrow terminal, with safe names, unknowns and long ties', async () => {
  for (const input of [
    [row(1, '/PRIVATE/SECRET')],
    demoHistory(),
    ['get-childitem', 'docker-compose', 'get-content', 'set-location', 'git', 'pnpm'].map((s) => row(1, s))
  ]) {
    const { data, reel } = await sample(input)
    for (const color of [true, false]) {
      const view = explorer(data, parseArgs(['--demo'], 2026), color, undefined, reel)
      const show = (key: string) => {
        view.press(key)
        for (const [w, h] of [
          [36, 10],
          [38, 12],
          [55, 13],
          [59, 16],
          [65, 10],
          [68, 14],
          [69, 10],
          [76, 18],
          [88, 26],
          [156, 48]
        ] as const) {
          const { width, height } = viewport(w + 4, h + 6)
          const page = view.page(width, height)!
          assert.ok(page.content.length <= height, page.label + ' ' + page.content.length + ' > ' + h)
          const text = drawPage(page, w + 4, h + 6, color)
          assert.doesNotMatch(text, /PRIVATE|SECRET/)
          if (!color) assert.doesNotMatch(text, /\x1b\[38/)
          for (const line of text.split('\r\n'))
            assert.ok(columns(line) <= w + 2, page.label + ' ' + w + ' ' + line)
        }
      }
      for (const keys of [
        ['right', 'down', 'down', 'down', 'left'],
        ['1', 'space', 'down', 'space', 'tab', 'right', 'tab', 'r', 'escape'],
        ['2', 'space', 'down', 'space', 'down', 'space', 'down', '3', 'return', 'n', 'escape'],
        ['3', 'return', 'return', 'escape'],
        ['4', ...Array(8).fill('right'), 'escape'],
        ['5', 'space', 'return', 'escape', 'escape']
      ])
        for (const key of keys) show(key)
    }
  }
})

test('locked medals show their names in grey, and the chosen one says it is locked', async () => {
  const data = await aggregate([': 1767229800:0;git'], 2026, cal)
  const awards = { cut: false, win: false, streak: false }
  const room = museum(data.stats, [], awards, true)
  room.press('right')
  const text = room.page(76, 18).content.join('\n')
  assert.doesNotMatch(text, /\?\?\?|隐藏成就/)
  assert.match(text, /\x1b\[38;5;215m  ★  初次登场|› ★  初次登场/)
  assert.match(text, /\x1b\[38;5;245m  ◇  分手快乐/)
  assert.match(text, /年度  \/  月球居民 · 未解锁/)
  awards.cut = true
  assert.match(room.page(76, 18).content.join('\n'), /\x1b\[38;5;215m  ★  平行宇宙/)
})
