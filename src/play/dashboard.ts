import type { Summary } from '../stats/aggregate.ts'
import type { Portrait } from '../report/portrait.ts'
import { attractions } from './studio/index.ts'
import { columns, wrap } from '../render/terminal.ts'
import { histogram, theme, muted, sky, gold, ink, invert, jade, coral } from '../render/visual.ts'
import { center, monthAxis, skyline, strip } from './scenes.ts'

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

const hints: Record<Section, string> = {
  film: '逐幕看完这一年。',
  calendar: '逐日翻看，回车查看当天。',
  top: '全部主命令的次数与占比。',
  ai: '各位搭档的次数、天数和调用方式。',
  focus: '记录最多的一天，留下了什么。',
  share: '可以公开的摘要，按 s 存图。',
  doctor: '历史文件的来源与时间戳。'
}

function preview(id: Section, p: Portrait, data: Summary, color: boolean, large: boolean, f: number) {
  const day = p.days[p.busiest]!
  const { ai, quality, stats } = data
  switch (id) {
    case 'calendar':
      // The large page already draws every month across its full width.
      if (large) {
        const recent = p.days.slice(-5).reverse()
        return [
          ink('最近的活跃日', sky, color),
          '',
          ...recent.map((d) => d.date + '   ' + String(d.count).padStart(5) + ' 条')
        ]
      }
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
      return [
        ink('↗  PNG   1080 × 1350', jade, color),
        '',
        '年度关键词 · 命令量',
        '活跃天数 · 最长连续',
        '',
        ink('图里不出现命令名。', muted, color)
      ]
    case 'film':
      return large
        ? [ink('✦  ' + p.word, gold, color), '', ...wrap(p.reason, 35, true)]
        : [
            ...skyline(p.months, 35, 5, color, f),
            monthAxis(35, color),
            center(ink('✦   ' + p.word + '   ✦', gold, color), 35)
          ]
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

const fill = (text: string, width: number) =>
  text + ' '.repeat(Math.max(0, width - columns(text)))

export function dashboard(
  data: Summary,
  p: Portrait | undefined,
  menu: Section[],
  selected: number,
  started: boolean,
  width: number,
  height: number,
  color: boolean,
  activity?: number,
  // Progress of the opening, when the sun and the ridge rise.
  f = 1
) {
  const { stats, range } = data
  const triptych = width >= 76
  const roomy = width >= 47
  const span = !triptych && width >= 59 ? 22 : 18
  const narrow = roomy ? 17 : 16
  // Icons keep their own color. Only the current entry is filled across the row.
  const entry = (
    active: boolean,
    icon: string,
    label: string,
    tone: number,
    size: number,
    gap = '  ',
    number = ''
  ) => {
    const text = fill((active && !color ? '›' : ' ') + ' ' + number + icon + gap + label, size)
    return active
      ? invert(text, tone, color)
      : text.replace(icon, () => ink(icon, tone, color))
  }
  const list = menu.map((id, i) => {
    const [icon, tone] = theme(id)
    const label = id === 'film' && started ? '继续放映' : labels[id]
    return entry(i === selected && activity === undefined, icon, label, tone, span)
  })
  if (!p) {
    const lines = [stats.total ? stats.total + ' 条命令 · 缺少时间戳' : '没有可统计的记录']
    if (!stats.total && data.quality.undated) lines.push('缺少时间戳，试试 cmdfilm -i')
    if (!stats.total && data.from) lines.push('试试 cmdfilm ' + data.from.slice(0, 4) + ' -i')
    return [...lines, '', ...list]
  }

  const large = triptych && height >= 24
  // Every row is padded to this width, so previews cannot shift the page.
  const block = large ? width : triptych ? 76 : Math.min(58, width)
  const totals = [p.total + ' 条命令', p.days.length + ' 天活跃', '最长连续 ' + p.run + ' 天']
  const summary = totals.slice(0, roomy ? 3 : 2).join(' · ')
  const today =
    range === 'overview'
      ? '今天 ' + data.daily.total + ' 条 · 本月 ' + data.monthly.total + ' 条'
      : p.days[0]!.date + ' → ' + p.days.at(-1)!.date
  const space = block - columns(summary + today)
  const metrics =
    triptych && space >= 2
      ? [summary + ' '.repeat(space) + ink(today, muted, color)]
      : [summary, ink(today, muted, color)]

  const game = activity === undefined ? undefined : attractions[activity]
  const side = [
    ink(fill('  片场', narrow), muted, color),
    ...attractions.map(({ name, icon, tone }, i) =>
      entry(activity === i, icon, name, tone, narrow, ' ', i + 1 + ' ')
    )
  ]
  const section = menu[selected]!
  const extra = (
    activity === undefined
      ? preview(section, p, data, color, large, f)
      : trailer(activity, data, color)
  ).slice(0, 7)
  const divider = ink('│', muted, color)
  const rows = list.map((s, i) => {
    const pair = s + (roomy ? ' ' : '') + divider + ' ' + (side[i] ?? ' '.repeat(narrow))
    return triptych ? pair + ' ' + divider + ' ' + (extra[i] ?? '') : pair
  })

  const header: string[] = []
  if (large) {
    const art = skyline(p.months, block, Math.min(18, height - 13), color, f)
    header.push(...art, monthAxis(block, color), '')
  }
  header.push(...metrics)
  if (height >= 12) header.push('')
  if (!triptych && height >= 20) header.push(...Array.from({ length: 7 }, (_, i) => extra[i] ?? ''), '')
  else if (!triptych && height >= 18)
    header.push(...skyline(p.months, block, height - 14, color, f), monthAxis(block, color), '')
  const hint = game?.tagline ?? hints[section]
  const detail = height >= 12 ? ['', ink(hint, game?.tone ?? theme(section)[1], color)] : []
  return [...header, ...rows, ...detail].map((r) => fill(r, block))
}
