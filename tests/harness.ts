import { runCli } from '../src/cli/main.ts'
import { openHistory } from '../src/history/source.ts'
import { samplePath, clock } from './samples.ts'
import { localCalendar } from '../src/stats/calendar.ts'

export async function cli(argv: string[], reject = false) {
  let out = '',
    err = '',
    reads = 0
  const code = await runCli(argv, {
    out: (s) => {
      out += s
    },
    err: (s) => {
      err += s
    },
    calendar: localCalendar(clock, 'Asia/Shanghai'),
    source(file, shell) {
      reads++
      if (reject) throw new Error('PRIVATE_PATH')
      if (!file) throw new Error('missing mock')
      return openHistory(file, shell)
    }
  })
  return { code, out, err, reads }
}
