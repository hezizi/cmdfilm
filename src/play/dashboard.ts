import type { Summary } from '../stats/aggregate.ts'
import type { Portrait } from '../report/portrait.ts'
import { attractions } from './studio/index.ts'
import { columns, wrap } from '../render/terminal.ts'
import { histogram, theme, muted, sky, gold, ink, jade, coral } from '../render/visual.ts'
import { sunset, center, strip } from './scenes.ts'

export type Section = 'film' | 'calendar' | 'focus' | 'top' | 'ai' | 'share' | 'doctor'
export const labels: Record<Section, string> = {
  film: '放映年报',
  calendar: '探索日历',
  top: '命令排行榜',
  ai: '我的 AI 搭档',
  focus: '最活跃的一天',
  share: '分享摘要',
  doctor: '历史诊断'
}

function preview(id: Section, p: Portrait, data: Summary, color: boolean) {
  const day = p.days[p.busiest]!
  const { ai, quality, stats } = data
  switch (id) {
    case 'calendar':
      return [
        ink('月度命令量', sky, color),
        ...histogram(p.months, 5, 3, color, sky),
        ink('01       04       07       10    12', muted, color)
      ]
    case 'top':
      return [
        ink('出场次数   /   TOP 5', gold, color),
        '',
        ...stats.rank
          .slice(0, 5)
          .map(
            (t, i) => ink('0' + (i + 1) + '   ', sky, color) + t.name.padEnd(16) + t.count + ' 次'
          ),
        ...(stats.rank.length ? [] : ['没有可展示的命令名'])
      ]
    case 'ai':
      return [
        ink('✦  ' + ai.total + ' 次调用', jade, color),
        '',
        ...ai.tools.map((t) => t.name.padEnd(15) + t.days + ' 天'),
        ...(ai.days ? ['', '多位搭档同日出现 ' + ai.multi + ' 天'] : ['没有识别到 AI 调用'])
      ]
    case 'focus':
      return [
        ink('◎  ' + day.date, coral, color),
        '',
        day.count + ' 条命令  /  ' + day.kinds + ' 种',
        day.first + ' ─── ' + day.last,
        '',
        ...wrap(day.top.join('  ·  '), 35)
      ]
    case 'doctor':
      return [
        ink('只读   /   ' + quality.sources.length + ' 份历史', sky, color),
        '',
        '有时间戳    ' + quality.dated,
        '无时间戳    ' + quality.undated,
        '跳过        ' + quality.broken
      ]
    case 'share':
      return [...sunset(35, 5, color), '', center('PNG    1080 × 1350', 35)]
    case 'film':
      return [...sunset(35, 5, color), '', center(ink('✦   ' + p.word + '   ✦', gold, color), 35)]
  }
}

function trailer(i: number, data: Summary, color: boolean) {
  const lead = data.stats.rank[0]
  const { tone, name, icon } = attractions[i]!
  const shots = [
    [
      lead ? '如果剪去 ' + lead.name + ' …' : '剪出一条平行时间线',
      '原片   ━━━━━━━━━━━━━━━━━━━━',
      '剪辑   ━━━  ━━━━━  ━━━━  ━━',
      lead ? '少了 ' + lead.count + ' 条，还剩几天？' : '空格剪辑  Enter 试映'
    ],
    [
      '只留三位主角',
      '  ╭───╮   ╭───╮   ╭───╮',
      '  │ ? │   │ ? │   │ ? │',
      '  ╰───╯   ╰───╯   ╰───╯'
    ],
    ['你  VS  过去的习惯', '♥ ♥ ♥', '$  ?    →    ?    →    ▊', '下一条命令，你还记得吗？'],
    ['       ▄█████▄', '       ▀███▀', '         ▀', '年度与本场共 8 枚奖牌'],
    [strip(29, color), 'ADMIT ONE   /   ' + data.year, strip(29, color), '空格抽片   Enter 翻面']
  ]
  return [ink(icon + '  ' + name, tone, color), '', ...shots[i]!.map((s) => ink(s, tone, color))]
}

export function dashboard(
  data: Summary,
  p: Portrait | undefined,
  menu: Section[],
  selected: number,
  started: boolean,
  width: number,
  height: number,
  color: boolean,
  activity?: number
) {
  const { stats, range } = data
  const list = menu.map((id, i) => {
    const [icon, tone] = theme(id)
    const label = id === 'film' && started ? '继续放映' : labels[id]
    const active = i === selected && activity === undefined
    return (
      ink(active ? ' › ' : '   ', tone, color) +
      ink(icon, tone, color) +
      '  ' +
      ink(label, tone, color && active)
    )
  })
  if (!p) {
    const lines = [stats.total ? stats.total + ' 条命令 · 缺少时间戳' : '没有可统计的记录']
    if (!stats.total && data.quality.undated) lines.push('缺少时间戳，试试 cmdfilm -i')
    if (!stats.total && data.from) lines.push('试试 cmdfilm ' + data.from.slice(0, 4) + ' -i')
    return [...lines, '', ...list]
  }
  const wide = width >= 59
  const summary =
    ink(p.total + ' 条命令', gold, color) + '   ' + ink(p.days.length + ' 天活跃', sky, color)
  const today =
    range === 'overview'
      ? '今天 ' + data.daily.total + ' 条 · 本月 ' + data.monthly.total + ' 条'
      : p.days[0]!.date + ' → ' + p.days.at(-1)!.date
  const metrics = summary + (wide ? '   ' + ink('最长连续 ' + p.run + ' 天', jade, color) : '')
  const header = [metrics, today]
  const game = activity === undefined ? undefined : attractions[activity]
  const side = [
    ink('片场  /  1–5', muted, color),
    ...attractions.map(({ name, icon, tone }, i) =>
      ink((activity === i ? '› ' : '  ') + (i + 1) + ' ' + icon + ' ' + name, tone, color)
    ),
    ink('← →  切换', muted, color)
  ]
  const triptych = width >= 76
  const span = triptych ? 19 : wide ? 22 : 18
  const extra = (
    activity === undefined
      ? preview(menu[selected]!, p, data, color)
      : trailer(activity, data, color)
  ).slice(0, 7)
  const divider = ink('│', muted, color)
  const rows = list.map((s, i) => {
    const r = side[i]!
    const pair = s + ' '.repeat(span - columns(s)) + divider + (wide && !triptych ? '  ' : ' ') + r
    return triptych ? pair + ' '.repeat(17 - columns(r)) + divider + '  ' + (extra[i] ?? '') : pair
  })
  if (height >= 12) header.push('')
  const detail: string[] = []
  if (height >= 12)
    detail.push(
      '',
      ink(game?.tagline ?? '按 1 剪辑这一年   2 挑战极限生存', game?.tone ?? gold, color)
    )
  if (!triptych && height >= 16) {
    const art = height >= 20 ? extra : sunset(Math.min(width, 58), Math.min(5, height - 13), color)
    header.push(...art, '')
  }
  if (triptych && height >= 16) {
    header.unshift(ink('C M D F I L M    /    ' + data.year, gold, color), '')
    detail.unshift('', ink('─'.repeat(72), muted, color))
  }
  return [...header, ...rows, ...detail]
}
