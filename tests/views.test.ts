import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cli } from './harness.ts'
import { samplePath } from './samples.ts'

const view = async (...args: string[]) => (await cli([...args, '-f', samplePath('annual')])).out

test('overview and independent rankings use the selected scope', async () => {
  const home = await view()
  assert.match(home, /今天.*3 条/)
  assert.match(home, /本月.*8 条/)
  assert.match(home, /今年.*8 条/)
  assert.equal(await view('--year'), await view('2026'))
  assert.match(await view('--all', '--top', '20'), /pnpm/)
  assert.match(await view('--today', '-t', '1'), /33.3%/)
  assert.match(await view('--top', '1'), /37.5%/)
})

test('file quality, missing year, empty history and unknown dates', async () => {
  const doctor = await view('--doctor')
  assert.match(doctor, /11 条.*9.*1.*1/)
  assert.ok(!doctor.includes('annual.zsh_history'))
  assert.match(await view('2024'), /2025-12-31/)
  const undated = await cli(['2026', '-f', samplePath('undated')])
  assert.equal(undated.code, 0)
  assert.match(undated.out, /--all --top 20/)
  assert.match((await cli(['-f', samplePath('empty')])).out, /没有|为空/)
})
