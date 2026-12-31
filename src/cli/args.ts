import { parseArgs as parse } from 'node:util'
import type { Range } from '../stats/aggregate.ts'
import { parseShell, type Shell } from '../history/formats.ts'

export interface Query {
  shell?: Shell
  range: Range
  view: 'annual' | 'summary' | 'share' | 'heatmap' | 'ai' | 'top' | 'doctor' | 'help' | 'version'
  file?: string
  plain: boolean
  play: boolean
  interactive: boolean
  color: boolean
  top: number
}

export const help = `行影 · CmdFilm
Every command tells a story.

  cmdfilm [年份] [选项]
  cmdfilm                今天、本月、今年
  cmdfilm -i             进入探索首页，方向键选择，回车进入
  cmdfilm 2026           查看年度报告
  cmdfilm 2026 -p        逐幕放映，空格继续，? 帮助，q 退出

时间范围
      --today            仅今天
      --year             今年年报
      --all              全部留存历史

独立视图
  -i, --interactive      探索日历、排行、AI 与年报，默认今年
  -p, --play             互动放映，m 打开探索，空格可跳过猜题
  -t, --top <n>          常用命令排行，默认今年
  -s, --share            公开截图摘要
      --ai               AI 搭档与调用记录
      --heatmap          年度活动日历
      --doctor           历史文件诊断

通用选项
  -f, --file <path>      只读取指定文件
      --shell <名称>     zsh、bash、fish、powershell（pwsh）、cmd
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
      interactive: { type: 'boolean', short: 'i' },
      play: { type: 'boolean', short: 'p' },
      share: { type: 'boolean', short: 's' },
      ai: { type: 'boolean' },
      heatmap: { type: 'boolean' },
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
  if (views.filter(Boolean).length + Number(!!v.play) + Number(!!v.interactive) > 1) throw new Error()
  const view = views.find(Boolean)
  const range = v.today
    ? 'today'
    : v.all
      ? 'all'
      : year
        ? Number(year)
        : v.year || (view && view !== 'top' && view !== 'ai') || v.play
          ? currentYear
          : 'overview'
  return {
    play: Boolean(v.play),
    interactive: Boolean(v.interactive),
    range,
    file: v.file,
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
