import type { Query } from '../cli/args.ts'
import { percent, type Summary } from '../stats/aggregate.ts'
import { histogram, theme, muted, sky, iris, coral } from '../render/visual.ts'
import { pad } from '../stats/calendar.ts'
import { interlude } from '../report/ai.ts'
import { buildView } from '../report/views.ts'
import { columns, gold, ink, jade, panelRows } from '../render/terminal.ts'
import { calendar } from './calendar.ts'
import type { Page } from './motion.ts'

type Section = 'film' | 'calendar' | 'focus' | 'top' | 'ai' | 'share' | 'doctor'
const labels: Record<Section, string> = {
  film: '放映年报',
  calendar: '探索日历',
  top: '命令排行榜',
  ai: '我的 AI 搭档',
  focus: '最活跃的一天',
  share: '分享摘要',
  doctor: '历史诊断'
}

function choices(items: string[], selected: number, color: boolean) {
  return items.map((item, i) =>
    i === selected ? ink('  ›  ' + item, gold, color) : '     ' + item
  )
}

function dashboard(
  data: Summary,
  menu: Section[],
  selected: number,
  started: boolean,
  width: number,
  color: boolean
) {
  const { stats, range } = data
  const dated = stats.days.length > 0
  const summary = dated
    ? '⌘  ' + stats.total + ' 条命令   ◷  ' + stats.days.length + ' 天活跃'
    : stats.total
      ? stats.total + ' 条命令 · 缺少时间戳'
      : '没有可统计的记录'
  const lines = [ink(summary, gold, color)]
  if (range === 'overview' && dated)
    lines.push('今天 ' + data.daily.total + ' 条 · 本月 ' + data.monthly.total + ' 条')
  if (!stats.total && !data.from && data.quality.undated) lines.push('缺少时间戳，试试 cmdfilm -i')
  if (!stats.total && data.from) lines.push('试试 cmdfilm ' + data.from.slice(0, 4) + ' -i')
  const list = menu.map((id, i) => {
    const [icon, tone] = theme(id)
    const label = id === 'film' && started ? '继续放映' : labels[id]
    const active = i === selected
    return (
      ink(active ? ' › ' : '   ', tone, color) +
      ink(icon, tone, color) +
      '  ' +
      ink(label, tone, color && active)
    )
  })
  if (width >= 57 && dated) {
    const chart = [
      ink('月度命令量', sky, color),
      ...histogram(stats.months, 5, 3, color, sky),
      ink('01       04       07       10    12', muted, color)
    ]
    return [
      ...lines,
      '',
      ...list.map(
        (s, i) => s + ' '.repeat(19 - columns(s)) + ink('│', muted, color) + '  ' + chart[i]
      )
    ]
  }
  return [...lines, '', ...list]
}

function modes({ interactive, resume, task, review }: Summary['ai']['modes']) {
  return ['交互', '恢复', '单次', '审查'].map((label, i) => ({
    label,
    count: [interactive, resume, task, review][i]!
  }))
}
function partnerChart(
  tool: Summary['ai']['tools'][number],
  data: Summary,
  width: number,
  color: boolean
) {
  const bars = modes(tool.modes)
  const info = tool.count + ' 条 · ' + tool.days + ' 天 · ' + percent(tool.count, data.ai.total)
  const lines = panelRows({ lines: [info], bars }, Math.min(width, 35), color, 1, jade)
  if (tool.months.size) {
    const values = Array.from(
      { length: 12 },
      (_, i) => tool.months.get(data.year + '-' + pad(i + 1)) ?? 0
    )
    lines.push(
      '',
      ink('▦  月活跃天数', sky, color),
      ink(values.map((_, i) => pad(i + 1)).join(' '), muted, color),
      values.map((n) => ink(String(n).padStart(2), n ? jade : muted, color)).join(' ')
    )
  }
  if (tool.first) lines.push(tool.first + ' — ' + tool.last)
  return lines
}

function move(key: string, index: number, size: number) {
  const delta = key === 'up' || key === 'left' ? -1 : key === 'down' || key === 'right' ? 1 : 0
  return (index + size + delta) % size
}

function question(data: Summary, id: string) {
  const ai = id === 'ai'
  if (!ai && id !== 'cast') return
  const items = ai
    ? data.ai.tools.map((t) => ({ name: t.name, count: t.days }))
    : data.stats.rank.slice(0, 4)
  const best = items[0]
  if (!best || !items[1] || best.count === items[1].count) return
  return {
    title: ai ? '哪位 AI 搭档相伴的天数最多？' : '哪条主命令出现得最多？',
    options: items.map((item) => item.name).sort(),
    answer: best.name,
    result: best.name + ' · ' + best.count + (ai ? ' 天' : ' 次'),
    selected: 0,
    revealed: false
  }
}

