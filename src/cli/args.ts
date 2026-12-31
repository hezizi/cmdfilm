import { parseArgs as parse } from 'node:util'
import type { Range } from '../stats/aggregate.ts'
import { parseShell, type Shell } from '../history/formats.ts'

export interface Query {
  shell?: Shell
  range: Range
  view: 'annual' | 'summary' | 'share' | 'heatmap' | 'ai' | 'top' | 'doctor' | 'help' | 'version'
  file?: string
  demo: boolean
  exportPng: boolean
  output?: string
  noMotion: boolean
  plain: boolean
  play: boolean
  interactive: boolean
  color: boolean
  top: number
}

export const help = `行影 · CmdFilm
Every command tells a story.

  cmdfilm [年份] [选项]
  cmdfilm                打开首页，方向键选择，回车进入
  cmdfilm --demo         体验虚构片场，不读取本机历史
  cmdfilm --demo -p      直接放映虚构年报
  cmdfilm --plain        今天、本月、今年的纯文本概览
  cmdfilm 2026           查看年度报告
  cmdfilm 2026 -p        逐幕放映，空格继续，? 帮助，q 退出
  cmdfilm 2026 --export png -o year.png

时间范围
      --today            仅今天
      --year             今年年报
      --all              全部留存历史

独立视图
  -i, --interactive      片场与年度数据。1 导演模式，2 极限生存
                         3 肌肉记忆，4 成就博物馆，5 随机放映
  -p, --play             互动放映，v 自动，g 竞猜，? 帮助
  -t, --top <n>          常用命令排行，默认今年
  -s, --share            公开截图摘要
      --export png       保存年度纪念图，默认 cmdfilm-年份.png
  -o, --output <path>    指定 PNG 文件名，不覆盖已有文件
      --ai               AI 搭档与调用记录
      --heatmap          年度活动日历
      --doctor           历史文件诊断

通用选项
  -f, --file <path>      只读取指定文件
      --shell <名称>     zsh、bash、fish、powershell（pwsh）、cmd
      --no-motion        关闭放映动效
      --no-color         关闭颜色
      --plain            纯文本
  -h, --help             使用帮助
  -v, --version          版本

默认合并已导出的 HISTFILE 和各 Shell 的常用历史文件。--shell 可限定来源或指定文件格式。
全部记录均无时间戳时，概览、排行和 AI 默认展示全部历史。
CMD 当前会话可运行 doskey /history | cmdfilm --shell cmd --all。
管道、重定向和 --plain 输出纯文本。探索与放映需要交互终端，至少 40 列、16 行。
--top 和 --ai 可搭配任一范围。--interactive、--play、--share 和 --heatmap 仅支持年度。`

export function parseArgs(args: string[], currentYear: number): Query {
  const {
    values: v,
    positionals,
    tokens
  } = parse({
    args,
    allowPositionals: true,
    tokens: true,
    options: {
      shell: { type: 'string' },
      file: { type: 'string', short: 'f' },
      plain: { type: 'boolean' },
      demo: { type: 'boolean' },
      interactive: { type: 'boolean', short: 'i' },
      play: { type: 'boolean', short: 'p' },
      export: { type: 'string' },
      output: { type: 'string', short: 'o' },
      share: { type: 'boolean', short: 's' },
      ai: { type: 'boolean' },
      heatmap: { type: 'boolean' },
      'no-motion': { type: 'boolean' },
      'no-color': { type: 'boolean' },
      today: { type: 'boolean' },
      year: { type: 'boolean' },
      all: { type: 'boolean' },
      top: { type: 'string', short: 't' },
      doctor: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' }
    }
  })
  if (v.export !== undefined) {
    if (v.export !== 'png') throw new Error()
    v.share = true
  }
  if (
    v.output !== undefined &&
    (!v.export || !/\.png$/i.test(v.output) || /[\x00-\x1f]/.test(v.output))
  )
    throw new Error()
  const shell = parseShell(v.shell)
  if (v.shell !== undefined && !shell) throw new Error()
  const flags = tokens.filter((t) => t.kind === 'option')
  const year = positionals[0]
  if (new Set(flags.map((t) => t.name)).size !== flags.length || v.file?.trim() === '')
    throw new Error()
  if (year !== undefined && (!/^\d{4}$/.test(year) || Number(year) === 0)) throw new Error()
  const ranges = positionals.length + [v.year, v.today, v.all].filter(Boolean).length
  if (ranges > 1 || (v.doctor && ranges)) throw new Error()
  if ((v.help || v.version) && (ranges || flags.length > 1)) throw new Error()
  if (v.top !== undefined && (!/^[1-9]\d*$/.test(v.top) || !Number.isSafeInteger(Number(v.top))))
    throw new Error()
  if ((v.heatmap || v.share || v.play || v.interactive) && (v.today || v.all)) throw new Error()
  const views = [
    v.share && 'share',
    v.ai && 'ai',
    v.heatmap && 'heatmap',
    v.doctor && 'doctor',
    v.top && 'top'
  ] as const
  if (views.filter(Boolean).length + Number(!!v.play) + Number(!!v.interactive) > 1)
    throw new Error()
  const view = views.find(Boolean)
  if (v.demo) {
    if (view || ranges || v.file !== undefined || v.shell !== undefined) throw new Error()
    v.interactive = !v.play
  }
  const range = v.today
    ? 'today'
    : v.all
      ? 'all'
      : year
        ? Number(year)
        : v.year || (view && view !== 'top' && view !== 'ai') || v.play || v.demo
          ? currentYear
          : 'overview'
  // Without a range or a view, the home page is the default.
  if (range === 'overview' && !view && !v.plain) v.interactive = true
  return {
    demo: Boolean(v.demo),
    noMotion: Boolean(v['no-motion']),
    play: Boolean(v.play),
    interactive: Boolean(v.interactive),
    range: v.demo ? 2026 : range,
    file: v.file,
    exportPng: v.export === 'png',
    output: v.output,
    shell,
    color: !v['no-color'],
    plain: Boolean(v.plain),
    top: Number(v.top ?? 10),
    view: v.help
      ? 'help'
      : v.version
        ? 'version'
        : view || (typeof range === 'number' ? 'annual' : 'summary')
  }
}
