// Raw text stays inside history decoding/classification. Do not log a decoded row.
export type Decoded =
  | { kind: 'dated'; seconds: number; duration: number; body: string }
  | { kind: 'undated'; body: string }
  | { kind: 'broken' }

// A header is confined to the first physical line. The command may span many.
function parseHeader(text: string) {
  const header = /^: +(\d+):(\d+);/.exec(text)
  if (!header) {
    return /^: *(?:[+-]?\d|[^;\s]*:)/.test(text) ? 'broken' : 'undated'
  }
  const seconds = Number(header[1])
  const duration = Number(header[2])
  if (!Number.isSafeInteger(duration) || seconds > 253402300799) return 'broken'
  return { seconds, duration, length: header[0].length }
}

function decodeRecord(text: string): Decoded {
  const header = parseHeader(text)
  if (header === 'broken') return { kind: 'broken' }
  if (header === 'undated') return { kind: 'undated', body: text }
  const { seconds, duration, length } = header
  const body = text.slice(length)
  if (!body.trim()) return { kind: 'broken' }
  return { kind: 'dated', seconds, duration, body }
}

export type HistoryLines = Iterable<string> | AsyncIterable<string>

/** Input lines have already had their physical line terminators removed. */
export async function* decodeZsh(lines: HistoryLines): AsyncGenerator<Decoded> {
  const parts: string[] = []
  for await (const line of lines) {
    if (
      parts.length &&
      parseHeader(parts[0]!) === 'broken' &&
      typeof parseHeader(line) === 'object'
    ) {
      yield { kind: 'broken' }
      parts.length = 0
    }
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
