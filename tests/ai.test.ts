import {test} from 'node:test'
import assert from 'node:assert/strict'
import {aggregate} from '../src/stats/aggregate.ts'
import {localCalendar} from '../src/stats/calendar.ts'
import {buildAnnualReport} from '../src/report/annual.ts'
import {samplePath,clock,fixture} from './samples.ts'
import {cli} from './harness.ts'

const cal=localCalendar(clock,'Asia/Shanghai')
test('F05: four supported tools, one call per simple segment, fixed priority',async()=>{
  const lines=['codex','/tmp/codex resume --last','codex exec "test"','codex review',
    'claude', 'env KEY=secret claude -c -p "query"','command claude -r',
    'gemini -i "query"','gemini -r latest','gemini -p "query"',
    'pi --mode json query','pi --print query','pi -p "test"',
    'git diff | claude -p "query"','codex && claude']
  const {stats,ai}=await aggregate(lines,'all',cal)
  assert.equal(stats.total,15)
  assert.equal(ai.total,16)
  assert.equal(ai.undated,16)
  assert.equal(ai.days,0)
  assert.equal(ai.leaders.length,0)
  assert.deepEqual(ai.modes,{interactive:5,resume:3,task:7,review:1})
  assert.equal(ai.tools.length,4)
})

test('F05: no false triggers for metadata, scripts or nested commands',async()=>{
  const lines=['pi','pi --mode rpc','pi -p','codex --version','codex login',
    'claude --help','claude mcp list','gemini extensions','gemini update','cc',
    'echo codex','echo "test && claude"','npm install -g @openai/codex',
    'which claude','git log # && codex','$(codex)','echo "$(claude)"','codex auth login']
  const {ai}=await aggregate(lines,'all',cal)
  assert.equal(ai.total,0)
})

test('union of dates, companion ranking, ties and optional interlude',async()=>{
  const data=await aggregate(fixture('annual'),2026,cal)
  assert.deepEqual([data.ai.total,data.ai.days,data.ai.multi],[3,2,1])
  assert.deepEqual(data.ai.leaders,['Claude Code'])
  assert.equal(data.stats.total,8)
  assert.equal(buildAnnualReport(data).chapters[5]?.id,'ai')
  const ties=await aggregate([': 1767319200:0;codex && claude'],2026,cal)
  assert.equal(ties.ai.leaders.length,2)
  assert.equal(ties.ai.multi,1)
  const one=await aggregate([': 1767319200:0;codex'],2026,cal)
  assert.equal(buildAnnualReport(one).chapters.filter(c=>c.id==='ai').length,1)
  const no=await cli(['2026','--ai','-f',samplePath('trends')])
  assert.match(no.out,/未发现/)
  const yes=await cli(['2026','--ai','-f',samplePath('annual')])
  assert.match(yes.out,/66.7%/)
  assert.match(yes.out,/Claude Code/)
  assert.ok(!yes.out.includes('FICTIONAL'))
})
