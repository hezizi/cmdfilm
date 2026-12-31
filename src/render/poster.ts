import { crc32, deflateSync } from 'node:zlib'
import type { Poster } from '../report/poster.ts'

// Each glyph has seven rows of five bits. No system font or native canvas.
const font: Record<string, number[]> = {
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 16, 30, 1, 1, 30],
  '6': [14, 16, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 1, 14],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [15, 16, 16, 16, 16, 16, 15],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [15, 16, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '>': [16, 8, 4, 2, 4, 8, 16],
  '.': [0, 0, 0, 0, 0, 0, 4],
  '/': [1, 1, 2, 4, 8, 16, 16],
  // The lowercase letters of the install command. A descender adds an eighth row.
  '@': [14, 17, 23, 21, 23, 16, 14],
  c: [0, 0, 15, 16, 16, 16, 15],
  d: [1, 1, 15, 17, 17, 17, 15],
  f: [6, 8, 28, 8, 8, 8, 8],
  i: [4, 0, 12, 4, 4, 4, 14],
  l: [12, 4, 4, 4, 4, 4, 14],
  m: [0, 0, 26, 21, 21, 21, 21],
  n: [0, 0, 30, 17, 17, 17, 17],
  p: [0, 0, 30, 17, 17, 30, 16, 16],
  u: [0, 0, 17, 17, 17, 17, 15],
  x: [0, 0, 17, 10, 4, 10, 17],
  y: [0, 0, 17, 17, 17, 15, 1, 14]
}
export const install = 'npx @yuci/cmdfilm'
const width = 1080,
  height = 1350
function chunk(tag: string, body: Buffer) {
  const out = Buffer.alloc(body.length + 12)
  out.writeUInt32BE(body.length)
  out.write(tag, 4, 'ascii')
  body.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4)
  return out
}

function png(pixels: Buffer) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

function mix(a: number, b: number, t: number) {
  let rgb = 0
  for (const shift of [16, 8, 0]) {
    const x = (a >> shift) & 255,
      y = (b >> shift) & 255
    rgb |= Math.round(x + (y - x) * t) << shift
  }
  return rgb
}

