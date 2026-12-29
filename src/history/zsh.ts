// Raw text stays inside history decoding/classification. Do not log a decoded row.
type Decoded =
  | { kind: 'dated'; seconds: number; duration: number; body: string }
  | { kind: 'undated'; body: string }
  | { kind: 'broken' }

function decodeRecord(text: string): Decoded {
  const header = /^: +(\d+):(\d+);/.exec(text)
  if (!header) {
    // An invalid extended header must not reappear in all-time command counts.
    if (/^: *(?:[+-]?\d|[^;\s]*:)/.test(text)) return { kind: 'broken' }
    return { kind: 'undated', body: text }
  }
  const seconds = Number(header[1])
  const duration = Number(header[2])
  const body = text.slice(header[0].length)
  if (!Number.isSafeInteger(duration) || seconds > 253402300799 || !body.trim()) {
    return { kind: 'broken' }
  }
  return { kind: 'dated', seconds, duration, body }
}

export type HistoryLines = Iterable<string> | AsyncIterable<string>

/** Input lines have already had their physical line terminators removed. */
export async function* decodeZsh(lines: HistoryLines): AsyncGenerator<Decoded> {
  const parts: string[] = []
  for await (const line of lines) {
    // Zsh prefixes embedded newlines with an extra backslash.
    if (line.endsWith('\\')) {
      parts.push(line.slice(0, -1))
      continue
    }
    parts.push(line)
    const text = parts.join('\n')
    parts.length = 0
    if (text.trim()) yield decodeRecord(text)
  }
  if (parts.length) yield { kind: 'broken' }
}
