import { ink } from './visual.ts'

const letters = [
  [' ██████╗', '██╔════╝', '██║     ', '██║     ', '╚██████╗', ' ╚═════╝'],
  ['███╗   ███╗', '████╗ ████║', '██╔████╔██║', '██║╚██╔╝██║', '██║ ╚═╝ ██║', '╚═╝     ╚═╝'],
  ['██████╗ ', '██╔══██╗', '██║  ██║', '██║  ██║', '██████╔╝', '╚═════╝ '],
  ['███████╗', '██╔════╝', '█████╗  ', '██╔══╝  ', '██║     ', '╚═╝     '],
  ['██╗', '██║', '██║', '██║', '██║', '╚═╝'],
  ['██╗     ', '██║     ', '██║     ', '██║     ', '███████╗', '╚══════╝'],
  ['███╗   ███╗', '████╗ ████║', '██╔████╔██║', '██║╚██╔╝██║', '██║ ╚═╝ ██║', '╚═╝     ╚═╝']
]
// The same solid strokes and shadow as the title, one row shorter.
const author = [
  ['██╗ ██╗', '╚████╔╝', ' ╚██╔╝ ', '  ██║  ', '  ╚═╝  '],
  ['██╗ ██╗', '██║ ██║', '██║ ██║', '╚████╔╝', ' ╚═══╝ '],
  [' █████╗', '██╔═══╝', '██║    ', '╚█████╗', ' ╚════╝'],
  ['██╗', '██║', '██║', '██║', '╚═╝']
]
const join = (glyphs: string[][]) => glyphs[0]!.map((_, y) => glyphs.map((g) => g[y]).join(''))
export const large = join(letters)
const small = [
  '█▀▀ █▄ ▄█ █▀▄ █▀▀ █ █   █▄ ▄█',
  '█   █ ▀ █ █ █ █▀▀ █ █   █ ▀ █',
  '▀▀▀ ▀   ▀ ▀▀  ▀   ▀ ▀▀▀ ▀   ▀'
]
const signature = join(author)
const compact = ['█ █ █ █ █▀▀ █', '▀█▀ █ █ █   █', ' ▀  ▀▀▀ ▀▀▀ ▀']
const sunset = [222, 222, 215, 215, 209, 209]
const between = 3

// CMDFILM in the colors of the sunset, with its shadow a shade darker, signed
// at the lower right in the same style. It is revealed from left to right, and
// is empty when it cannot fit.
export function wordmark(width: number, height: number, color: boolean, f = 1) {
  const rows = width >= 57 && height >= 6 ? large : width >= 29 && height >= 3 ? small : []
  if (!rows.length) return []
  const size = rows[0]!.length
  // The small title is already the smallest artwork, so plain letters sign it.
  const options = rows === large ? [signature, compact] : [['YUCI']]
  const fitting = options.find((o) => size + between + o[0]!.length <= width)
  // Too narrow to sign beside the title: sign below it, where height allows.
  const below = !fitting && height > rows.length + signature.length
  const art = fitting ?? signature
  const total = fitting ? size + between + art[0]!.length : size
  const shown = Math.ceil(total * Math.min(1, f * 1.25))
  const tone = (y: number, count: number) => sunset[Math.floor((y * 6) / count)]!
  const paint = (text: string, shade: number) =>
    text.replace(/[█▀▄]+|[╔╗╚╝═║]+|[A-Z]+/g, (part) =>
      ink(part, /[╔╗╚╝═║]/.test(part) ? 131 : shade, color)
    )
  const lines = rows.map((row, y) => {
    const shade = tone(y, rows.length)
    const title = paint(row.slice(0, shown).padEnd(size), shade)
    if (!fitting) return title
    // Both share a baseline, so a row has the same shade all the way across.
    const sign = art[y - rows.length + art.length] ?? ''
    const start = Math.max(0, shown - size - between)
    return title + ' '.repeat(between) + paint(sign.slice(0, start).padEnd(art[0]!.length), shade)
  })
  if (!below) return lines
  const signed = art.map((row, y) => paint((f < 0.8 ? '' : row).padStart(size), tone(y + 1, 6)))
  return [...lines, ' '.repeat(size), ...signed]
}
