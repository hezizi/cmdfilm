import { crc32, deflateSync } from 'node:zlib'
import type { Poster } from '../report/poster.ts'
import { large } from './wordmark.ts'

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
  ':': [0, 4, 0, 0, 0, 4, 0],
  '%': [25, 25, 2, 4, 8, 19, 19],
  '-': [0, 0, 0, 14, 0, 0, 0],
  '+': [0, 4, 4, 31, 4, 4, 0],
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

// Eight rows of eight bits, in the order of the badges in the poster data.
const badges = [
  ['1000+', [0x18, 0x18, 0xff, 0x7e, 0x3c, 0x7e, 0x66, 0x42], 0xffd08a],
  ['100 D', [0x24, 0xff, 0xff, 0x81, 0xa5, 0x81, 0xa5, 0xff], 0x83e2ce],
  ['RUN', [0x08, 0x18, 0x1c, 0x3e, 0x7e, 0x76, 0x66, 0x3c], 0xff9264],
  ['YEAR', [0xe7, 0xe7, 0xe7, 0x00, 0x00, 0xe7, 0xe7, 0xe7], 0xc3a4e0],
  ['AI', [0x18, 0x7e, 0xff, 0xdb, 0xff, 0xc3, 0xff, 0x7e], 0x83e2ce],
  ['NIGHT', [0x1c, 0x38, 0x70, 0x70, 0x70, 0x79, 0x3e, 0x1c], 0x8f86e8],
  ['DAWN', [0x18, 0x00, 0x5a, 0x3c, 0x7e, 0x7e, 0x00, 0xff], 0xffc46b],
  ['WKEND', [0x14, 0x28, 0x00, 0xfc, 0xff, 0xfd, 0xfe, 0x78], 0xff9264]
] as const

// A tall phone screen, painted on a grid of 360 × 640 dots.
export const width = 1080,
  height = 1920
function chunk(tag: string, body: Buffer) {
  const out = Buffer.alloc(body.length + 12)
  out.writeUInt32BE(body.length)
  out.write(tag, 4, 'ascii')
  body.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4)
  return out
}

