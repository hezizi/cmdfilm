#!/usr/bin/env node
import { parseArgs, help } from './args.ts'
import { openHistory, HistoryError } from '../history/source.ts'
import type { HistoryLines } from '../history/zsh.ts'
import { aggregate } from '../stats/aggregate.ts'
import { localCalendar } from '../stats/calendar.ts'
import { renderText } from '../render/text.ts'

import { buildView } from '../report/views.ts'
import { renderTerminal } from '../render/terminal.ts'

interface Environment {
  width?: number
  out: (s:string) => void
  err: (s:string) => void
  source: (file?: string) => HistoryLines
  calendar: ReturnType<typeof localCalendar>
}

export async function runCli(argv:string[], env:Environment):Promise<number> {
  let q
  try {
    q = parseArgs(argv,Number(env.calendar.today.slice(0,4)))
  } catch {
    env.err('参数无效或冲突。请选择一个范围和一个视图，例如 cmdfilm 2026 或 cmdfilm --today。详见 cmdfilm --help。\n')
    return 2
  }
  if (q.view === 'help' || q.view === 'version') {
    env.out((q.view === 'help' ? help : 'cmdfilm 0.1.0') + '\n')
    return 0
  }
  try {
    const data = await aggregate(env.source(q.file),q.range,env.calendar)
    const report = buildView(data,q)
    env.out(!q.plain && env.width && env.width >= 24
      ? renderTerminal(report,env.width,q.color && !process.env.NO_COLOR)
      : renderText(report))
    return 0
  } catch (err) {
    env.err((err instanceof HistoryError ? err.message : '无法生成报告。请检查输入文件。') + '\n')
    return 1
  }
}

if (import.meta.main) {
  process.exitCode = await runCli(process.argv.slice(2), {
    source:openHistory, calendar:localCalendar(),
    width:process.stdout.isTTY ? process.stdout.columns : undefined,
    out:s=>process.stdout.write(s), err:s=>process.stderr.write(s)
  })
}
