import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { test } from 'node:test'
import { stripVTControlCharacters } from 'node:util'
import { runCli } from '../src/cli/main.ts'
import { localCalendar } from '../src/stats/calendar.ts'
import { columns } from '../src/render/terminal.ts'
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

function setup() {
  const input = new Keyboard(),
    output = new Display()
  const terminal = { input, output, term: 'xterm' }
  const results = { out: '', err: '', reads: 0 }
  function run(args: string[] = [], file = 'annual') {
    return runCli(['-p', ...args], {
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
  async function enter() {
    const ready = once(output, 'write')
    const code = run(['--no-color'])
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
