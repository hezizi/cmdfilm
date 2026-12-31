// Single-cell symbols, with the same layout in monochrome terminals.
export const gold = 215
export const jade = 115
export const sky = 117
export const iris = 147
export const coral = 210
export const muted = 245
export const ink = (text: string, tone: number, color: boolean) =>
  color && text ? `\x1b[38;5;${tone}m${text}\x1b[0m` : text

const themes: Record<string, [string, number]> = {
  film: ['▶', gold],
  opening: ['▷', gold],
  overview: ['◈', sky],
  calendar: ['▦', sky],
  hours: ['◐', iris],
  cast: ['≡', gold],
  top: ['≡', gold],
  ai: ['✦', jade],
  transition: ['⇄', iris],
  focus: ['◎', coral],
  closing: ['■', gold],
  share: ['↗', jade],
  doctor: ['+', iris]
}
export const theme = (id: string) => themes[id] ?? (['◆', gold] as const)

// Eight sub-cell heights keep small nonzero values visible. The baseline and
// pointer also encode the graph when ANSI colors are disabled.
export function histogram(
  values: number[],
  height: number,
  spacing: number,
  color: boolean,
  tone: number,
  selected = -1,
  progress = 1,
  max = Math.max(1, ...values)
) {
  const blocks = ' ▁▂▃▄▅▆▇█'
  return Array.from({ length: height }, (_, row) =>
    values
      .map((value, i) => {
        const units = Math.ceil((value / max) * height * 8 * progress) - (height - 1 - row) * 8
        const cell =
          units <= 0 && row === height - 1 ? '·' : blocks[Math.max(0, Math.min(8, units))]!
        const shade = i === selected ? gold : units <= 0 ? muted : tone
        return ink(cell.repeat(Math.max(1, spacing - 1)), shade, color)
      })
      .join(spacing === 1 ? '' : ' ')
  )
}

const digits = [
  '███/█ █/█ █/█ █/███',
  ' █ /██ / █ / █ /███',
  '███/  █/███/█  /███',
  '███/  █/ ██/  █/███',
  '█ █/█ █/███/  █/  █',
  '███/█  /███/  █/███',
  '███/█  /███/█ █/███',
  '███/  █/  █/ █ / █ ',
  '███/█ █/███/█ █/███',
  '███/█ █/███/  █/███'
]

export function numerals(value: string, tone: number, color: boolean) {
  const glyphs = [...value].map((d) => digits[Number(d)]!.split('/'))
  return Array.from({ length: 5 }, (_, i) => ink(glyphs.map((g) => g[i]).join('  '), tone, color))
}

// Without color, the caller has to mark the text some other way.
export const invert = (text: string, tone: number, color: boolean) =>
  color ? `\x1b[7;38;5;${tone}m${text}\x1b[0m` : text
