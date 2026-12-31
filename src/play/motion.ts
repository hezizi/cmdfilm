import { columns, gold, ink } from '../render/terminal.ts'
import { theme } from '../render/visual.ts'
import { viewport } from '../render/viewport.ts'
import {
  pictureBlocks,
  pictureSize,
  placePicture,
  type Picture,
  type PictureMode
} from '../render/picture.ts'
import type { State } from './navigation.ts'
import type { Screen } from './screens.ts'

const help = [
  'Space / Enter   补全动画或翻屏',
  '← / →           上一屏 / 下一屏',
  '↑ / ↓           上一幕 / 下一幕',
  'Home / End      序幕 / 尾声',
  'r 重播本屏   g 竞猜   t 回溯',
  'm 探索   s 存图   片尾 e 彩蛋',
  'c 日历   a 搭档   d 对决   v 自动',
  '猜题时 ↑ ↓ 选择，回车揭晓，空格跳过',
  '1 导演 2 生存 3 记忆 4 奖杯 5 抽片',
  '? / Esc 关闭帮助   q 退出放映'
]
const cutHelp = [
  ...help.slice(0, 4),
  'v 自动   r 重播   t 回溯   d 对决',
  'Esc 返回剪辑台   q 退出',
  '? / Esc 关闭帮助'
]

const durations: Record<NonNullable<Screen['effect']>, number> = {
  roll: 1600,
  panorama: 1100,
  reveal: 1000,
  count: 800,
  calendar: 720,
  bars: 480,
  recast: 2400,
  rehearsal: 8000
}

export function frame(
  list: Screen[],
  state: State,
  cols: number,
  rows: number,
  color: boolean,
  elapsed: number,
  score?: string,
  auto = false,
  projected = false
) {
  const screen = list[state.index]!
  const duration = screen.duration ?? durations[screen.effect ?? 'bars']
  const progress = state.animating ? Math.min(1, elapsed / duration) : 1
  const [icon, accent] = theme(screen.id)
  const chapter = screen.chapter
  const page =
    projected && chapter
      ? '剪辑 ' + screen.page + '/' + screen.pages
      : chapter
        ? '幕 ' + chapter + '/' + list.at(-1)!.chapter + '  ' + screen.page + '/' + screen.pages
        : ''
  const label = state.help ? '?  放映帮助' : (chapter ? icon + '  ' : '') + screen.title
  const content = state.help
    ? projected
      ? cutHelp
      : help
    : screen.lines(progress, state.cursor, state.variant, score)
  // A short shutter opens from the middle, without slicing colored text.
  if (
    !state.help &&
    screen.chapter !== 0 &&
    screen.page === 1 &&
    screen.effect !== 'rehearsal' &&
    progress < 0.24
  ) {
    const center = (content.length - 1) / 2
    const radius = ((progress / 0.24) * content.length) / 2
    for (const [i, line] of content.entries()) {
      if (Math.abs(i - center) > radius) content[i] = ' '.repeat(columns(line))
    }
  }
  function shortcuts() {
    if (state.help) return 'Esc 返回  ·  q 退出'
    if (projected) {
      if (auto) return '▶ 自动放映   v 暂停   Esc 回剪辑台'
      if (screen.scene === 'credits') return 'p 重映   Esc 回剪辑台   q 退出'
      if (screen.scene === 'rewind') return '[ ] 换日  t 跳转  Esc 回剪辑台'
      if (screen.scene === 'duel') return '[ ] 月份  d 换组  Esc 回剪辑台'
      return 'Space 翻屏  v 自动  Esc 回剪辑台'
    }
    if (auto) return '▶ 自动放映   v 暂停   q 退出'
    if (screen.scene === 'credits') return 's 存图  e 彩蛋  p 重映  q 退出'
    if (screen.scene === 'duel') return '[ ] 月份  d 换组  Space 继续'
    if (screen.scene === 'rewind') return '[ ] 换日  t 跳转  c 查看  Space 继续'
    if (!chapter) return 'Space 开映  v 自动  m 片场  q 退出'
    const action = progress < 1 ? '跳过动画' : '下一屏'
    const branch = screen.plot
      ? '[] 读数'
      : screen.id === 'ai'
        ? 'a 搭档'
        : screen.id === 'calendar'
          ? 'c 选日'
          : '? 帮助'
    return 'Space ' + action + '  ' + branch + '  m 探索  q 退出'
  }
  const text = drawPage(
    {
      label,
      page,
      content,
      prompt: shortcuts(),
      accent,
      centered: !chapter && !state.help,
      progress: chapter ? state.index / (list.length - 1) : undefined
    },
    cols,
    rows,
    color
  )
  return { text, done: progress === 1 }
}

export interface Page {
  label: string
  page: string
  content: string[]
  prompt: string
  accent?: number
  centered?: boolean
  progress?: number
  // Ask for another frame soon. The page keeps its own clock.
  animating?: boolean
  // Takes the place of the content wherever colors are available.
  picture?: Picture
}

export function drawPage(
  { label, page, content, prompt, accent = gold, centered, progress, picture }: Page,
  cols: number,
  rows: number,
  color: boolean,
  mode: PictureMode = 'ansi'
) {
  const { width, height, top } = viewport(cols, rows)
  const shown = color ? picture : undefined
  const size = pictureSize(width, height)
  if (shown)
    content = mode === 'kitty' ? [''] : pictureBlocks(shown.pixels, size.cols, size.rows, mode)
  const left = ' '.repeat(Math.floor((cols - width) / 2))
  const center = (s: string) => ' '.repeat(Math.max(0, Math.floor((width - columns(s)) / 2))) + s
  const header =
    ink(label, accent, color) + ' '.repeat(Math.max(1, width - columns(label + page))) + page
  const line = ink('─'.repeat(width), 240, color)
  const indent = ' '.repeat(
    Math.max(0, Math.floor((width - Math.max(...content.map(columns))) / 2))
  )
  const body = content.map((l) => (!centered ? indent + l : center(l)))
  const before = Math.floor((height - body.length) / 2)
  const filled = Math.round((progress ?? 0) * width)
  const footer =
    progress === undefined
      ? line
      : ink('━'.repeat(filled), accent, color) + ink('─'.repeat(width - filled), 240, color)
  const shortcuts = columns(prompt) > width ? prompt.replaceAll('  ', ' ') : prompt
  const lines = [
    ...Array<string>(top).fill(''),
    header,
    line,
    ...Array<string>(before).fill(''),
    ...body,
    ...Array<string>(height - body.length - before).fill(''),
    footer,
    center(
      shortcuts.replace(/Space|Enter|Esc|←|→|↑|↓|\[|\]|\b[a-z]\b|\?/g, (key) =>
        ink(key, accent, color)
      )
    )
  ]
  // Leave a row clear to avoid scrolling the alternate buffer.
  const text = '\x1b[H' + lines.map((s) => left + s + '\x1b[K').join('\r\n') + '\x1b[J'
  if (!shown || mode !== 'kitty') return text
  // Below the top margin, the label and its line. Terminal positions start at 1.
  const y = top + 3 + Math.floor((height - size.rows) / 2)
  const x = 1 + Math.floor((cols - size.cols) / 2)
  return text + `\x1b[${y};${x}H` + placePicture(shown.png, size.rows)
}
