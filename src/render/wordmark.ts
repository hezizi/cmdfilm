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
const large = Array.from({ length: 6 }, (_, y) => letters.map((l) => l[y]).join(''))
const small = [
  '█▀▀ █▄ ▄█ █▀▄ █▀▀ █ █   █▄ ▄█',
  '█   █ ▀ █ █ █ █▀▀ █ █   █ ▀ █',
  '▀▀▀ ▀   ▀ ▀▀  ▀   ▀ ▀▀▀ ▀   ▀'
]
const sunset = [222, 222, 215, 215, 209, 209]

// CMDFILM in the colors of the sunset, with its shadow a shade darker.
// It is revealed from left to right. Nothing is returned when it cannot fit.
export function wordmark(width: number, height: number, color: boolean, f = 1) {
  const rows = width >= 57 && height >= 6 ? large : width >= 29 && height >= 3 ? small : []
  return rows.map((row, y) => {
    const shown = Math.ceil(row.length * Math.min(1, f * 1.25))
    const text = row.slice(0, shown).padEnd(row.length)
    const tone = sunset[Math.floor((y * 6) / rows.length)]!
    return text.replace(/[█▀▄]+|[╔╗╚╝═║]+/g, (part) =>
      ink(part, /[█▀▄]/.test(part) ? tone : 131, color)
    )
  })
}
