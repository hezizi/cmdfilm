import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demoHistory } from '../src/cli/demo.ts'
import { egg } from '../src/play/scenes.ts'
import { layoutScreens, relocate } from '../src/play/screens.ts'
import { columns } from '../src/render/terminal.ts'
import { renderText } from '../src/render/text.ts'
import { buildAnnualReport } from '../src/report/annual.ts'
import { aggregate, type Shot } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'

const calendar = localCalendar(new Date('2027-01-01T00:00:00Z'), 'Asia/Shanghai')
async function demo() {
  const reel: Shot[] = []
  const data = await aggregate(demoHistory(), 2026, calendar, reel)
  return { data, reel }
}

test('the film leads with a conclusion and folds one-line shots into their neighbours', async () => {
  const { data } = await demo()
  const report = buildAnnualReport(data)
  const list = layoutScreens(report, 80, 24, false)
  const shots = (id: string) => list.filter((s) => s.id === id)
  assert.equal(shots('cast').length, 3)
  assert.equal(shots('focus').length, 2)
  for (const s of list) assert.ok(s.lines(1).filter((l) => l.trim()).length >= 3, s.title)
  assert.match(shots('cast')[0]!.lines(1)[0]!, /git 出场 2039 次，也相伴最久：110 天/)
  assert.match(shots('overview')[0]!.lines(1).join('\n'), /229 天留下了命令[\s\S]*8417 条命令/)
  assert.match(shots('calendar')[0]!.lines(1)[0]!, /最长连续 26 天，2026-04-28 起。/)
  assert.match(shots('focus')[1]!.lines(1)[0]!, /连续 26 天，留下了 685 条命令。/)
  assert.doesNotMatch(shots('overview')[0]!.lines(1).join('\n'), /跳过 0/)
  // The static report keeps its own wording and every panel.
  assert.match(renderText(report), /出场最多  git[\s\S]*git × node[\s\S]*跳过 0|跳过 0[\s\S]*git × node/)
})

test('resizing keeps the current chapter even when its panels are laid out differently', async () => {
  const { data } = await demo()
  const report = buildAnnualReport(data)
  const sizes = [
    [40, 16],
    [60, 20],
    [80, 24],
    [120, 40]
  ] as const
  const lists = sizes.map(([w, h]) => layoutScreens(report, w, h, false))
  for (const from of lists)
    for (const to of lists)
      for (const shot of from) assert.equal(to[relocate(shot, to)]!.id, shot.id)
  for (const [i, list] of lists.entries())
    for (const s of list) {
      const rows = s.lines(1)
      assert.ok(rows.length <= sizes[i]![1] - 6, s.title)
      assert.ok(!rows.some((l) => /^\s*[，。：]/.test(l)), s.title)
      assert.ok(rows.every((l) => columns(l) <= sizes[i]![0] - 4), s.title)
    }
})

test('a handover plays both commands month by month and keeps the exact counts', async () => {
  const { data } = await demo()
  const report = buildAnnualReport(data)
  const [first, second] = report.portrait!.handovers
  assert.deepEqual([first!.from.name, first!.to.name, first!.month], ['npm', 'pnpm', 5])
  assert.deepEqual([second!.from.name, second!.to.name, second!.month], ['vim', 'nvim', 8])
  for (const [w, h] of [
    [40, 16],
    [80, 24]
  ] as const) {
    const shots = layoutScreens(report, w, h, false).filter((s) => s.id === 'transition')
    assert.equal(shots.length, 1)
    assert.equal(shots[0]!.scene, 'recast')
    const final = shots[0]!.lines(1).join('\n')
    assert.match(final, /6 月换角：npm → pnpm[\s\S]*9 月换角：vim → nvim/)
    assert.match(final, /5 月 50:10 → 6 月 0:20/)
    assert.match(final, /8 月 17:4 → 9 月 0:51/)
    // The outcome stays hidden until the months have played.
    const early = shots[0]!.lines(0.2)
    assert.doesNotMatch(early.join('\n'), /pnpm →|→ pnpm|50:10/)
    assert.equal(early.length, shots[0]!.lines(1).length)
  }
  assert.match(renderText(report), /5 月　npm 50 条 · pnpm 10 条\n6 月　pnpm 20 条 · npm 0 条\n6 月，pnpm 的留存记录数反超。/)
})

test('the cover, keyword and credits draw the recorded months, not a stock landscape', async () => {
  const { data } = await demo()
  const report = buildAnnualReport(data)
  const pictures = (months: number[], w: number, h: number) => {
    const list = layoutScreens({ ...report, portrait: { ...report.portrait!, months } }, w, h, false)
    return [list[0]!, ...['keyword', 'credits'].map((name) => list.find((s) => s.scene === name)!)]
  }
  const early = [90, 60, 30, 10, 5, 0, 0, 0, 0, 0, 0, 0]
  for (const [w, h] of [
    [40, 16],
    [60, 20],
    [80, 28],
    [120, 40]
  ] as const) {
    const a = pictures(early, w, h),
      b = pictures([...early].reverse(), w, h)
    for (const [i, s] of a.entries()) {
      const rows = s.lines(1)
      assert.ok(rows.length <= h - 6 && rows.every((r) => columns(r) <= w - 4), s.title)
      // The smallest credits leave no room for a picture.
      if (h > 16 || i < 2) assert.notDeepEqual(rows, b[i]!.lines(1), `${w}×${h} ${s.title}`)
    }
  }
  assert.match(pictures(early, 80, 28)[0]!.lines(1).join('\n'), /01 .*04 .*07 .*10 .*12/)
})

test('the easter egg explains its running time and names the busiest day', async () => {
  const at = (day: number, seconds: number, cmd: string) =>
    ': ' + (Date.UTC(2026, 0, day, 2) / 1000 + seconds) + ':0;' + cmd
  const text = async (rows: string[]) => {
    const profile = buildAnnualReport(await aggregate(rows, 2026, calendar)).portrait!
    for (const w of [36, 90]) {
      const lines = egg(profile, w, false)
      assert.ok(lines.length <= 10 && lines.every((l) => columns(l) <= w), lines.join('\n'))
    }
    return egg(profile, 36, false).join('\n')
  }
  // The last command always differs from the first, so the year becomes a film.
  const film = (n: number) => [
    ...Array.from({ length: n - 1 }, (_, i) => at(1, i, 'git')),
    at(2, 0, 'ls')
  ]
  const long = await text(film(3269))
  assert.match(long, /如果每条命令是 1 秒，这一年就是一部\n +54 分 29 秒的电影/)
  assert.match(long, /最忙的一天   2026-01-01 · 3268 条/)
  assert.match(await text(film(5)), / 5 秒的电影/)
  assert.match(await text(film(7205)), /2 小时 5 秒的电影/)
  assert.match(await text(film(2)), /并列最忙   2026-01-01 · 1 条/)
  assert.match(
    await text([at(1, 0, 'git'), at(1, 5, 'ls'), at(2, 0, 'git')]),
    /第一条和最后一条都是 git\n +中间隔着 1 条命令/
  )
  assert.match(await text([at(1, 0, 'git')]), /这一年只有一条命令。\n +这一帧/)
})
