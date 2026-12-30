import { decodeZsh, type HistoryLines } from './zsh.ts'
import { recognizeAi, type AiCall } from './ai.ts'

const known = new Set([
  'git',
  'cd',
  'ls',
  'npm',
  'pnpm',
  'yarn',
  'bun',
  'node',
  'docker',
  'vim',
  'nvim',
  'ssh',
  'pwd',
  'echo',
  'cat',
  'rg',
  'grep',
  'open',
  'mkdir',
  'rm',
  'cp',
  'mv',
  'touch',
  'clear',
  'code',
  'brew',
  'npx',
  'python',
  'python3',
  'cargo',
  'go',
  'make',
  'curl',
  'cmdfilm',
  'claude',
  'codex',
  'gemini'
])

export interface SafeEvent {
  order: number
  seconds: number | null
  command: string | null
  ai: readonly AiCall[]
}

export interface ScanResult {
  dated: number
  undated: number
  broken: number
  first: number | null
  last: number | null
}

// Only split simple pipelines and conditional ANDs. On unfamiliar syntax,
// retain a known leading executable but do not guess subsequent calls.
function segments(body: string) {
  const result: string[][] = []
  let words: string[] = []
  let word = ''
  let quote = ''
  let started = false
  const flush = () => {
    if (started) words.push(word)
    word = ''
    started = false
  }
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!
    if (ch === '\\' && quote !== "'") {
      if (++i === body.length) break
      if (body[i] === '\n') continue
      word += body[i]
      started = true
    } else if (ch === quote) {
      quote = ''
    } else if (quote !== "'" && (ch === '`' || (ch === '$' && body[i + 1] === '('))) {
      // Only fully read words before the substitution can identify the main command.
      return { groups: [result[0] ?? words], nested: true }
    } else if (quote) {
      word += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      started = true
    } else if (
      (ch === '|' && !['|', '&'].includes(body[i + 1]!)) ||
      (ch === '&' && body[i + 1] === '&')
    ) {
      flush()
      if (!words.length) return { groups: [], nested: true }
      result.push(words)
      words = []
      if (ch === '&') i++
    } else if (ch === '\n' && result.length && !words.length && !started) {
      // A pipeline or && may continue on the next line of the same Zsh record.
      continue
    } else if ((ch === '#' && !started) || ';&|()<>\n'.includes(ch)) {
      break
    } else if (/\s/.test(ch)) {
      flush()
    } else {
      word += ch
      started = true
    }
  }
  if (quote) return { groups: [], nested: true }
  flush()
  if (words.length) result.push(words)
  return { groups: result, nested: false }
}

function executable(words: string[]) {
  let index = 0
  while (
    /^[a-zA-Z_]\w*=/.test(words[index] ?? '') ||
    words[index] === 'env' ||
    words[index] === 'command'
  )
    index++
  const file = words[index] ?? ''
  const name = /[$*?~{}[\]]/.test(file) ? '' : file.slice(file.lastIndexOf('/') + 1)
  return { name, args: words.slice(index + 1) }
}

function classifyRecord(body: string): Pick<SafeEvent, 'command' | 'ai'> {
  const { groups, nested } = segments(body)
  const calls = groups.map(executable)
  const name = calls[0]?.name
  const ai = nested ? [] : calls.flatMap(recognizeAi)
  const safe =
    name && (known.has(name) || (!nested && name === 'pi' && recognizeAi(calls[0]!).length))
  return { command: safe ? name : null, ai }
}

export async function scanHistory(
  lines: HistoryLines,
  emit: (event: SafeEvent) => void
): Promise<ScanResult> {
  const stats: ScanResult = { dated: 0, undated: 0, broken: 0, first: null, last: null }
  let order = 0
  for await (const row of decodeZsh(lines)) {
    order++
    stats[row.kind]++
    if (row.kind === 'broken') continue
    const seconds = row.kind === 'dated' ? row.seconds : null
    if (seconds !== null) {
      stats.first = Math.min(stats.first ?? seconds, seconds)
      stats.last = Math.max(stats.last ?? seconds, seconds)
    }
    emit({ order, seconds, ...classifyRecord(row.body) })
  }
  return stats
}
