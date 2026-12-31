import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { crc32, inflateSync } from 'node:zlib'
import { posterData, posterWords } from '../src/report/poster.ts'
import { install, renderPoster } from '../src/render/poster.ts'
import { aggregate } from '../src/stats/aggregate.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { cli } from './harness.ts'
import { samplePath, clock } from './samples.ts'

test('public PNG contains only aggregate data and valid RGB scanlines', async () => {
  const data = async (command: string) =>
    posterData(
      await aggregate(
        [': 1767229800:0;' + command, ': 1767319200:0;codex resume PRIVATE_SESSION'],
        2026,
        localCalendar(clock, 'Asia/Shanghai')
      )
    )!
  const poster = await data('/PRIVATE_PATH/PRIVATE_COMMAND --token PRIVATE_SECRET')
  assert.deepEqual(poster, {
    year: '2026',
    word: 'FOOTPRINTS',
    total: 2,
    active: 2,
    run: 2,
    ai: 1,
    busiest: 1,
    weekend: 0,
    weekdays: [0, 0, 0, 1, 1, 0, 0],
    months: [2, ...Array(11).fill(0)],
    hours: Array.from({ length: 24 }, (_, h) => (h === 9 || h === 10 ? 1 : 0)),
    firstDay: 3,
    levels: [4, 4, ...Array(363).fill(0)],
    badges: Array(8).fill(false)
  })
  const image = renderPoster(poster)
  assert.ok(image.equals(renderPoster(await data('git status'))))
  assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  let offset = 8
  for (const type of ['IHDR', 'IDAT', 'IEND']) {
    const size = image.readUInt32BE(offset)
    const chunk = image.subarray(offset + 4, offset + 8 + size)
    assert.equal(chunk.toString('ascii', 0, 4), type)
    assert.equal(image.readUInt32BE(offset + 8 + size), crc32(chunk))
    if (type === 'IHDR')
      assert.deepEqual(
        [chunk.readUInt32BE(4), chunk.readUInt32BE(8), chunk[12], chunk[13]],
        [1080, 1920, 8, 2]
      )
    if (type === 'IDAT') {
      const pixels = inflateSync(chunk.subarray(4))
      assert.equal(pixels.length, 1920 * 3241)
      for (let i = 0; i < pixels.length; i += 3241) assert.equal(pixels[i], 0)
    }
    offset += size + 12
  }
  assert.equal(offset, image.length)
})

test('days carry only a relative level, and one extreme day does not hide the others', async () => {
  const day = (date: string, count: number) =>
    Array.from({ length: count }, (_, i) => `: ${Date.parse(date + 'T02:00:00Z') / 1000 + i}:0;git`)
  const build = async (year: number, rows: string[]) =>
    posterData(
      await aggregate(rows, year, localCalendar(new Date('2027-01-01'), 'Asia/Shanghai'))
    )!
  const poster = await build(2026, [
    ...day('2026-01-01', 1),
    ...day('2026-01-02', 5),
    ...day('2026-01-03', 9),
    ...day('2026-12-31', 900)
  ])
  assert.deepEqual(poster.levels.slice(0, 4), [1, 2, 3, 0])
  assert.equal(poster.levels.at(-1), 4)
  assert.equal(poster.levels.length, 365)
  assert.equal(poster.busiest, 900)
  assert.equal(poster.weekend, 1)
  // Leap years, and the widest calendar of 54 weeks, still fit the canvas.
  for (const year of [2012, 2024]) {
    const leap = await build(year, [...day(year + '-01-01', 3), ...day(year + '-12-31', 1234567 % 4000)])
    assert.equal(leap.levels.length, 366)
    assert.ok(renderPoster(leap).length > 1000)
  }
  const image = renderPoster(poster).toString('base64')
  const shifted = { ...poster, hours: poster.hours.toReversed() }
  const quiet = { ...poster, levels: poster.levels.map(() => 0) }
  const flat = { ...poster, months: poster.months.map(() => 1) }
  const honoured = { ...poster, badges: poster.badges.map((b) => !b) }
  const lazy = { ...poster, weekdays: [1, 0, 0, 0, 0, 0, 0] }
  for (const other of [shifted, quiet, flat, honoured, lazy])
    assert.notEqual(renderPoster(other).toString('base64'), image)
})

