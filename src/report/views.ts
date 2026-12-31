import { keyword } from './portrait.ts'
import type { Query } from '../cli/args.ts'
import { interlude } from './ai.ts'
import { buildShareReport } from './share.ts'
import { buildAnnualReport, hourPanel, calendarPanels } from './annual.ts'
import type { Summary, Stats } from '../stats/aggregate.ts'
import { qualityLine, ranking, type Panel, type Report } from '../render/text.ts'

const formats = {
  zsh: 'Zsh',
  bash: 'Bash',
  fish: 'Fish',
  powershell: 'PowerShell',
  cmd: 'CMD',
  plain: '普通历史'
}

const timestampSetup: Partial<Record<keyof typeof formats, string>> = {
  zsh: 'Zsh 可在 $ZDOTDIR/.zshrc（未设置 ZDOTDIR 时用 ~/.zshrc）加入 setopt EXTENDED_HISTORY。重写历史时，旧命令可能被记为当天执行。',
  bash: "Bash 可在 ~/.bashrc 加入 HISTTIMEFORMAT='%F %T '。重写历史时，旧命令可能被补上时间戳。"
}

// Only offer setup help for sources with no dated entries.
function timestampAdvice({ sources }: Summary['quality']) {
  const undated = sources.filter((s) => s.undated && !s.dated).map((s) => timestampSetup[s.format])
  return [...new Set(undated)].filter((line) => line !== undefined)
}

export function single(title: string, ...panels: Panel[]): Report {
  return { title, chapters: [{ id: 'summary', title: '', panels }] }
}

function describe(period: string, s: Stats) {
  const first = s.rank[0]
  return (
    `${period}  ${s.total} 条 · ${s.rank.length} 种 · ${s.days.length} 天` +
    (first ? ` · ${first.name} ${first.count} 次` : '')
  )
}

export function buildView(data: Summary, q: Query): Report {
  const { quality, range, year, stats: s, from, to } = data
  if (q.view === 'share') return buildShareReport(data)
  const label = range === 'all' ? '全部历史' : range === 'today' ? data.today : year
  const title = `行影 · ${label}`
  const span = from ? `文件首末记录  ${from} — ${to}` : '没有可用的时间戳'
  if (q.view === 'doctor') {
    const mode = quality.dated ? (quality.undated ? '部分可用' : '可用') : '不可用'
    return single('行影 · 历史诊断', {
      lines: [
        `只读 · ${quality.sources.length} 份历史`,
        ...quality.sources.map(
          ({ format, dated, undated, broken }) =>
            `${formats[format]} · 有时间 ${dated} · 无时间 ${undated} · 跳过 ${broken}`
        ),
        ...(quality.unreadable ? [`另有 ${quality.unreadable} 个历史文件无法读取，已跳过`] : []),
        `时间戳${mode} · ${data.zone}`,
        qualityLine(data),
        span,
        ...timestampAdvice(quality)
      ]
    })
  }
  if (q.view === 'ai') {
    if (data.ai.total) return { title, chapters: [interlude(data, true)] }
    return single(title, {
      lines: [
        '未发现可识别的 AI 调用记录。',
        '支持 Codex、Claude Code、Gemini CLI、Antigravity、',
        'Pi、Oh My Pi、OpenCode、Cline、Grok。',
        qualityLine(data)
      ]
    })
  }
  if (!s.total) {
    const explanation = from
      ? `${label} 没有留存记录。可查看 cmdfilm ${from.slice(0, 4)}`
      : quality.undated
        ? '缺少时间信息。试试 cmdfilm --all --top 20'
        : '没有可统计的历史记录。'
    const advice = from ? [] : timestampAdvice(quality)
    return {
      ...single(title, { lines: [explanation, qualityLine(data), span, ...advice] }),
      empty: true
    }
  }
  if (q.view === 'top') return single(`${title} · 命令排行`, ranking(s, q.top))
  if (q.view === 'heatmap')
    return single(
      `${title} · 光阴`,
      { lines: [`本年首末记录  ${s.first!.date} — ${s.last!.date}`] },
      ...calendarPanels(data)
    )
  if (range === 'overview') {
    const [word, reason] = keyword(data)
    return single(
      title,
      {
        lines: [
          describe('今天', data.daily),
          describe('本月', data.monthly),
          describe('今年', s),
          ...(quality.undated
            ? [`另有 ${quality.undated} 条无时间记录，可用 cmdfilm --all 查看`]
            : []),
          '今年常用命令'
        ]
      },
      ranking(s, 5),
      { lines: ['✦  年度关键词 · ' + word, reason], note: 'cmdfilm -i 探索   /   cmdfilm -p 放映' }
    )
  }
  if (range === 'today')
    return single(title, { lines: [describe('今天', s)] }, ranking(s, 5), hourPanel(s))
  if (range === 'all')
    return single(
      title,
      {
        lines: [
          `有效 ${s.total} 条 · 有时间记录的活跃日 ${s.days.length} 天`,
          qualityLine(data),
          span,
          ...(from ? [] : timestampAdvice(quality)),
          ...s.years.map(([y, n]) => `${y} 年  ${n} 条`)
        ]
      },
      ranking(s, 10)
    )
  return buildAnnualReport(data)
}