export function encodePoster(pixels: Buffer) {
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

export const renderPoster = (data: Poster) => encodePoster(paintPoster(data))

export function paintPoster(data: Poster) {
  const stride = width * 3 + 1
  const pixels = Buffer.alloc(stride * height)
  const paper = 0xfff2d1,
    night = 0x10132a,
    orange = 0xff9264,
    mint = 0x83e2ce,
    fog = 0xacaed0,
    violet = 0x8f86e8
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
  rect(0, 0, 360, 640, night)
  // Dusk over a lake. Fixed seed keeps the artwork reproducible.
  let seed = 73
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const shore = 158
  for (let y = 0; y < shore; y++)
    rect(0, y, 360, 1, y < 88 ? mix(night, 0x554588, y / 88) : mix(0x554588, 0xfd866d, (y - 88) / 70))
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(random() * 360),
      y = Math.floor(82 + random() * 34)
    // Keep the sky behind the year clear.
    if (x < 216) continue
    rect(x, y, 1, 1, i % 4 ? fog : paper)
  }
  const [sunX, sunY, radius] = [268, 127, 38]
  for (let y = -radius; y <= radius; y++) {
    const dx = Math.floor(Math.sqrt(radius * radius - y * y))
    if (y > 2 && y % 6 < Math.ceil(y / 12)) continue
    rect(sunX - dx, sunY + y, dx * 2 + 1, 1, mix(0xffed9a, 0xff6656, (y + radius) / (radius * 2)))
  }
  for (let i = 0; i < 16; i++) {
    const x = Math.floor(random() * 360)
    rect(x, 122 + Math.floor(random() * 26), 4 + Math.floor(random() * 30), 1, 0xffb384)
  }
  for (let y = shore; y < 198; y++) rect(0, y, 360, 1, mix(0x735286, night, (y - shore) / 40))
  for (let i = 0; i < 230; i++) {
    const y = Math.floor(random() * 36)
    const x = Math.floor(sunX + (random() - 0.5) * (82 - y))
    rect(x, shore + y, 1 + Math.floor(random() * 10), 1, mix(i % 3 ? orange : paper, night, Math.min(1, y / 34)))
  }
  function ridge(points: number[], color: number, base: number, trees: boolean) {
    for (let x = 0; x < 360; x++) {
      const pos = (x / 360) * (points.length - 1),
        i = Math.floor(pos)
      const y = Math.floor(points[i]! + (pos - i) * (points[i + 1]! - points[i]!) + random() * 3)
      rect(x, y, 1, base - y, color)
      if (trees && y < base - 10 && random() < 0.17) {
        const h = Math.floor(5 + random() * Math.min(17, base - y))
        for (let n = 0; n < h; n++) {
          const w = Math.floor(n / 5)
          rect(x - w, y - h + n, 2 * w + 1, 1, color)
        }
      }
    }
  }
  // Faint hills far away, then the year itself: one summit for each month.
  ridge([145, 149, 143, 148, 146, 151, 148, 152, 149, 146, 150, 144], 0x8a5a80, shore, false)
  const peak = Math.max(...data.months)
  const summit = (x: number) => {
    const at = Math.min(11, Math.max(0, x / 30 - 0.5)),
      i = Math.floor(at)
    const a = data.months[i]!,
      b = data.months[Math.min(11, i + 1)]!
    const ease = (1 - Math.cos((at - i) * Math.PI)) / 2
    return ((a + (b - a) * ease) / peak) * 38
  }
  for (let x = 0; x < 360; x++) {
    const rise = summit(x)
    if (rise < 1) continue
    // A little noise makes rock out of the curve, without moving its summits.
    const top = Math.round(shore - 1 - rise + (rise > 6 ? random() * 2 : 0))
    for (let y = top; y < shore; y++) {
      const shade = y === top ? 0xc3a4e0 : mix(0x7a61ae, 0x33305f, Math.max(0, (y - 118) / 40))
      rect(x, y, 1, 1, shade)
    }
  }
  data.months.forEach((n, i) => {
    text('JFMAMJJASOND'[i]!, 13 + i * 30, 149, 1, n === peak ? paper : 0xb9a3cf)
  })
  ridge([172, 176, 183, 190, 195, 199, 200, 200, 199, 196, 190, 184, 178], 0x222344, 199, true)
  ridge([181, 185, 191, 196, 200, 202, 202, 202, 202, 200, 195, 189, 183], night, 202, true)

  // Film perforations frame the picture.
  for (let x = 5; x < 360; x += 15) {
    rect(x, 4, 8, 5, mix(night, 0x554588, 0.6))
    rect(x, 631, 8, 5, 0x2b2d4c)
  }
  const right = (str: string, y: number, size: number, color = paper) =>
    text(str, 338 - (str.length * 6 - 1) * size, y, size, color)

  // The same block letters as the home page, one cell for each character.
  const [cellW, cellH] = [5, 10]
  const lines = 0xa5506a
  const strokes: Record<string, number[][]> = {
    '═': [[0, 4, 5, 1], [0, 6, 5, 1]],
    '║': [[1, 0, 1, 10], [3, 0, 1, 10]],
    '╔': [[1, 4, 4, 1], [1, 4, 1, 6], [3, 6, 2, 1], [3, 6, 1, 4]],
    '╗': [[0, 4, 4, 1], [3, 4, 1, 6], [0, 6, 2, 1], [1, 6, 1, 4]],
    '╚': [[1, 6, 4, 1], [1, 0, 1, 7], [3, 4, 2, 1], [3, 0, 1, 5]],
    '╝': [[0, 6, 4, 1], [3, 0, 1, 7], [0, 4, 2, 1], [1, 0, 1, 5]]
  }
  large.forEach((row, r) =>
    [...row].forEach((cell, c) => {
      const x = Math.floor((360 - row.length * cellW) / 2) + c * cellW,
        y = 18 + r * cellH
      if (cell === '█')
        for (let i = 0; i < cellH; i++)
          rect(x, y + i, cellW, 1, mix(0xffe9a8, 0xff7d5e, (r * cellH + i) / 50))
      else for (const [dx, dy, w, h] of strokes[cell] ?? []) rect(x + dx!, y + dy!, w!, h!, lines)
    })
  )
  text(data.year, 22, 88, 4)
  text('TERMINAL REPLAY', 122, 92, 1)
  text('THE ANNUAL CUT', 122, 104, 1, mint)

  text('COMMANDS', 22, 211, 2, orange)
  right(data.word, 211, 2, mint)
  const value = String(data.total)
  const scale = Math.min(8, Math.floor(222 / (value.length * 6 - 1)))
  const base = 297
  text(value, 22, base - 7 * scale, scale)
  rect(22 + value.length * 6 * scale, base - scale, scale * 2, scale, mint)

  // A day as a dial: midnight at the top, one ray for each hour.
  const [cx, cy] = [302, 266]
  const rush = Math.max(...data.hours)
  const top = data.hours.indexOf(rush)
  const dark = (h: number) => h < 6 || h >= 18
  for (let y = -36; y <= 36; y++)
    for (let x = -36; x <= 36; x++) {
      const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1
      const at = turn * 24 + 0.5
      const hour = Math.floor(at) % 24
      const distance = Math.hypot(x, y)
      // Keep a gap of constant width between neighbouring rays.
      const side = Math.abs((at % 1) - 0.5) * ((2 * Math.PI * distance) / 24)
      const half = (Math.PI * distance) / 24 - 0.6
      if (distance < 14 || side > half) continue
      const length = data.hours[hour] ? 3 + (data.hours[hour]! / rush) * 18 : 1
      if (distance > 14 + length) continue
      const shade = !data.hours[hour] ? 0x3a3b5c : hour === top ? paper : dark(hour) ? violet : orange
      rect(cx + x, cy + y, 1, 1, shade)
    }
  // A sun or a moon in the middle tells whether the busiest hour was by day.
  for (let y = -7; y <= 7; y++)
    for (let x = -7; x <= 7; x++) {
      if (Math.hypot(x, y) > 7) continue
      if (dark(top) && Math.hypot(x - 4, y + 3) < 6) continue
      rect(cx + x, cy + y, 1, 1, dark(top) ? paper : 0xffc46b)
    }

  // Every day of the year, one column for each week.
  const heat = [0x24264a, 0x3f5f7d, 0x4f9a9c, mint, 0xffd08a]
  const left = 21
  let month = -1
  data.levels.forEach((level, day) => {
    const cell = day + data.firstDay
    const x = left + Math.floor(cell / 7) * 6
    rect(x, 321 + (cell % 7) * 6, 5, 5, heat[level]!)
    const m = new Date(Date.UTC(Number(data.year), 0, day + 1)).getUTCMonth()
    if (m !== month) text('JFMAMJJASOND'[m]!, x, 310, 1, fog)
    month = m
  })

  const rule = (y: number) => rect(22, y, 316, 1, 0x464567)
  rule(373)
  text('BY WEEKDAY', 22, 382, 1, fog)
  const busy = Math.max(...data.weekdays)
  data.weekdays.forEach((n, i) => {
    const x = 22 + i * 17
    const h = Math.max(1, Math.round((n / busy) * 28))
    rect(x, 424 - h, 12, h, !n ? 0x3a3b5c : n === busy ? orange : i > 4 ? violet : mint)
    text('MTWTFSS'[i]!, x + 4, 428, 1, fog)
  })
  // Four quarters of the day, in one ribbon.
  text('AROUND THE CLOCK', 170, 382, 1, fog)
  const quarters = [0, 6, 12, 18].map((h) => data.hours.slice(h, h + 6).reduce((a, b) => a + b, 0))
  const shades = [violet, 0xffc46b, orange, 0x5d78c9]
  let filled = 0
  quarters.forEach((n, i) => {
    const from = Math.round((filled / data.total) * 168)
    filled += n
    const to = Math.round((filled / data.total) * 168)
    rect(170 + from, 396, to - from, 12, shades[i]!)
    const x = 170 + (i % 2) * 86,
      y = 415 + Math.floor(i / 2) * 12
    rect(x, y, 7, 7, shades[i]!)
    text(['00-06', '06-12', '12-18', '18-24'][i]!, x + 11, y, 1, fog)
    text(Math.round((100 * n) / data.total) + '%', x + 46, y, 1)
  })

  rule(443)
  const stats = [
    [String(data.active), 'ACTIVE DAYS', paper],
    [String(data.run), 'DAY STREAK', paper],
    [String(data.ai), 'AI DAYS', mint],
    [String(data.busiest), 'BUSIEST DAY', orange],
    [String(top).padStart(2, '0') + ':00', 'PEAK HOUR', paper],
    [data.weekend + '%', 'ON WEEKENDS', paper]
  ] as const
  stats.forEach(([number, label, color], i) => {
    const x = [22, 137, 253][i % 3]!,
      y = 453 + Math.floor(i / 3) * 40
    text(number, x, y, 3, color)
    text(label, x, y + 25, 1, fog)
  })

  rule(533)
  badges.forEach(([label, icon, color], i) => {
    const won = data.badges[i]
    const middle = 22 + Math.round((i + 0.5) * 39.5)
    icon.forEach((bits, row) => {
      for (let col = 0; col < 8; col++)
        if (bits & (128 >> col))
          rect(middle - 8 + col * 2, 543 + row * 2, 2, 2, won ? color : 0x34365a)
    })
    text(label, middle - Math.floor((label.length * 6 - 1) / 2), 564, 1, won ? paper : 0x50527a)
  })

  rule(580)
  // One command lasts one second, as in the closing scene of the film.
  const seconds = data.total
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  text('A FILM BY YOU', 22, 590, 1)
  text('STARRING YOUR TERMINAL', 22, 602, 1, fog)
  text('RUNTIME ' + time.map((n) => String(n).padStart(2, '0')).join(':'), 22, 614, 1, orange)
  right(install, 590, 1, mint)
  // A ticket barcode, woven from the weeks of the year.
  for (let x = 0, week = 0; x < 101; week++) {
    const level = data.levels.slice(week * 7, week * 7 + 7).reduce((a, b) => a + b, 0)
    const bar = 1 + (level % 3)
    if (week % 2 === 0) rect(237 + x, 602, Math.min(bar, 101 - x), 19, paper)
    x += week % 2 ? 1 + (level % 2) : bar
  }
  return pixels
}
