import { emitKeypressEvents, type Key } from 'node:readline'
import { PassThrough } from 'node:stream'
import type { EventEmitter } from 'node:events'
import type { Shot, Summary } from '../stats/aggregate.ts'
import type { Query } from '../cli/args.ts'
import { buildAnnualReport } from '../report/annual.ts'
import { explorer } from './explore.ts'
import { layoutScreens, relocate, type Screen } from './screens.ts'
import { initial, navigate, type State } from './navigation.ts'
import { drawPage, frame } from './motion.ts'
import { viewport } from '../render/viewport.ts'
import { erasePicture, type PictureMode } from '../render/picture.ts'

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
  picture?: PictureMode
}

export function playable({ input, output, term }: Terminal) {
  return input.isTTY && output.isTTY && term !== 'dumb' && output.columns >= 40 && output.rows >= 16
}

export function runPlayback(
  summary: Summary,
  query: Query,
  terminal: Terminal,
  color: boolean,
  reel: readonly Shot[]
): Promise<number | 'static'> {
  const { input, output } = terminal
  const report = summary.stats.days.length ? buildAnnualReport(summary, reel) : undefined
  if (query.demo && report) report.title = '演示 · 行影  ' + summary.year
  let projection:
    | {
        report: ReturnType<typeof buildAnnualReport>
        resume: State
        intro: boolean
        shot: Screen
      }
    | undefined
  const explore = explorer(summary, query, color, report?.portrait, reel, (cut, kept) => {
    const edited = buildAnnualReport(cut, kept)
    edited.title = (query.demo ? '演示 · ' : '') + '导演剪辑版  ' + cut.year
    projection = { report: edited, resume: state, intro, shot: list[state.index]! }
    state = initial()
    list = layout()
    intro = !query.noMotion
  })
  function layout() {
    const current = projection?.report ?? report
    return current ? layoutScreens(current, output.columns, output.rows, color) : []
  }
  let list = layout()
  let state = initial()
  let auto = false
  let start = performance.now()
  let intro = !query.noMotion
  let timer: NodeJS.Timeout | undefined
  // Images float above the text, so clearing the screen does not remove them.
  let pictured = false
  function show(text: string, picture = false) {
    const erase = pictured ? erasePicture : ''
    pictured = picture && color && terminal.picture === 'kitty'
    output.write(erase + text)
  }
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
        show('\x1b[0m\x1b[?25h\x1b[?1049l')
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
        const { width, height } = viewport(output.columns, output.rows)
        const page = projection ? undefined : explore.page(width, height)
        if (page) {
          auto = false
          show(
            drawPage(page, output.columns, output.rows, color, terminal.picture),
            !!page.picture
          )
          if (page.animating && !closed) timer = setTimeout(draw, 40)
          return
        }
        if (state.index === list.length - 1) auto = false
        if (intro && state.index === 0 && !state.help) {
          state.animating = true
          start = performance.now()
          intro = false
        }
        const view = frame(
          list,
          state,
          output.columns,
          output.rows,
          color,
          performance.now() - start,
          projection ? undefined : explore.score(),
          auto,
          !!projection
        )
        show(view.text)
        if (view.done) {
          state.animating = false
          // Hold the completed frame, so the animation never eats reading time.
          if (auto && !closed) {
            const current = list[state.index]!
            const hold = current.chapter ? 2400 + current.lines(1).length * 130 : 1200
            timer = setTimeout(() => {
              if (!closed && auto) advance('right')
            }, hold)
          }
        } else if (!closed) timer = setTimeout(draw, 40)
      } catch {
        fail()
      }
    }
    function resize() {
      try {
        // Never replace a public screenshot with the private report on resize.
        if (!playable(terminal)) return finish(explore.sharing() ? 0 : 'static')
        auto = false
        const old = list[state.index]
        list = layout()
        state = { ...state, index: old ? relocate(old, list) : 0, animating: false }
        draw()
      } catch {
        fail()
      }
    }
    function press(s: string | undefined, key: Key) {
      const name = key.ctrl && key.name === 'c' ? 'ctrl-c' : (key.name ?? s ?? '')
      if (closed) return
      if (projection && !state.help && (name === 'escape' || name === 'm')) {
        const { resume, shot } = projection
        intro = projection.intro
        projection = undefined
        auto = false
        list = layout()
        state = { ...resume, index: relocate(shot, list), animating: false }
        draw()
        return
      }
      if (
        !projection &&
        name !== 'q' &&
        name !== 'ctrl-c' &&
        !state.help &&
        explore.press(name, list[state.index], state.cursor)
      ) {
        state.animating = false
        draw()
        return
      }
      if (name === 'v' && !state.help && state.index < list.length - 1) {
        auto = !auto
        draw()
        return
      }
      if (auto) {
        auto = false
        if (name === 'space' || name === 'enter' || name === 'return') {
          state.animating = false
          draw()
          return
        }
        draw()
      }
      advance(name)
    }
    function advance(name: string) {
      const next = navigate(list, state, name)
      if (next === state) return
      if (!projection && next.index > state.index) {
        const target = list[next.index]!
        if (target.page === 1) explore.arrive(target.id)
      }
      state = next
      if (name === 'p' && state.index === 0) intro = !query.noMotion
      if (query.noMotion) state.animating = false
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
