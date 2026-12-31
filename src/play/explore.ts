import { quizGame } from './quiz.ts'
import { sketchGame } from './sketch.ts'
import { studio, attractions } from './studio/index.ts'
import { windowed } from './studio/ui.ts'
import { dashboard, labels, type Section } from './dashboard.ts'
import { portrait } from '../report/portrait.ts'
import { egg } from './scenes.ts'
import type { Screen } from './screens.ts'
import { posterName, savePoster } from '../cli/export.ts'
import type { Query } from '../cli/args.ts'
import { percent, type Shot, type Summary } from '../stats/aggregate.ts'
import { theme, muted, sky, iris, coral } from '../render/visual.ts'
import { pad } from '../stats/calendar.ts'
import { interlude } from '../report/ai.ts'
import { buildView } from '../report/views.ts'
import { gold, ink, jade, panelRows } from '../render/terminal.ts'
import { calendar } from './calendar.ts'
import type { Page } from './motion.ts'
import { stage } from '../render/viewport.ts'

function choices(items: string[], selected: number, color: boolean, size = items.length) {
  return windowed(items, selected, size, (item, i) =>
    i === selected ? ink('  ›  ' + item, gold, color) : '     ' + item
  )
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
  const lines = panelRows({ lines: [info], bars }, stage(width, 35, 0.6), color, 1, jade)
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

export function explorer(
  data: Summary,
  query: Query,
  color: boolean,
  profile = data.stats.days.length ? portrait(data) : undefined,
  reel: readonly Shot[] = [],
  project: (cut: Summary, kept: readonly Shot[]) => void = () => {}
) {
  const { stats, year, range } = data
  const dated = stats.days.length > 0
  const scope = query.demo ? '演示 ' + year : range === 'all' ? '全部历史' : year
  const menu: Section[] = dated
    ? ['film', 'calendar', 'top', 'ai', 'focus', 'share', 'doctor']
    : stats.total
      ? ['top', 'ai', 'doctor']
      : ['doctor']
  const dates = calendar(stats, year, color)
  const game = quizGame(data)
  const sketch = sketchGame(stats.hours, color, !query.noMotion)
  const activities = studio(data, reel, color, project)
  let activity: number | undefined
  let bonus = false
  let mode: Section | 'menu' = query.interactive ? 'menu' : 'film'
  let back: 'menu' | 'film' = 'menu'
  let started = !query.interactive
  // The home page opens with one sunrise per session.
  let opened: number | undefined
  const partners = ['全部调用统计', ...data.ai.tools.map((t) => t.name + '  ·  ' + t.count + ' 次')]
  let partner = 0
  let picking = false
  const filename = query.demo ? 'cmdfilm-demo-' + year + '.png' : posterName(year)
  let save: 'confirm' | { ok: boolean; message: string } | undefined
  let selected = 0
  let offset = 0
  let limit = 0
  let step = 1

  function press(key: string, screen?: Screen, cursor = 0) {
    const enter = key === 'enter' || key === 'return'
    if (activities.press(key) || sketch.press(key)) return true
    if (bonus) {
      if (enter || key === 'escape' || key === 'e' || key === 'space') bonus = false
      return true
    }
    if (game.complete()) {
      if (enter || key === 'escape' || key === 'space') game.close()
      return true
    }
    if (save) {
      if (key === 'escape') save = undefined
      else if (enter)
        save = save === 'confirm' ? savePoster(data, query.demo ? filename : undefined) : undefined
      return true
    }
    if (mode === 'share' && key === 's') {
      save = 'confirm'
      return true
    }
    if (dated && (mode === 'menu' || mode === 'film') && !game.question() && /^[1-5]$/.test(key)) {
      const index = Number(key) - 1
      if (mode === 'menu') activity = index
      activities.open(index)
      return true
    }
    if (mode === 'film') {
      if (game.press(key)) return true
      if (key === 's') {
        save = 'confirm'
        return true
      }
      if (screen?.scene === 'credits') {
        if (key === 'e') {
          bonus = true
          return true
        }
        if (key === 'p') {
          game.reset()
          sketch.reset()
          return false
        }
      }
      back = 'film'
      if (key === 'm' || (query.interactive && key === 'escape')) mode = 'menu'
      else if (key === 'c') {
        dates.open(false, screen?.scene === 'rewind' ? profile?.days[cursor]?.date : undefined)
        mode = 'calendar'
      } else if (key === 'a') {
        mode = 'ai'
        picking = !!data.ai.total
        offset = 0
      } else return false
    } else if (mode === 'menu') {
      if (dated && key === 'right') activity ??= Math.min(selected, attractions.length - 1)
      else if (activity !== undefined) {
        if (key === 'left' || key === 'escape') activity = undefined
        else if (enter || key === 'space') activities.open(activity)
        else activity = move(key, activity, attractions.length)
      } else if (key === 'escape') {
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
    const activityPage = activities.page(width, height)
    if (activityPage) return activityPage
    const drawing = sketch.page(width, height)
    if (drawing) return { ...drawing, page: scope }
    if (bonus && profile)
      return {
        label: '✦  片尾彩蛋',
        page: scope,
        content: egg(profile, stage(width, 50, 0.6), color),
        prompt: 'Esc 返回  ·  q 退出'
      }
    if (game.complete())
      return {
        label: '◇  年度竞猜',
        page: scope,
        content: [
          ink(game.score() ? '猜中   ' + game.score() : '暂无已作答的题目', jade, color),
          '',
          '本轮结束'
        ],
        prompt: 'Enter 返回  ·  q 退出'
      }
    const quiz = game.question()
    if (quiz) {
      const correct = quiz.options[quiz.selected] === quiz.answer
      return {
        label: '◇  猜一猜',
        accent: iris,
        page: scope,
        content: [
          ink(quiz.title, iris, color),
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
    if (save)
      return {
        label: '↗  年度纪念图',
        page: scope,
        accent: jade,
        content:
          save === 'confirm'
            ? [
                filename,
                '1080 × 1350  ·  PNG',
                '',
                '年度关键词、命令量、活跃日',
                '最长连续、AI 天数',
                '保存到当前目录，不覆盖已有文件。'
              ]
            : [ink(save.message, save.ok ? jade : coral, color)],
        prompt: save === 'confirm' ? 'Enter 保存  Esc 取消' : 'Enter 返回'
      }
    if (mode === 'film') return
    if (mode === 'menu') {
      opened ??= performance.now()
      const progress =
        query.noMotion || !profile ? 1 : Math.min(1, (performance.now() - opened) / 1100)
      const lines = dashboard(
        data,
        profile,
        menu,
        selected,
        started,
        width,
        height,
        color,
        activity,
        progress
      )
      return {
        label: '◈  行影 · 探索' + (profile && width < 59 ? ' · ' + profile.word : ''),
        accent: activity === undefined ? theme(menu[selected]!)[1] : attractions[activity]!.tone,
        page: scope,
        content: lines,
        animating: progress < 1,
        prompt: !dated
          ? '↑ ↓ 选择  Enter 进入  q 退出'
          : width >= 48
            ? '↑↓ 选择  ←→ 换栏  Enter 进入  q 退出'
            : '↑↓ ←→ 选择  Enter 进入  q 退出'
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
        content: [
          intro,
          data.ai.total + ' 条调用记录',
          ...(partners.length + 3 <= height ? [''] : []),
          ...choices(partners, partner, color, height - 2)
        ],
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
      prompt:
        mode === 'share'
          ? (limit ? '← → 翻页  ' : '') + 's 保存 PNG  Esc 返回'
          : limit
            ? '← → 翻页  Esc 返回'
            : 'Esc 返回  ·  q 退出',
      accent
    }
  }
  return {
    press,
    page,
    arrive(id: string) {
      sketch.arrive(id)
      game.arrive(id)
    },
    score: game.score,
    sharing: () => mode === 'share' || !!save
  }
}
