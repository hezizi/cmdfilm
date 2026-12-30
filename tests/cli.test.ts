import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runCli } from '../src/cli/main.ts'
import { openHistory } from '../src/history/source.ts'
import { samplePath, clock } from './samples.ts'
import { localCalendar } from '../src/stats/calendar.ts'

export async function cli(argv: string[], reject = false) {
  let out = '', err = '', reads = 0
  const code = await runCli(argv, {
    out: s => { out += s }, err:s => { err += s },
    calendar:localCalendar(clock, 'Asia/Shanghai'),
    source(file) {
      reads++
      if (reject) throw new Error('PRIVATE_PATH')
      if (!file) throw new Error('missing mock')
      return openHistory(file)
    }
  })
  return {code,out,err,reads}
}

test('minimal annual CLI is private, plain and reconcilable', async () => {
  const {out,err,code} = await cli(['2026','--file',samplePath('annual'),'--plain'])
  assert.equal(code,0)
  assert.equal(err,'')
  assert.ok(!/FAKE_|FICTIONAL|fixtures|secret-helper|\x1b/.test(out))
  for (const value of ['2026-01-01','2026-01-03','8 条','3 天','git','37.5%']) assert.ok(out.includes(value),value)
})

test('do not touch files on help, version or invalid flags', async () => {
  for (const arg of ['--help','-h','--version','-v','--UNKNOWN_PRIVATE','abcd']) {
    const result = await cli([arg],true)
    assert.equal(result.reads,0)
    assert.equal(result.code, /PRIVATE|abcd/.test(arg) ? 2 : 0)
    assert.ok(!result.err.includes('PRIVATE'))
  }
  const missing = await cli(['2026','-f','PRIVATE_PATH'],true)
  assert.equal(missing.code,1)
  assert.ok(!missing.err.includes('PRIVATE_PATH'))
})
