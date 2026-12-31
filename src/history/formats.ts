import { decodeZsh, type Decoded, type HistoryLines } from './zsh.ts'

export const shells = ['zsh', 'bash', 'fish', 'powershell', 'cmd'] as const
export type Shell = (typeof shells)[number]
export type Format = Shell | 'plain'
export function parseShell(value?: string) {
  const name = value?.toLowerCase().replace(/\.exe$/, '')
  return name === 'pwsh' ? 'powershell' : shells.find((s) => s === name)
}

export interface HistoryFile {
  format: Format
  lines: HistoryLines
}
export type HistoryInput =
  | HistoryLines
  | {
      files: AsyncIterable<HistoryFile>
      diagnostics: { unreadable: number }
      installed?: (name: string) => boolean
      folder?: (path: string) => boolean
    }

function record(body: string, seconds?: number): Decoded {
  if (!body.trim()) return { kind: 'broken' }
  if (seconds === undefined) return { kind: 'undated', body }
  if (!Number.isSafeInteger(seconds) || seconds < 0 || seconds > 253402300799)
    return { kind: 'broken' }
  return { kind: 'dated', seconds, duration: 0, body }
}

// Bash timestamp markers delimit entries, including literal embedded newlines.
async function* bash(lines: HistoryLines): AsyncGenerator<Decoded> {
  let seconds: number | undefined
  let parts: string[] = []
  for await (const line of lines) {
    if (/^#\d+$/.test(line)) {
      if (seconds !== undefined) yield record(parts.join('\n'), seconds)
      seconds = Number(line.slice(1))
      parts = []
    } else if (seconds !== undefined) parts.push(line)
    else if (line.trim()) yield record(line)
  }
  if (seconds !== undefined) yield record(parts.join('\n'), seconds)
}

async function* fish(lines: HistoryLines): AsyncGenerator<Decoded> {
  let body: string | undefined
  let seconds: number | undefined
  for await (const line of lines) {
    if (line.startsWith('- cmd:')) {
      if (body !== undefined) yield record(body, seconds)
      body = line.slice(6).trimStart().replace(/\\([n\\])/g, (_, c) => c === 'n' ? '\n' : c)
      seconds = undefined
    } else if (/^ +when:/.test(line)) {
      const value = line.slice(line.indexOf(':') + 1).trim()
      seconds = /^\d+$/.test(value) ? Number(value) : NaN
    }
    // Ignore paths and other metadata, even if they contain command names.
  }
  if (body !== undefined) yield record(body, seconds)
}

export async function* decode({ format, lines }: HistoryFile): AsyncGenerator<Decoded> {
  if (format === 'zsh') return yield* decodeZsh(lines)
  if (format === 'bash') return yield* bash(lines)
  if (format === 'fish') return yield* fish(lines)
  let pending = ''
  for await (const line of lines) {
    if (format === 'powershell' && line.endsWith('`')) {
      pending += line.slice(0, -1) + '\n'
      continue
    }
    if (pending || line.trim()) yield record(pending + line)
    pending = ''
  }
  if (pending) yield { kind: 'broken' }
}