test('badges light up exactly at their documented thresholds', async () => {
  // One command a day at the given hour, from January 1st.
  const year = async (days: number, hour: number, cmd = 'git') =>
    posterData(
      await aggregate(
        Array.from(
          { length: days },
          (_, i) => `: ${(Date.UTC(2026, 0, i + 1) - 8 * 3600000) / 1000 + hour * 3600}:0;${cmd}`
        ),
        2026,
        localCalendar(new Date('2027-01-01'), 'Asia/Shanghai')
      )
    )!.badges
  const [thousand, hundred, run, months, ai, night, dawn, weekend] = [0, 1, 2, 3, 4, 5, 6, 7]
  assert.equal((await year(13, 12))[run!], false)
  assert.equal((await year(14, 12))[run!], true)
  assert.equal((await year(99, 12))[hundred!], false)
  assert.equal((await year(100, 12))[hundred!], true)
  assert.equal((await year(29, 12, 'codex'))[ai!], false)
  assert.equal((await year(30, 12, 'codex'))[ai!], true)
  const full = await year(365, 23)
  assert.deepEqual([full[months!], full[night!], full[dawn!]], [true, true, false])
  // Weekends hold two sevenths of an even year.
  assert.equal(full[weekend!], true)
  assert.equal(full[thousand!], false)
  assert.equal((await year(20, 5))[dawn!], true)
  assert.equal((await year(20, 5))[night!], false)
})

test('every yearly keyword has its own printable title beside the install command', async () => {
  const poster = posterData(
    await aggregate(
      Array.from({ length: 6 }, (_, i) => `: ${1767283200 + i * 86400}:0;git`),
      2026,
      localCalendar(clock, 'Asia/Shanghai')
    )
  )!
  // 00:00 in Shanghai.
  assert.equal(poster.word, 'NIGHT OWL')
  const words = Object.values(posterWords)
  const images = words.map((word) => renderPoster({ ...poster, word }).toString('base64'))
  assert.equal(new Set(images).size, words.length)
  // Drawn at double size to the right of the COMMANDS heading.
  for (const word of words) assert.ok(word.length <= 16, word)
  assert.equal(install, 'npx ' + JSON.parse(readFileSync('package.json', 'utf8')).name)
})

test('export accepts an explicit PNG only, never overwrites, never echoes paths', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'cmdfilm-png-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const output = join(dir, 'PRIVATE_FILE.png')
  const args = ['2026', '-s', '--export', 'png', '-o', output, '-f', samplePath('annual')]
  writeFileSync(output, 'keep')
  const denied = await cli(args)
  assert.equal(denied.code, 1)
  assert.doesNotMatch(denied.err, /PRIVATE/)
  assert.equal(readFileSync(output, 'utf8'), 'keep')
  const free = join(dir, 'PRIVATE_NEXT.png')
  const empty = await cli(['2024', '--export', 'png', '-o', free, '-f', samplePath('annual')])
  assert.equal(empty.code, 1)
  assert.deepEqual(readdirSync(dir), ['PRIVATE_FILE.png'])
  const saved = await cli(args.map((a) => (a === output ? free : a)))
  assert.equal(saved.code, 0)
  assert.doesNotMatch(saved.out, /PRIVATE/)
  const packed = spawnSync(
    process.execPath,
    [resolve('dist/cli/main.js'), '2026', '--export', 'png', '-f', resolve(samplePath('annual'))],
    { cwd: dir, env: { TZ: 'Asia/Shanghai' }, encoding: 'utf8' }
  )
  assert.equal(packed.status, 0, packed.stderr)
  assert.ok(readFileSync(join(dir, 'cmdfilm-2026.png')).equals(readFileSync(free)))
  for (const flags of [
    ['-o', 'out.png'],
    ['--export', 'zip'],
    ['--export', 'png', '-o', 'x.txt'],
    ...['--ai', '--today', '--all', '--doctor', '-i', '-p'].map((flag) => ['--export', 'png', flag])
  ]) {
    const bad = await cli(flags, true)
    assert.equal(bad.code, 2)
    assert.equal(bad.reads, 0)
  }
})
