import { emitKeypressEvents, type Key } from 'node:readline'
import { PassThrough } from 'node:stream'
import type { EventEmitter } from 'node:events'
import type { Report } from '../render/text.ts'
import { layoutScreens, relocate } from './screens.ts'
import { initial, navigate } from './navigation.ts'
import { frame } from './motion.ts'

export interface Terminal {
  input: EventEmitter & {
    isTTY?: boolean
    isRaw: boolean
    readableFlowing: boolean | null
    pause(): void
    resume(): void
    setRawMode(raw: boolean): void
  }
  output: EventEmitter & {
    isTTY?: boolean
    columns: number
    rows: number
    write(s: string): void
  }
  term?: string
}

export function playable({ input, output, term }: Terminal) {
  return input.isTTY && output.isTTY && term !== 'dumb' && output.columns >= 40 && output.rows >= 16
}

export function runPlayback(
  report: Report,
  terminal: Terminal,
  color: boolean
): Promise<number | 'static'> {
  const { input, output } = terminal
  const layout = () => layoutScreens(report, output.columns, output.rows, color)
  let list = layout()
  let state = initial()
  let start = 0
  let timer: NodeJS.Timeout | undefined
  const wasRaw = !!input.isRaw
  const wasFlowing = input.readableFlowing
  // The readline decoder owns listeners. Keep them off the caller's stdin.
  const decoder = new PassThrough()
  emitKeypressEvents(decoder)

  return new Promise((resolve) => {
    let closed = false
    function finish(code: number | 'static') {
      if (closed) return
      closed = true
      clearTimeout(timer)
      process.off('SIGINT', interrupt)
      process.off('SIGTERM', terminate)
      process.off('SIGHUP', hangup)
      input.off('data', data).off('end', end).off('error', fail).off('close', end)
      output.off('resize', resize).off('error', fail).off('close', fail)
      decoder.off('keypress', press).destroy()
      try {
        if (!wasRaw) input.setRawMode(false)
      } catch {
        code = 1
      }
      try {
        if (!wasFlowing) input.pause()
      } catch {
        code = 1
      }
      try {
        output.write('\x1b[0m\x1b[?25h\x1b[?1049l')
      } catch {
        code = 1
      }
      resolve(code)
    }
    const interrupt = () => finish(130)
    const terminate = () => finish(143)
    const hangup = () => finish(129)
    const fail = () => finish(1)
    const end = () => finish(0)
    function draw() {
      if (closed) return
      clearTimeout(timer)
      try {
        const view = frame(
          list,
          state,
          output.columns,
          output.rows,
          color,
          performance.now() - start
        )
        output.write(view.text)
        if (view.done) state.animating = false
        else if (!closed) timer = setTimeout(draw, 40)
      } catch {
        fail()
      }
    }
    function resize() {
      try {
        if (!playable(terminal)) return finish('static')
        const old = list[state.index]!
        list = layout()
        state = { ...state, index: relocate(old, list), animating: false }
        draw()
      } catch {
        fail()
      }
    }
    function press(s: string | undefined, key: Key) {
      const next = navigate(
        list,
        state,
        key.ctrl && key.name === 'c' ? 'ctrl-c' : (key.name ?? s ?? '')
      )
      if (next === state) return
      state = next
      if (state.exit !== null) return finish(state.exit)
      start = performance.now()
      draw()
    }
    function data(chunk: Buffer) {
      try {
        decoder.write(chunk)
      } catch {
        fail()
      }
    }
    try {
      process.on('SIGINT', interrupt)
      process.on('SIGTERM', terminate)
      process.on('SIGHUP', hangup)
      decoder.on('keypress', press)
      output.on('resize', resize).on('error', fail).on('close', fail)
      input.on('end', end).on('error', fail).on('close', end)
      if (!wasRaw) input.setRawMode(true)
      output.write('\x1b[?1049h\x1b[?25l\x1b[2J')
      draw()
      if (!closed) {
        input.on('data', data)
        input.resume()
      }
    } catch {
      fail()
    }
  })
}
