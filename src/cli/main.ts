#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { demoHistory } from './demo.ts'
import { savePoster } from './export.ts'
import { parseArgs, help, type Query } from './args.ts'
import { openHistory, HistoryError } from '../history/source.ts'
import type { HistoryInput } from '../history/formats.ts'
import { aggregate, type Shot } from '../stats/aggregate.ts'
import { localCalendar } from '../stats/calendar.ts'
import { renderText } from '../render/text.ts'
import { playable, runPlayback, type Terminal } from '../play/session.ts'
import { buildView } from '../report/views.ts'
import { renderTerminal } from '../render/terminal.ts'
import { pictureMode } from '../render/picture.ts'

interface Environment {
  terminal?: Terminal
  width?: number
  out: (s: string) => void
  err: (s: string) => void
  source: (file?: string, shell?: Query['shell']) => HistoryInput
  calendar: ReturnType<typeof localCalendar>
}

// src/cli and dist/cli are equally deep, and npm always ships package.json.
function version(): string {
  return JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version
}

export async function runCli(argv: string[], env: Environment): Promise<number> {
  let q
  try {
    q = parseArgs(argv, Number(env.calendar.today.slice(0, 4)))
  } catch {
    env.err(
      '参数无效或冲突。请选择一个范围和一个视图，例如 cmdfilm 2026 或 cmdfilm --today。详见 cmdfilm --help。\n'
    )
    return 2
  }
  if (q.view === 'help' || q.view === 'version') {
    env.out((q.view === 'help' ? help : 'cmdfilm ' + version()) + '\n')
    return 0
  }
  try {
    const interactive = q.interactive || q.play
    const reel: Shot[] | undefined =
      interactive && !q.plain && env.terminal && playable(env.terminal) ? [] : undefined
    const data = q.demo
      ? await aggregate(
          demoHistory(),
          2026,
          localCalendar(new Date('2027-01-01T00:00:00Z'), 'Asia/Shanghai'),
          reel
        )
      : await aggregate(env.source(q.file, q.shell), q.range, env.calendar, reel)
    if (q.exportPng) {
      const result = savePoster(data, q.output)
      if (result.ok) env.out(result.message + '\n')
      else env.err(result.message + '\n')
      return result.ok ? 0 : 1
    }
    const color = q.color && !process.env.NO_COLOR
    if (
      reel &&
      (q.interactive || data.stats.days.length) &&
      env.terminal &&
      playable(env.terminal)
    ) {
      const status = await runPlayback(data, q, env.terminal, color, reel)
      if (status === 1) env.err('交互中断。可使用 --plain 查看静态年报。\n')
      if (status !== 'static') return status
    }
    const report = buildView(data, q)
    if (q.demo) report.title = '演示 · 虚构数据  /  ' + report.title
    env.out(
      // A home page that cannot open falls back to the styled overview.
      !q.play && !reel && !q.plain && env.width && env.width >= 24 && env.terminal?.term !== 'dumb'
        ? renderTerminal(report, env.width, color)
        : renderText(report)
    )
    return 0
  } catch (err) {
    env.err((err instanceof HistoryError ? err.message : '无法生成报告。请检查输入文件。') + '\n')
    return 1
  }
}

// Node 22 also has import.meta.main. Check the version independently of that flag.
const [major = 0, minor = 0] = process.versions.node.split('.').map(Number)
const supported = major > 24 || (major === 24 && minor >= 2)
if (import.meta.main === undefined || (import.meta.main && !supported)) {
  process.stderr.write(`需要 Node.js 24.2 或更高版本，当前为 v${process.versions.node}。\n`)
  process.exitCode = 1
} else if (import.meta.main) {
  // Stream errors can arrive after runCli has returned (e.g. an early pipe close).
  // Do not let Node print a stack trace containing local installation paths.
  const outputFailed = () => {
    process.exitCode = 1
  }
  process.stdout.on('error', outputFailed)
  process.stderr.on('error', outputFailed)
  process.exitCode = await runCli(process.argv.slice(2), {
    source: openHistory,
    calendar: localCalendar(),
    terminal: {
      input: process.stdin,
      output: process.stdout,
      term: process.env.TERM,
      picture: pictureMode(process.env)
    },
    width: process.stdout.isTTY ? process.stdout.columns : undefined,
    out: (s) => process.stdout.write(s),
    err: (s) => process.stderr.write(s)
  })
}
