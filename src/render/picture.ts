import { height, width } from './poster.ts'

export interface Picture {
  // Raw scanlines for block characters, and the finished file for real images.
  pixels: Buffer
  png: Buffer
}
export type PictureMode = 'kitty' | 'truecolor' | 'ansi'

// Ghostty and kitty draw images. A multiplexer would swallow or misplace them.
export function pictureMode(env: NodeJS.ProcessEnv): PictureMode {
  const direct = !env.TMUX && !env.STY
  if (direct && (/^xterm-(ghostty|kitty)$/.test(env.TERM ?? '') || env.TERM_PROGRAM === 'ghostty'))
    return 'kitty'
  return /^(truecolor|24bit)$/.test(env.COLORTERM ?? '') ? 'truecolor' : 'ansi'
}

// The largest size that fits, for cells about twice as tall as they are wide.
export function pictureSize(cols: number, rows: number) {
  const ratio = (2 * width) / height
  const size = Math.max(1, Math.min(rows, Math.floor(cols / ratio)))
  return { cols: Math.floor(size * ratio), rows: size }
}

const id = 2026
export const erasePicture = `\x1b_Ga=d,d=I,i=${id},q=2\x1b\\`

// Only the height is sent, so the terminal keeps the proportions for any font.
// Quiet mode matters: a reply would arrive on stdin as key presses.
export function placePicture(png: Buffer, rows: number) {
  const parts = png.toString('base64').match(/.{1,4096}/g)!
  return parts
    .map((part, i) => {
      const keys = i ? '' : `a=T,f=100,i=${id},r=${rows},C=1,`
      return `\x1b_G${keys}q=2,m=${i < parts.length - 1 ? 1 : 0};${part}\x1b\\`
    })
    .join('')
}

// The nearest entry of the 6 × 6 × 6 color cube.
const cube = (rgb: number[]) => {
  const [r, g, b] = rgb.map((n) => (n < 48 ? 0 : n < 115 ? 1 : Math.floor((n - 35) / 40)))
  return 16 + 36 * r! + 6 * g! + b!
}

// Each cell holds two pixels: the upper half block and its background.
export function pictureBlocks(pixels: Buffer, cols: number, rows: number, mode: PictureMode) {
  const stride = width * 3 + 1
  function average(col: number, row: number) {
    const [left, right] = [col, col + 1].map((n) => Math.floor((n * width) / cols))
    const [top, bottom] = [row, row + 1].map((n) => Math.floor((n * height) / (rows * 2)))
    const sum = [0, 0, 0]
    let count = 0
    // The artwork is painted in dots of 3 × 3 pixels.
    for (let y = top!; y < bottom!; y += 3)
      for (let x = left!; x < right!; x += 3, count++)
        for (let c = 0; c < 3; c++) sum[c]! += pixels[y * stride + 1 + x * 3 + c]!
    return sum.map((n) => Math.round(n / count))
  }
  const tone = (rgb: number[]) => (mode === 'ansi' ? '5;' + cube(rgb) : '2;' + rgb.join(';'))
  return Array.from(
    { length: rows },
    (_, y) =>
      Array.from(
        { length: cols },
        (_, x) => `\x1b[38;${tone(average(x, y * 2))};48;${tone(average(x, y * 2 + 1))}m▀`
      ).join('') + '\x1b[0m'
  )
}