export function renderPoster(data: Poster) {
  const stride = width * 3 + 1
  const pixels = Buffer.alloc(stride * height)
  const paper = 0xfff2d1,
    night = 0x10132a,
    orange = 0xff9264,
    mint = 0x83e2ce,
    fog = 0xacaed0
  function rect(x: number, y: number, w: number, h: number, rgb: number) {
    const left = Math.max(0, x * 3),
      right = Math.min(width, (x + w) * 3)
    if (right <= left) return
    const start = Math.max(0, y * 3),
      end = Math.min(height, (y + h) * 3)
    for (let row = start; row < end; row++) {
      const base = row * stride + 1
      for (let i = base + left * 3; i < base + right * 3; i += 3) {
        pixels[i] = rgb >> 16
        pixels[i + 1] = rgb >> 8
        pixels[i + 2] = rgb
      }
    }
  }
  function text(str: string, x: number, y: number, size: number, color = paper) {
    for (const letter of str) {
      if (letter !== ' ')
        font[letter]!.forEach((bits, row) => {
          for (let col = 0; col < 5; col++)
            if (bits & (16 >> col)) rect(x + col * size, y + row * size, size, size, color)
        })
      x += 6 * size
    }
  }
  rect(0, 0, 360, 450, night)
  // Dusk over a lake. Fixed seed keeps the artwork reproducible.
  let seed = 73
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let y = 0; y < 165; y++)
    rect(
      0,
      y,
      360,
      1,
      y < 90 ? mix(night, 0x554588, y / 90) : mix(0x554588, 0xfd866d, (y - 90) / 75)
    )
  for (let i = 0; i < 116; i++) {
    const x = Math.floor(random() * 360),
      y = Math.floor(random() * 118)
    if (y < 36 || (x < 188 && y < 104)) continue
    rect(x, y, 1, 1, i % 4 ? fog : paper)
    if (i % 15 === 0) {
      rect(x - 2, y, 5, 1, paper)
      rect(x, y - 2, 1, 5, paper)
    }
  }
  for (let y = -53; y <= 53; y++) {
    const dx = Math.floor(Math.sqrt(53 * 53 - y * y))
    if (y > 2 && y % 8 < Math.ceil(y / 13)) continue
    rect(258 - dx, 104 + y, dx * 2 + 1, 1, mix(0xffed9a, 0xff6656, (y + 53) / 106))
  }
  for (let i = 0; i < 24; i++) {
    const x = Math.floor(random() * 360)
    rect(x, 108 + Math.floor(random() * 44), 4 + Math.floor(random() * 37), 1, 0xffb384)
  }
  for (let y = 164; y < 224; y++) rect(0, y, 360, 1, mix(0x735286, night, (y - 164) / 60))
  for (let i = 0; i < 420; i++) {
    const y = Math.floor(random() * 56)
    const x = Math.floor(258 + (random() - 0.5) * (112 - y))
    rect(
      x,
      164 + y,
      1 + Math.floor(random() * 12),
      1,
      mix(i % 3 ? orange : paper, night, Math.min(1, y / 53))
    )
  }
  function ridge(points: number[], color: number, base: number, trees: boolean) {
    for (let x = 0; x < 360; x++) {
      const pos = (x / 360) * (points.length - 1),
        i = Math.floor(pos)
      const y = Math.floor(points[i]! + (pos - i) * (points[i + 1]! - points[i]!) + random() * 3)
      rect(x, y, 1, base - y, color)
      if (trees && y < base - 10 && random() < 0.17) {
        const h = Math.floor(5 + random() * Math.min(26, base - y))
        for (let n = 0; n < h; n++) {
          const w = Math.floor(n / 5)
          rect(x - w, y - h + n, 2 * w + 1, 1, color)
        }
      }
    }
  }
  ridge([114, 132, 106, 138, 119, 140, 132, 150, 158, 136, 150, 122, 105], 0x664879, 165, false)
  ridge([112, 129, 119, 139, 135, 158, 165, 172, 159, 150, 124], 0x363463, 165, false)
  ridge([129, 138, 150, 158, 163, 170, 183, 201, 210, 187, 166, 147], 0x222344, 177, true)
  ridge([144, 156, 173, 179, 193, 200, 220, 231, 240, 217, 192, 177, 166], night, 224, true)
  text('> CMDFILM', 22, 20, 2, mint)
  text(data.year, 20, 49, 7)
  const right = (str: string, y: number, size: number, color = paper) =>
    text(str, 338 - (str.length * 6 - 1) * size, y, size, color)
  right('TERMINAL REPLAY', 18, 1)
  right(install, 29, 1, mint)
  text('COMMANDS', 22, 237, 2, orange)
  right(data.word, 237, 2, mint)
  const value = String(data.total)
  const scale = Math.min(9, Math.floor(296 / (value.length * 6 - 1)))
  text(value, 22, 262, scale)
  rect(22 + value.length * 6 * scale, 262 + 6 * scale, scale * 2, scale, mint)
  const months = data.months
  const peak = Math.max(...months)
  months.forEach((n, i) => {
    const x = 22 + 27 * i
    const h = Math.ceil((n / peak) * 34)
    rect(x, 373 - Math.max(h, 1), 19, Math.max(h, 1), n === peak ? orange : n ? mint : 0x484864)
    text(String(i + 1).padStart(2, '0'), x + 4, 380, 1, fog)
  })
  rect(22, 397, 316, 1, 0x464567)
  for (const [x, n, label, color] of [
    [22, data.active, 'ACTIVE DAYS', paper],
    [137, data.run, 'DAY STREAK', paper],
    [253, data.ai, 'AI DAYS', mint]
  ] as const) {
    text(String(n), x, 408, 3, color)
    text(label, x, 433, 1, fog)
  }
  return png(pixels)
}