export function explorer(data: Summary, query: Query, color: boolean) {
  const { stats, year, range } = data
  const dated = stats.days.length > 0
  const scope = range === 'all' ? '全部历史' : year
  const menu: Section[] = dated
    ? ['film', 'calendar', 'top', 'ai', 'focus', 'share', 'doctor']
    : stats.total
      ? ['top', 'ai', 'doctor']
      : ['doctor']
  const dates = calendar(stats, year, color)
  const viewed = new Set<string>()
  let quiz: ReturnType<typeof question>
  let mode: Section | 'menu' = query.interactive ? 'menu' : 'film'
  let back: 'menu' | 'film' = 'menu'
  let started = !query.interactive
  const partners = ['全部调用统计', ...data.ai.tools.map((t) => t.name + '  ·  ' + t.count + ' 次')]
  let partner = 0
  let picking = false
  let selected = 0
  let offset = 0
  let limit = 0
  let step = 1

  function arrive(id: string) {
    if (viewed.has(id)) return
    viewed.add(id)
    quiz = question(data, id)
  }

  function press(key: string) {
    const enter = key === 'enter' || key === 'return'
    if (quiz) {
      if (key === 'escape' || key === 'space' || key === 'right' || (enter && quiz.revealed))
        quiz = undefined
      else if (enter) quiz.revealed = true
      else if (!quiz.revealed) quiz.selected = move(key, quiz.selected, quiz.options.length)
      return true
    }
    if (mode === 'film') {
      back = 'film'
      if (key === 'm' || (query.interactive && key === 'escape')) mode = 'menu'
      else if (key === 'c') {
        dates.open(false)
        mode = 'calendar'
      } else if (key === 'a') {
        mode = 'ai'
        picking = !!data.ai.total
        offset = 0
      } else return false
    } else if (mode === 'menu') {
      if (key === 'escape') {
        if (!started) return false
        mode = 'film'
      } else if (enter || key === 'space') {
        mode = menu[selected]!
        if (mode === 'film') started = true
        if (mode === 'ai') picking = !!data.ai.total
        if (mode === 'calendar' || mode === 'focus') dates.open(mode === 'focus')
        back = 'menu'
        offset = 0
      } else selected = move(key, selected, menu.length)
    } else if (mode === 'calendar' || mode === 'focus') {
      if (!dates.press(key)) mode = back
    } else if (mode === 'ai' && picking) {
      if (key === 'escape') mode = back
      else if (enter || key === 'space') {
        picking = false
        offset = 0
      } else partner = move(key, partner, partners.length)
    } else if (mode === 'ai' && data.ai.total && key === 'escape') picking = true
    else if (key === 'escape') mode = back
    else {
      if (['right', 'down', 'pagedown', 'space'].includes(key) || enter) offset += step
      if (['left', 'up', 'pageup'].includes(key)) offset -= step
      if (key === 'home') offset = 0
      if (key === 'end') offset = limit
      offset = Math.min(limit, Math.max(0, offset))
    }
    return true
  }

  function page(width: number, height: number): Page | undefined {
    if (quiz) {
      const correct = quiz.options[quiz.selected] === quiz.answer
      return {
        label: '◇  猜一猜',
        accent: iris,
        page: scope,
        content: [
          quiz.title,
          '',
          ...(quiz.revealed
            ? [
                ink(correct ? '✓  猜对了！' : '◆  答案揭晓', correct ? jade : coral, color),
                ink(quiz.result, gold, color)
              ]
            : choices(quiz.options, quiz.selected, color))
        ],
        prompt: quiz.revealed ? 'Enter 继续放映' : '↑ ↓ 选择  Enter 揭晓  Space 跳过'
      }
    }
    if (mode === 'film') return
    if (mode === 'menu') {
      const lines = dashboard(data, menu, selected, started, width, color)
      return {
        label: '◈  行影 · 探索',
        accent: theme(menu[selected]!)[1],
        page: scope,
        content: lines,
        prompt: '↑ ↓ 选择  Enter 进入  q 退出'
      }
    }
    if (mode === 'calendar' || mode === 'focus') return dates.page(width)
    if (mode === 'ai' && picking) {
      const first = data.ai.firstCall
      const intro = first ? first.date + ' · 最早留存 ' + first.name : '没有可用的时间戳'
      return {
        label: '✦  ' + labels.ai,
        page: scope,
        accent: jade,
        content: [intro, data.ai.total + ' 条调用记录', '', ...choices(partners, partner, color)],
        prompt: '↑ ↓ 选择  Enter 查看  Esc 返回'
      }
    }
    const tool = mode === 'ai' && partner ? data.ai.tools[partner - 1] : undefined
    const [icon, accent] = theme(mode)
    if (tool)
      return {
        label: icon + '  ' + tool.name,
        page: scope,
        accent,
        content: partnerChart(tool, data, width, color),
        prompt: 'Esc 返回  ·  q 退出'
      }
    const panels =
      mode === 'ai' && data.ai.total
        ? interlude(data).panels
        : buildView(data, { ...query, view: mode, top: stats.rank.length }).chapters.flatMap(
            (c) => c.panels
          )
    if (mode === 'ai' && data.ai.total)
      panels.push({
        lines: ['调用方式'],
        bars: modes(data.ai.modes),
        note: '仅统计 Shell 调用记录'
      })
    const lines = panels.flatMap((p, i) => [
      ...(i ? [''] : []),
      ...panelRows(p, width, color, 1, accent)
    ])
    step = height
    limit = Math.max(0, Math.ceil(lines.length / step) - 1) * step
    offset = Math.min(limit, Math.floor(offset / step) * step)
    return {
      label: icon + '  ' + (mode === 'share' ? '行影 · CmdFilm' : labels[mode]),
      page: scope + (limit ? '  ' + (offset / step + 1) + '/' + (limit / step + 1) : ''),
      content: lines.slice(offset, offset + step),
      prompt: limit ? '← → 翻页  Esc 返回' : 'Esc 返回  ·  q 退出',
      accent
    }
  }
  return { press, page, arrive, sharing: () => mode === 'share' }
}
