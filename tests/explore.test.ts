import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseArgs } from '../src/cli/args.ts'
import { explorer } from '../src/play/explore.ts'
import { drawPage, frame } from '../src/play/motion.ts'
import { viewport } from '../src/render/viewport.ts'
import { layoutScreens } from '../src/play/screens.ts'
import { columns } from '../src/render/terminal.ts'
import { buildAnnualReport } from '../src/report/annual.ts'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar, dayString, dayNumber } from '../src/stats/calendar.ts'
import { clock } from './samples.ts'

test('leap year, long rankings and tied partners fit the interactive viewport', async () => {
  const commands =
    'git cd ls git npm yarn pnpm bun node docker vim nvim ssh pwd echo cat rg grep open mkdir rm cp mv touch clear code brew npx python python3 cargo go make curl cmdfilm claude codex gemini get-childitem set-location get-content dotnet'
      .split(' ')
      .concat('docker-compose', 'pi', 'opencode', 'cline', 'grok', 'omp', 'agy')
  const lines = Array.from({ length: 366 }, (_, i) =>
    commands.map((c, j) => ': ' + (Date.UTC(2024, 0, i + 1, 2) / 1000 + j) + ':0;' + c)
  ).flat()
  const data = await aggregate(lines, 2024, localCalendar(clock, 'Asia/Shanghai'))
  for (const [w, h] of [
    [40, 16],
    [42, 18],
    [60, 20],
    [80, 24],
    [130, 40]
  ] as const) {
    const ui = explorer(data, parseArgs(['2024', '-i'], 2026), true)
    function check(text: string) {
      const rows = text.split('\r\n')
      assert.ok(rows.length < h)
      for (const row of rows) assert.ok(columns(row) <= w - 2, row)
    }
    function press(key: string) {
      ui.press(key)
      const { width, height } = viewport(w, h)
      const page = ui.page(width, height)!
      check(drawPage(page, w, h, true))
      return page
    }
    for (const section of ['calendar', 'top', 'ai', 'focus', 'share', 'doctor']) {
      press('down')
      press('return')
      if (section === 'calendar') {
        press('home')
        for (let n = 0; n < 366; n++) {
          assert.equal(press('return').page, dayString(dayNumber('2024-01-01') + n))
          press('return')
          press('right')
        }
      } else if (section === 'ai') {
        for (let t = 0; t <= data.ai.tools.length; t++) {
          press('return')
          press('end')
          press('escape')
          press('down')
        }
      } else if (section === 'focus') press('escape')
      else for (let j = 0; j < 6; j++) press('right')
      press('escape')
    }
    press('down')
    ui.press('return')
    ui.arrive('ai')
    assert.equal(ui.page(w - 4, h - 6), undefined)
    const list = layoutScreens(buildAnnualReport(data), w, h, true)
    for (const [index, screen] of list.entries())
      for (const help of [true, false])
        for (const elapsed of [0, 800]) {
          check(
            frame(
              list,
              { index, help, animating: !!screen.effect, exit: null },
              w,
              h,
              true,
              elapsed
            ).text
          )
        }
  }
})
