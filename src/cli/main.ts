#!/usr/bin/env node
import { parseArgs, help } from './args.ts'
import { openHistory, HistoryError } from '../history/source.ts'
import type { HistoryLines } from '../history/zsh.ts'
import { aggregate } from '../stats/aggregate.ts'
import { localCalendar } from '../stats/calendar.ts'
import { renderText, qualityLine, ranking } from '../render/text.ts'

interface Environment {
  out: (s:string) => void
  err: (s:string) => void
  source: (file?: string) => HistoryLines
  calendar: ReturnType<typeof localCalendar>
}

export async function runCli(argv:string[], env:Environment):Promise<number> {
  let q
  try {
    q = parseArgs(argv)
  } catch {
    env.err('参数无效。请使用 cmdfilm --help 查看可用写法。\n')
    return 2
  }
  if (q.view === 'help' || q.view === 'version') {
    env.out((q.view === 'help' ? help : 'cmdfilm 0.1.0') + '\n')
    return 0
  }
  try {
    const data = await aggregate(env.source(q.file),q.range,env.calendar)
    const s = data.stats
    const lines = [qualityLine(data), `${s.total} 条 · ${s.days.length} 天`, ...ranking(s,10)]
    if (s.first && s.last) lines.push(`${s.first.date} — ${s.last.date}`)
    env.out(renderText({title:`行影 · ${data.year}`,chapters:[{id:'summary',title:'年度概览',panels:[{lines}]}]}))
    return 0
  } catch (err) {
    env.err((err instanceof HistoryError ? err.message : '无法生成报告。请检查输入文件。') + '\n')
    return 1
  }
}

if (import.meta.main) {
  process.exitCode = await runCli(process.argv.slice(2), {
    source:openHistory, calendar:localCalendar(),
    out:s=>process.stdout.write(s), err:s=>process.stderr.write(s)
  })
}
