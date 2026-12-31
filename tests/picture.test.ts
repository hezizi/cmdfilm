import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stripVTControlCharacters } from 'node:util'
import { parseArgs } from '../src/cli/args.ts'
import { demoHistory } from '../src/cli/demo.ts'
import { explorer } from '../src/play/explore.ts'
import { drawPage } from '../src/play/motion.ts'
import { erasePicture, pictureMode } from '../src/render/picture.ts'
import { renderPoster } from '../src/render/poster.ts'
import { columns } from '../src/render/terminal.ts'
import { viewport } from '../src/render/viewport.ts'
import { posterData } from '../src/report/poster.ts'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'

const calendar = localCalendar(new Date('2027-01-01T00:00:00Z'), 'Asia/Shanghai')
const data = await aggregate(demoHistory(), 2026, calendar)
function preview(cols: number, rows: number) {
  const ui = explorer(data, parseArgs(['--demo', '-p', '--no-motion'], 2026), true)
  ui.press('s')
  const { width, height } = viewport(cols, rows)
  return ui.page(width, height)!
}

test('only terminals known to draw images receive one, and never through a multiplexer', () => {
  assert.equal(pictureMode({ TERM: 'xterm-ghostty' }), 'kitty')
  assert.equal(pictureMode({ TERM: 'xterm-kitty' }), 'kitty')
  assert.equal(pictureMode({ TERM: 'xterm-256color', TERM_PROGRAM: 'ghostty' }), 'kitty')
  for (const inside of [{ TMUX: '/tmp/tmux' }, { STY: '1.pts' }])
    assert.equal(pictureMode({ TERM: 'xterm-ghostty', ...inside }), 'ansi')
  assert.equal(pictureMode({ TERM: 'xterm-256color', COLORTERM: 'truecolor' }), 'truecolor')
  assert.equal(pictureMode({ TERM: 'xterm-256color' }), 'ansi')
})

test('the preview transmits exactly the bytes that are saved', () => {
  const text = drawPage(preview(120, 40), 120, 40, true, 'kitty')
  const chunks = [...text.matchAll(/\x1b_G([^;]*);([^\x1b]*)\x1b\\/g)]
  assert.ok(chunks.length > 1)
  assert.match(chunks[0]![1]!, /a=T.*f=100/)
  for (const [i, [, keys, body]] of chunks.entries()) {
    // Replies would arrive on stdin and look like key presses.
    assert.match(keys!, /q=2/)
    assert.match(keys!, i === chunks.length - 1 ? /m=0/ : /m=1/)
    assert.ok(body!.length <= 4096)
  }
  const png = Buffer.from(chunks.map((c) => c[2]).join(''), 'base64')
  assert.ok(png.equals(renderPoster(posterData(data)!)))
  assert.match(text, /cmdfilm-demo-2026\.png/)
  assert.doesNotMatch(text, /▀|不覆盖已有文件/)
})

test('the picture stays between the two bars at every size', () => {
  for (const [cols, rows] of [
    [40, 16],
    [80, 24],
    [50, 70],
    [160, 50],
    [240, 70]
  ] as const) {
    const { width, height, top } = viewport(cols, rows)
    const page = preview(cols, rows)
    const image = drawPage(page, cols, rows, true, 'kitty')
    const [, row, col, size] = image.match(/\x1b\[(\d+);(\d+)H\x1b_G[^;]*\br=(\d+)/)!.map(Number)
    assert.ok(row! >= top + 3 && row! + size! <= top + 3 + height)
    assert.ok(col! > Math.floor((cols - width) / 2) && size! * 1.125 <= width)
    for (const mode of ['ansi', 'truecolor'] as const) {
      const text = drawPage(page, cols, rows, true, mode)
      assert.doesNotMatch(text, /\x1b_G/)
      assert.match(text, mode === 'ansi' ? /\x1b\[38;5;\d+;48;5;\d+m▀/ : /\x1b\[38;2;[\d;]+m▀/)
      const lines = stripVTControlCharacters(text).split('\r\n')
      assert.ok(lines.length <= rows - top)
      for (const l of lines) assert.ok(columns(l.trimEnd()) <= Math.floor((cols - width) / 2) + width)
    }
  }
})

test('without color the page still describes the file', () => {
  const text = drawPage(preview(80, 24), 80, 24, false, 'kitty')
  assert.doesNotMatch(text, /\x1b_G|▀/)
  assert.match(text, /1080 × 1920[\s\S]+不覆盖已有文件/)
  assert.match(erasePicture, /^\x1b_Ga=d,d=I,.*q=2/)
})
