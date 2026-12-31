import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stripVTControlCharacters } from 'node:util'
import { demoHistory } from '../src/cli/demo.ts'
import { parseArgs } from '../src/cli/args.ts'
import { explorer } from '../src/play/explore.ts'
import { drawPage, frame } from '../src/play/motion.ts'
import { layoutScreens } from '../src/play/screens.ts'
import { columns } from '../src/render/terminal.ts'
import { viewport } from '../src/render/viewport.ts'
import { buildAnnualReport } from '../src/report/annual.ts'
import { aggregate, type Shot } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'

const calendar = localCalendar(new Date('2027-01-01T00:00:00Z'), 'Asia/Shanghai')
const sizes = [
  [40, 16],
  [57, 19],
  [80, 24],
  [100, 30],
  [113, 41],
  [160, 50],
  [240, 70]
] as const
async function demo() {
  const reel: Shot[] = []
  const data = await aggregate(demoHistory(), 2026, calendar, reel)
  return { data, reel }
}
// Every margin the viewport promises has to stay empty.
function margins(text: string, cols: number, rows: number) {
  const { width, top } = viewport(cols, rows)
  const left = Math.floor((cols - width) / 2)
  const lines = stripVTControlCharacters(text).split('\r\n')
  assert.ok(lines.length <= rows - top)
  assert.ok(lines.slice(0, top).every((l) => !l.trim()))
  for (const line of lines) {
    assert.equal(line.slice(0, left).trim(), '')
    assert.ok(columns(line.trimEnd()) <= left + width, cols + '×' + rows + ' ' + line)
  }
}

test('margins grow with the window, and small windows keep all their space', () => {
  assert.deepEqual(viewport(40, 16), { width: 36, height: 10, top: 1 })
  assert.deepEqual(viewport(80, 24), { width: 76, height: 18, top: 1 })
  let previous = viewport(40, 16)
  for (let i = 1; i < 120; i++) {
    const next = viewport(40 + i, 16 + Math.floor(i / 2))
    assert.ok(next.width >= previous.width - 1 && next.top >= previous.top)
    previous = next
  }
  const large = viewport(160, 50)
  assert.ok((160 - large.width) / 2 >= 8 && large.top >= 2)
})

test('every shot and home entry respects the margins at every size', async () => {
  const { data, reel } = await demo()
  const report = buildAnnualReport(data, reel)
  for (const [cols, rows] of sizes) {
    const list = layoutScreens(report, cols, rows, true)
    for (const index of list.keys())
      for (const elapsed of [0, 400, 9000])
        margins(
          frame(list, { index, animating: true, help: false, exit: null }, cols, rows, true, elapsed)
            .text,
          cols,
          rows
        )
    const { width, height } = viewport(cols, rows)
    const ui = explorer(data, parseArgs(['--demo', '-i', '--no-motion'], 2026), true, undefined, reel)
    const check = () => margins(drawPage(ui.page(width, height)!, cols, rows, true), cols, rows)
    for (let i = 0; i < 7; i++) {
      check()
      ui.press('enter')
      if (i) check()
      if (i) ui.press('escape')
      else ui.press('m')
      ui.press('down')
    }
    for (const key of ['1', '2', '3', '4', '5']) {
      ui.press(key)
      check()
      ui.press('space')
      check()
      ui.press('escape')
    }
  }
})

test('a larger window gets a larger picture, not only wider margins', async () => {
  const { data, reel } = await demo()
  const report = buildAnnualReport(data, reel)
  const used = (cols: number, rows: number) =>
    new Map(
      layoutScreens(report, cols, rows, false)
        .filter((s) => s.page === 1 || s.scene)
        .map((s) => {
          const lines = s.lines(1)
          return [s.id + (s.scene ?? s.panel), Math.max(...lines.map((l) => columns(l.trimEnd())))]
        })
    )
  const small = used(80, 24),
    big = used(170, 50)
  const { width } = viewport(170, 50)
  for (const id of ['cover0', 'calendar0', 'hours0', 'cast0', 'focusrehearsal', 'overviewkeyword']) {
    assert.ok(big.get(id)! > small.get(id)! * 1.3, id + ' ' + small.get(id) + ' → ' + big.get(id))
    assert.ok(big.get(id)! >= width * 0.55, id + ' ' + big.get(id))
  }
})
