import { columns, gold, ink, jade } from '../render/terminal.ts'
import type { State } from './navigation.ts'
import type { Screen } from './screens.ts'

const help = [
  'Space / Enter   补全动画或翻屏',
  '← / →           上一屏 / 下一屏',
  '↑ / ↓           上一幕 / 下一幕',
  'Home / End      序幕 / 尾声',
  'r               重播本屏动画',
  '? / Esc         关闭帮助',
  'q               退出放映'
]

export function frame(
  list: Screen[],
  state: State,
  cols: number,
  rows: number,
  color: boolean,
  elapsed: number
) {
  const screen = list[state.index]!
  const duration = screen.effect === 'calendar' ? 720 : 480
  const progress = state.animating ? Math.min(1, elapsed / duration) : 1
  const accent = screen.id === 'ai' ? jade : gold
  const width = Math.min(88, cols - 4)
  const left = ' '.repeat(Math.floor((cols - width) / 2))
  const center = (s: string) => ' '.repeat(Math.max(0, Math.floor((width - columns(s)) / 2))) + s
  const chapter = screen.chapter
  const page = chapter
    ? '幕 ' + chapter + '/' + list.at(-1)!.chapter + '  ' + screen.page + '/' + screen.pages
    : ''
  const label = state.help ? '放映帮助' : screen.title
  const header =
    ink(label, accent, color) + ' '.repeat(Math.max(1, width - columns(label + page))) + page
  const line = ink('─'.repeat(width), 240, color)
  const content = state.help ? help : screen.lines(progress)
  const indent = ' '.repeat(
    Math.max(0, Math.floor((width - Math.max(...content.map(columns))) / 2))
  )
  const body = content.map((l) => (chapter || state.help ? indent + l : center(l)))
  const before = Math.floor((rows - 6 - body.length) / 2)
  const action = !chapter ? '开始放映' : progress < 1 ? '跳过动画' : '下一屏'
  const prompt = state.help
    ? 'Esc 返回  ·  q 退出'
    : state.index === list.length - 1
      ? '← 回看  ·  ? 帮助  ·  q 退出'
      : 'Space ' + action + '  ·  ? 帮助  ·  q 退出'
  const lines = [
    '',
    header,
    line,
    ...Array<string>(before).fill(''),
    ...body,
    ...Array<string>(rows - 6 - body.length - before).fill(''),
    line,
    center(prompt)
  ]
  // Leave a row clear to avoid scrolling the alternate buffer.
  const text = '\x1b[H' + lines.map((s) => left + s + '\x1b[K').join('\r\n') + '\x1b[J'
  return { text, done: progress === 1 }
}
