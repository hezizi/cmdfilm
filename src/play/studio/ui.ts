import { columns } from '../../render/terminal.ts'
import { gold, ink, jade, muted } from '../../render/visual.ts'
import type { Page } from '../motion.ts'

export interface Activity {
  back?(): boolean
  press(key: string): void
  page(width: number, height: number): Page
}

export const confirm = (key: string) => key === 'enter' || key === 'return'

export function move(key: string, index: number, length: number) {
  if (length < 2) return 0
  if (key === 'home') return 0
  if (key === 'end') return length - 1
  const step = key === 'up' || key === 'left' ? -1 : key === 'down' || key === 'right' ? 1 : 0
  return (index + length + step) % length
}

export function shuffle<T>(items: readonly T[]) {
  const deck = [...items]
  for (let n = deck.length - 1; n > 0; n--) {
    const i = Math.floor(Math.random() * (n + 1))
    ;[deck[n], deck[i]] = [deck[i]!, deck[n]!]
  }
  return deck
}

export function windowed<T>(
  items: T[],
  cursor: number,
  size: number,
  row: (v: T, i: number) => string
) {
  const from = Math.max(0, Math.min(items.length - size, cursor - Math.floor(size / 2)))
  return items.slice(from, from + size).map((item, i) => row(item, from + i))
}

export function columnsOf(left: string[], right: string[], width: number, color: boolean) {
  return Array.from({ length: Math.max(left.length, right.length) }, (_, i) => {
    const l = left[i] ?? ''
    return l + ' '.repeat(width - columns(l)) + ink('│', muted, color) + '  ' + (right[i] ?? '')
  })
}

export function meter(n: number, total: number, size: number, color: boolean, tone = jade) {
  const limit = Math.round((size * n) / Math.max(1, total))
  return ink('━'.repeat(limit), tone, color) + ink('╌'.repeat(size - limit), muted, color)
}

export function missing(label: string, scope: string, reason: string, color: boolean): Page {
  return {
    label,
    page: scope,
    content: [reason, '', ink('试试 cmdfilm --demo', gold, color)],
    prompt: 'Esc 返回  q 退出'
  }
}
