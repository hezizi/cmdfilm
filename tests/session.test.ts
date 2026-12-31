import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { test } from 'node:test'
import { stripVTControlCharacters } from 'node:util'
import { runCli } from '../src/cli/main.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { columns } from '../src/render/terminal.ts'
import { erasePicture, type PictureMode } from '../src/render/picture.ts'
import { clock, fixture } from './samples.ts'

class Keyboard extends EventEmitter {
  isTTY = true
  isRaw = false
  readableFlowing = false
  modes: boolean[] = []
  setRawMode(raw: boolean) {
    this.isRaw = raw
    this.modes.push(raw)
  }
  resume() {
    this.readableFlowing = true
  }
  pause() {
    this.readableFlowing = false
  }
  key(s: string) {
    this.emit('data', Buffer.from(s))
  }
}
class Display extends EventEmitter {
  isTTY = true
  columns = 80
  rows = 24
  frames: string[] = []
  fail = false
  write(s: string) {
    if (this.fail) {
      this.fail = false
      throw new Error('PRIVATE_RENDER')
    }
    this.frames.push(s)
    this.emit('write')
  }
  size(w: number, h: number) {
    this.columns = w
    this.rows = h
    this.emit('resize')
  }
}

function setup(flag = '-p') {
  const input = new Keyboard(),
    output = new Display()
  const terminal: { input: Keyboard; output: Display; term: string; picture?: PictureMode } = {
    input,
    output,
    term: 'xterm'
  }
  const results = { out: '', err: '', reads: 0 }
  function run(args: string[] = [], file = 'annual') {
    return runCli([...(flag ? [flag] : []), ...args], {
      calendar: localCalendar(clock, 'Asia/Shanghai'),
      terminal,
      width: output.columns,
      out: (s) => {
        results.out += s
      },
      err: (s) => {
        results.err += s
      },
      source: () => {
        results.reads++
        if (file === 'error') throw new Error('PRIVATE_FILE')
        return fixture(file)
      }
    })
  }
  async function enter(file = 'annual') {
    const ready = once(output, 'write')
    const code = run(['--no-color'], file)
    await Promise.race([
      ready,
      code.then(() => {
        throw new Error('playback did not start')
      })
    ])
    return { code }
  }
  function restored() {
    const all = output.frames.join('')
    for (const token of ['?1049h', '?1049l', '?25h', '?25l'])
      assert.equal(all.split(token).length, 2)
    assert.doesNotMatch(all, /\x1b\[38|FAKE_|FICTIONAL|secret-helper/)
    assert.deepEqual(input.modes, [true, false])
    assert.equal(results.reads, 1)
    assert.ok(!input.readableFlowing)
    assert.deepEqual(input.eventNames(), [])
    assert.deepEqual(output.eventNames(), [])
  }
  return { input, output, terminal, results, run, enter, restored }
}

test('check both TTYs, size, options and file before taking over', async () => {
  for (const reason of ['stdin', 'stdout', 'plain', 'short', 'narrow', 'dumb', 'empty', 'error']) {
    const { input, output, terminal, results, run } = setup()
    input.isTTY = reason !== 'stdin'
    output.isTTY = reason !== 'stdout'
    if (reason === 'short') output.rows = 15
    if (reason === 'narrow') output.columns = 39
    if (reason === 'dumb') terminal.term = 'dumb'
    const file = ['empty', 'error'].includes(reason) ? reason : 'annual'
    assert.equal(await run(reason === 'plain' ? ['--plain'] : [], file), reason === 'error' ? 1 : 0)
    if (file === 'annual') assert.match(results.out, /2026[\s\S]*8 条/)
    assert.doesNotMatch(results.out + results.err, /\x1b|PRIVATE/)
    assert.deepEqual(output.frames, [])
    assert.deepEqual(input.modes, [])
  }
})

test('navigate, help, resize, return and exit without rereading', async () => {
  const { input, output, enter, restored } = setup()
  const { code } = await enter()
  const latest = () => stripVTControlCharacters(output.frames.at(-1)!)
  assert.match(latest(), /Every command/)
  input.key('\n')
  assert.match(latest(), /序幕/)
  input.key('\x1b[B\x1b[B')
  assert.match(latest(), /光阴/)
  input.key(' ')
  assert.match(latest(), /░▒▓█/)
  input.key('\r')
  assert.match(latest(), /月记录最多/)
  for (const [w, h] of [
    [100, 30],
    [60, 20],
    [40, 16],
    [80, 24]
  ] as const) {
    output.size(w, h)
    assert.match(latest(), /光阴/)
    assert.ok(latest().split(/\r?\n/).length <= h)
    assert.ok(
      latest()
        .split(/\r?\n/)
        .every((l) => columns(l.trimEnd()) <= w)
    )
  }
  input.key('?')
  assert.match(latest(), /帮助/)
  input.key('?')
  input.key('\x1b[')
  input.key('D')
  assert.match(latest(), /光阴/)
  input.key('\x1b[F')
  assert.match(latest(), /尾声/)
  input.key('q')
  assert.equal(await code, 0)
  restored()
})

test('interrupt, ESC, IO errors and resize all restore once', async () => {
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP']
  const counts = () => signals.map((n) => process.listenerCount(n))
  const before = counts()
  for (const [action, status] of [
    ['\x03', 130],
    ['\x1b', 0],
    ['resize', 0],
    ['error', 1],
    ['tick', 1],
    ['end', 0]
  ] as const) {
    const { input, output, results, enter, restored } = setup()
    const { code } = await enter()
    input.key('\x1b[B\x1b[B\x1b[B')
    if (action === 'resize') output.size(30, 10)
    else if (action === 'error') input.emit('error', new Error('PRIVATE_IO'))
    else if (action === 'tick') output.fail = true
    else if (action === 'end') input.emit('end')
    else input.key(action)
    assert.equal(await code, status)
    if (action === 'resize') assert.match(results.out, /8 条/)
    assert.doesNotMatch(results.err + results.out, /PRIVATE|\x1b/)
    restored()
    assert.deepEqual(counts(), before)
  }
})

const down = '\x1b[B'
const up = '\x1b[A'
const right = '\x1b[C'
const enterKey = '\r'
const esc = '\x1b'
const latest = (output: Display) => stripVTControlCharacters(output.frames.at(-1)!)

test('interactive home, day details, paging, public summary and terminal restoration', async () => {
  const { input, output, enter, restored } = setup('-i')
  output.size(40, 16)
  const { code } = await enter()
  assert.match(latest(output), /今天 3 条 · 本月 8 条/)
  input.key(down + enterKey)
  assert.match(latest(output), /2026-01-03/)
  input.key('[' + enterKey)
  assert.match(latest(output), /2026-01-02[\s\S]*10:00 — 10:30[\s\S]*git/)
  input.key(right)
  assert.match(latest(output), /2026-01-03/)
  input.key(enterKey + '\x1b[6~')
  assert.match(latest(output), /2026-02-01/)
  input.key('[')
  assert.match(latest(output), /2026-01-03/)
  input.key(esc)
  await new Promise((resolve) => setTimeout(resolve, 550))
  input.key(up.repeat(3) + enterKey)
  assert.match(latest(output), /CmdFilm.*1\//)
  input.key(right)
  assert.doesNotMatch(latest(output), /codex|claude|\d\d:\d\d/)
  input.key('q')
  assert.equal(await code, 0)
  for (const frame of output.frames) {
    const rows = stripVTControlCharacters(frame).split('\n')
    assert.ok(rows.length <= 16 && rows.every((row) => columns(row.trimEnd()) <= 40))
  }
  restored()
})

test('a bare command opens the home page, with or without a chosen file', async () => {
  for (const args of [[], ['--no-color'], ['--file', 'annual', '--no-motion']]) {
    const { input, output, results, run } = setup('')
    const ready = once(output, 'write')
    const code = run(args)
    await Promise.race([ready, code])
    assert.ok(output.frames.length, 'home page did not open')
    assert.match(latest(output), /今天 3 条 · 本月 8 条[\s\S]*放映年报[\s\S]*导演模式/)
    input.key('q')
    assert.equal(await code, 0)
    assert.equal(results.out, '')
    assert.deepEqual(input.modes, [true, false])
  }
})

test('explicit scopes, views and plain text still print and return', async () => {
  for (const args of [['--today'], ['2026'], ['--year'], ['--all'], ['--ai'], ['--top', '5'], ['--plain']]) {
    const { output, results, run } = setup('')
    assert.equal(await run(args), 0)
    assert.notEqual(results.out, '')
    assert.deepEqual(output.frames, [])
  }
})

test('a bare command keeps the styled overview when the home page cannot open', async () => {
  for (const reason of ['stdin', 'short', 'narrow']) {
    const { input, output, results, run } = setup('')
    input.isTTY = reason !== 'stdin'
    if (reason === 'short') output.rows = 15
    if (reason === 'narrow') output.columns = 39
    assert.equal(await run(), 0)
    assert.equal(/\x1b\[/.test(results.out), !process.env.NO_COLOR)
    assert.match(stripVTControlCharacters(results.out), /今天[\s\S]*git +█+/)
    assert.deepEqual(output.frames, [])
    assert.deepEqual(input.modes, [])
  }
})

test('film guesses, AI branch, return to same shot and no repeat on rewind', async () => {
  const { input, output, enter, restored } = setup()
  const { code } = await enter()
  input.key(down.repeat(5))
  assert.match(latest(output), /猜一猜.*2026/)
  input.key(down.repeat(2) + enterKey)
  assert.match(latest(output), /猜对了！[\s\S]*git · 3 次/)
  output.size(40, 16)
  assert.match(latest(output), /猜对了/)
  input.key(enterKey + up + down)
  assert.match(latest(output), /群像/)
  input.key(down)
  assert.match(latest(output), /哪位 AI/)
  input.key(' a')
  assert.match(latest(output), /全部调用统计/)
  input.key(down + enterKey)
  assert.match(latest(output), /Claude Code[\s\S]*月活跃天数/)
  for (let i = 0; i < 2; i++) {
    input.key(esc)
    await new Promise((resolve) => setTimeout(resolve, 550))
  }
  assert.match(latest(output), /幕间/)
  input.key('m')
  assert.match(latest(output), /继续放映/)
  input.key(enterKey)
  assert.match(latest(output), /幕间/)
  input.key('q')
  assert.equal(await code, 0)
  restored()
})

test('explore works without dates or records and restores on interruption', async () => {
  for (const file of ['empty', 'undated']) {
    const { input, output, enter, restored } = setup('--interactive')
    const { code } = await enter(file)
    assert.doesNotMatch(latest(output), /放映年报|探索日历/)
    input.key(enterKey)
    assert.match(latest(output), file === 'empty' ? /历史诊断/ : /git/)
    output.size(40, 16)
    input.key('\x03')
    assert.equal(await code, 130)
    restored()
  }
})

test('shrinking a shared view never prints the personal report', async () => {
  const { input, output, enter, restored, results } = setup('-i')
  const { code } = await enter()
  input.key(up.repeat(2) + enterKey)
  assert.match(latest(output), /CmdFilm/)
  assert.doesNotMatch(latest(output), /codex|claude|\d\d:\d\d/)
  output.size(30, 10)
  assert.equal(await code, 0)
  assert.equal(results.out, '')
  restored()
})

test('no motion immediately reveals each shot, and export in the menu can be cancelled', async () => {
  const { input, output, run, restored } = setup()
  const ready = once(output, 'write')
  const code = run(['--no-motion', '--no-color'])
  await ready
  input.key(' ')
  assert.match(latest(output), /留存的第一条命令/)
  input.key(' ')
  assert.match(latest(output), /8 条命令/)
  input.key('r')
  assert.match(latest(output), /8 条命令/)
  input.key('m' + up.repeat(2) + enterKey + 's')
  assert.match(latest(output), /cmdfilm-2026.png/)
  input.key(esc)
  await new Promise((resolve) => setTimeout(resolve, 550))
  assert.match(latest(output), /保存 PNG/)
  input.key('q')
  assert.equal(await code, 0)
  restored()
})

test('the poster preview is erased when it closes, resizes or the session ends', async () => {
  for (const leave of ['cancel', 'quit'] as const) {
    const { input, output, terminal, run } = setup()
    terminal.picture = 'kitty'
    const ready = once(output, 'write')
    const code = run(['--no-motion'])
    await ready
    input.key('s')
    assert.match(output.frames.at(-1)!, /\x1b_Ga=T/)
    assert.ok(!output.frames.join('').includes(erasePicture))
    output.size(100, 30)
    assert.ok(output.frames.at(-1)!.startsWith(erasePicture))
    assert.match(output.frames.at(-1)!, /\x1b_Ga=T/)
    if (leave === 'cancel') {
      input.key(esc)
      await new Promise((resolve) => setTimeout(resolve, 550))
      assert.ok(output.frames.at(-1)!.startsWith(erasePicture))
      assert.doesNotMatch(output.frames.at(-1)!, /\x1b_Ga=T/)
    }
    input.key('\x03')
    assert.equal(await code, 130)
    assert.equal(output.frames.at(-1)!.startsWith(erasePicture), leave === 'quit')
  }
})

test('time travel, command duel, scored film credits, keepsake and replay share one session', async () => {
  const { input, output, enter, restored } = setup()
  output.size(40, 16)
  const { code } = await enter()
  input.key('t]')
  assert.match(latest(output), /时间回溯[\s\S]+2026-01-02/)
  input.key('c')
  assert.match(latest(output), /当日特写[\s\S]+2026-01-02/)
  for (let i = 0; i < 2; i++) {
    input.key(esc)
    await new Promise((resolve) => setTimeout(resolve, 550))
  }
  assert.match(latest(output), /时间回溯[\s\S]+2026-01-02/)
  input.key('t')
  assert.match(latest(output), /2026-01-03/)
  input.key('d')
  assert.match(latest(output), /命令对决[\s\S]+git.*claude[\s\S]+同日出现 2 天/)
  input.key('d]')
  assert.match(latest(output), /01 月[\s\S]+git.*codex/)
  input.key('g')
  assert.match(latest(output), /哪个月/)
  input.key(enterKey)
  assert.match(latest(output), /猜对了/)
  input.key(enterKey)
  assert.match(latest(output), /小时/)
  input.key('   ')
  assert.match(latest(output), /本轮结束/)
  input.key(enterKey + '\x1b[F ')
  assert.match(latest(output), /尾声[\s\S]+同行[\s\S]+猜中.*1 \/ 1/)
  input.key('e')
  assert.match(latest(output), /彩蛋/)
  input.key('es')
  assert.match(latest(output), /年度纪念图/)
  input.key(esc)
  await new Promise((resolve) => setTimeout(resolve, 550))
  input.key('pg')
  assert.match(latest(output), /哪个月/)
  input.key('q')
  assert.equal(await code, 0)
  restored()
})

test('automatic projection advances on its own and pauses for a manual interaction', async (t) => {
  const { input, output, run, restored } = setup()
  const ready = once(output, 'write')
  const code = run(['--no-color', '--no-motion'])
  await ready
  t.mock.timers.enable({ apis: ['setTimeout'] })
  input.key('v')
  assert.match(latest(output), /自动放映/)
  t.mock.timers.tick(1300)
  assert.match(latest(output), /序幕/)
  input.key(' ')
  const paused = latest(output)
  assert.doesNotMatch(paused, /自动放映/)
  t.mock.timers.tick(20000)
  assert.equal(latest(output), paused)
  input.key('v')
  for (let i = 0; i < 20; i++) t.mock.timers.tick(10000)
  assert.match(latest(output), /猜一猜/)
  input.key('q')
  assert.equal(await code, 0)
  restored()
})

test('director preview is isolated from the original movie and its quiz, including resize', async () => {
  const { input, output, run, restored } = setup()
  const ready = once(output, 'write')
  const code = run(['--no-color', '--no-motion'])
  await ready
  input.key('  ')
  assert.match(latest(output), /8 条命令/)
  input.key('1 ')
  assert.match(latest(output), /导演模式.*剪去 3 条/)
  input.key('\t')
  assert.match(latest(output), /逐日对照/)
  input.key('\t' + enterKey)
  assert.match(latest(output), /导演剪辑版/)
  output.size(40, 16)
  input.key('  ')
  assert.match(latest(output), /剪辑[\s\S]*5 条命令/)
  input.key('s')
  assert.doesNotMatch(latest(output), /纪念图/)
  input.key('m')
  assert.match(latest(output), /导演模式.*剪去 3 条/)
  input.key(esc)
  await new Promise((resolve) => setTimeout(resolve, 550))
  assert.match(latest(output), /8 条命令/)
  input.key('4')
  assert.match(latest(output), /平行宇宙/)
  input.key('q')
  assert.equal(await code, 0)
  restored()
})

test('demo arcade can be completed by keyboard without opening a source', async () => {
  const { input, output, results, run } = setup('--demo')
  const ready = once(output, 'write')
  const code = run(['--no-motion'])
  await ready
  assert.match(latest(output), /导演模式[\s\S]*极限生存/)
  input.key('2 ' + down + ' ' + down + ' ' + down)
  assert.match(latest(output), /换入 \+24 天/)
  output.size(40, 16)
  input.key('3' + enterKey)
  assert.match(latest(output), /最佳选角[\s\S]*200 \/ 229/)
  input.key('n')
  assert.match(latest(output), /突围/)
  input.key('q')
  assert.equal(await code, 0)
  assert.equal(results.reads, 0)
})

test('the film asks for a sketch before the hours, once, and then shows the real curve', async () => {
  const { input, output, run } = setup('--demo')
  const ready = once(output, 'write')
  const code = run(['-p', '--no-motion', '--no-color'])
  await ready
  input.key(down.repeat(4))
  assert.match(latest(output), /先画一笔/)
  // Digits and shortcuts belong to the sketch while it is open.
  input.key('1m' + up.repeat(3) + right.repeat(5) + enterKey)
  assert.match(latest(output), /你以为[\s\S]*实际上[\s\S]*重合/)
  output.size(40, 16)
  assert.match(latest(output), /重合/)
  input.key(enterKey)
  assert.match(latest(output), /第三章 · 昼夜/)
  input.key(up + down)
  assert.match(latest(output), /第三章 · 昼夜/)
  input.key('q')
  assert.equal(await code, 0)
})
