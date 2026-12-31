import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sketchGame } from '../src/play/sketch.ts'
import { columns } from '../src/render/terminal.ts'

const hours = (fill: Record<number, number>) => Array.from({ length: 24 }, (_, i) => fill[i] ?? 0)
const keys = (game: ReturnType<typeof sketchGame>, ...list: string[]) => list.forEach(game.press)
const text = (game: ReturnType<typeof sketchGame>, w = 76, h = 18) =>
  game.page(w, h)!.content.join('\n')

test('the pen keeps its height on new hours and picks up what is already drawn', () => {
  const game = sketchGame(hours({ 0: 20, 1: 20 }), false, false)
  game.arrive('hours')
  keys(game, 'up', 'up', 'right')
  assert.deepEqual(game.levels().slice(0, 3), [2, 2, 0])
  keys(game, 'down', 'left', 'right')
  assert.deepEqual(game.levels().slice(0, 3), [2, 1, 0])
  // Wrapping around must not draw over an hour that was already set.
  keys(game, 'left', 'left')
  assert.deepEqual([game.levels()[0], game.levels()[23]], [2, 2])
  for (let i = 0; i < 20; i++) game.press('up')
  assert.equal(game.levels()[23], 8)
})

test('a perfect sketch overlaps completely and a wrong one names the largest difference', () => {
  const right = sketchGame(hours({ 0: 20, 1: 20 }), false, false)
  right.arrive('hours')
  keys(right, 'up', 'right', 'enter')
  assert.match(text(right), /重合 100%/)
  assert.doesNotMatch(text(right), /你画了/)

  const wrong = sketchGame(hours({ 14: 40 }), false, false)
  wrong.arrive('hours')
  keys(wrong, 'up', 'enter')
  assert.match(text(wrong), /重合 0%/)
  assert.match(text(wrong), /凌晨 0–5 时的记录比你画的少：占 0%，你画了 100%。/)
})

test('an empty sketch is not judged, and each showing asks once until it is replayed', () => {
  const game = sketchGame(hours({ 9: 30 }), false, false)
  assert.equal(game.press('up'), false)
  game.arrive('cast')
  assert.equal(game.active(), false)
  game.arrive('hours')
  keys(game, 'enter')
  assert.doesNotMatch(text(game), /重合|NaN/)
  keys(game, 'space')
  assert.equal(game.active(), false)
  game.arrive('hours')
  assert.equal(game.active(), false)
  game.reset()
  game.arrive('hours')
  assert.equal(game.active(), true)
  assert.deepEqual(game.levels(), hours({}))
  // Too few records make the shape meaningless.
  const sparse = sketchGame(hours({ 9: 23 }), false, false)
  sparse.arrive('hours')
  assert.equal(sparse.active(), false)
})

test('the reveal animates only with motion, and every size fits', () => {
  for (const motion of [true, false]) {
    const game = sketchGame(hours({ 1: 5, 9: 30, 22: 12 }), true, motion)
    game.arrive('hours')
    for (const phase of ['draw', 'result']) {
      if (phase === 'result') keys(game, 'up', 'right', 'right', 'enter')
      for (const [w, h] of [
        [36, 10],
        [56, 14],
        [76, 18],
        [88, 34]
      ] as const) {
        const page = game.page(w, h)!
        assert.ok(page.content.length <= h, phase + ' ' + w + '×' + h)
        assert.ok(page.content.every((l) => columns(l) <= w))
        assert.equal(!!page.animating, motion && phase === 'result')
      }
    }
  }
})
