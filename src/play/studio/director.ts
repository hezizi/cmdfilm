import { stage } from '../../render/viewport.ts'
import { night } from '../../stats/calendar.ts'
import { columns } from '../../render/terminal.ts'
import { recut, type Shot, type Summary, type Stats } from '../../stats/aggregate.ts'
import { coral, gold, ink, jade, muted, sky, iris } from '../../render/visual.ts'
import { columnsOf, confirm, move, shuffle, windowed, type Activity } from './ui.ts'

type Rule = { name: string; count: number; matches(shot: Shot): boolean }

function rules(data: Summary, reel: readonly Shot[]): Rule[] {
  const commands = data.stats.rank.map(({ name, count }) => ({
    name,
    count,
    matches: (s: Shot) => s.command === name
  }))
  const presets = [
    { name: 'AI 调用', matches: (s: Shot) => !!s.ai.length },
    { name: '深夜 23–05', matches: (s: Shot) => night(s.hour) },
    { name: '周末', matches: (s: Shot) => s.weekday >= 5 }
  ].map((rule) => ({ ...rule, count: reel.filter(rule.matches).length }))
  return [...commands.slice(0, 1), ...presets, ...commands.slice(1)].filter((r) => r.count)
}

function lead(s: Stats) {
  const [top, second] = s.rank
  if (!top) return '—'
  return top.name + (second?.count === top.count ? '≈' : '')
}

// Encode both tracks against the same original monthly peak.
function track(stats: Stats, max: number, tone: number, color: boolean) {
  return stats.months
    .map((n) => ink('·▁▂▃▄▅▆▇█'[Math.ceil((8 * n) / max)]!, n ? tone : muted, color))
    .join(' ')
}

export function director(
  data: Summary,
  reel: readonly Shot[],
  color: boolean,
  screen: (cut: Summary, kept: readonly Shot[]) => void
): Activity {
  const original = data.stats
  const options = rules(data, reel)
  const peak = Math.max(...original.months)
  let cursor = 0
  let selected = new Set<Rule>()
  const history: Set<Rule>[] = []
  let cut = data
  type Day = Stats['days'][number]
  let lost: string[] = []
  let changed: { before: Day; after?: Day }[] = []
  let focus: number | undefined

  function edit(next: Set<Rule>, remember = true) {
    if (remember) {
      history.push(selected)
      if (history.length > 64) history.shift()
    }
    selected = next
    const filters = [...selected]
    cut = filters.length ? recut(data, reel, (shot) => filters.some((r) => r.matches(shot))) : data
    const remaining = new Map(cut.stats.days.map((d) => [d.date, d]))
    changed = original.days
      .map((before) => ({ before, after: remaining.get(before.date) }))
      .filter(({ before, after }) => before.count !== after?.count)
    lost = changed.filter((d) => !d.after).map((d) => d.before.date)
  }

  function press(key: string) {
    if (focus !== undefined) {
      if (key === 'tab' || confirm(key)) focus = undefined
      else focus = move(key, focus, changed.length)
      return
    }
    if (key === 'tab' && changed.length) {
      focus = Math.max(
        0,
        changed.findIndex((d) => !d.after)
      )
      return
    }
    const rule = options[cursor]
    if (key === 'space' && rule) {
      const next = new Set(selected)
      if (!next.delete(rule)) next.add(rule)
      edit(next)
    } else if (key === 'z' && history.length) edit(history.pop()!, false)
    else if (key === 'r' && selected.size) edit(new Set())
    else if (key === 'x') {
      const pool = shuffle(options.filter((r) => r.count < original.total))
      const other = pool.find((r) => !selected.has(r)) ?? pool[0]
      if (other) {
        cursor = options.indexOf(other)
        edit(new Set([other]))
      }
    } else if (confirm(key) && cut.stats.total && selected.size) {
      const filters = [...selected]
      screen(
        cut,
        reel.filter((shot) => !filters.some((r) => r.matches(shot)))
      )
    }
    else cursor = move(key, cursor, options.length)
  }

  function page(width: number, height: number) {
    if (focus !== undefined) {
      const { before, after } = changed[focus]!
      const frames = (d: Day | undefined, title: string, tone: number) => [
        ink(title, tone, color) + '    ' + (d ? d.count + ' 条' : '整天剪去'),
        d ? d.first.time + ' → ' + d.last.time : '──:── → ──:──',
        d
          ? [...d.names]
              .sort((a, b) => b[1] - a[1])
              .slice(0, 2)
              .map(([n]) => n)
              .join(' · ') || '没有可展示的主命令'
          : '· · ·'
      ]
      const a = frames(before, '原片', gold),
        b = frames(after, '剪辑', jade)
      return {
        label: '✂  逐日对照',
        page: focus + 1 + ' / ' + changed.length + ' 天',
        accent: coral,
        content: [
          ink(before.date, sky, color) + '    −' + (before.count - (after?.count ?? 0)) + ' 条',
          '',
          ...(width >= 67 ? columnsOf(a, b, Math.min(46, stage(width, 32, 0.34)), color) : [...a, '', ...b])
        ],
        prompt: '← → 有变化的日子   Tab 回剪辑台'
      }
    }
    const wide = width >= 69
    const s = cut.stats
    const delta = (label: string, a: number, b: number) =>
      label +
      ' '.repeat(10 - columns(label)) +
      String(a).padStart(5) +
      ' → ' +
      ink(String(b).padStart(5), jade, color) +
      ink(a === b ? '     ·' : '   −' + (a - b), a === b ? muted : coral, color)
    const removed = original.total - s.total
    const note = !options.length
      ? '没有可剪的命令或时段'
      : !selected.size
        ? '选一项，按空格剪掉它。'
        : !s.total
          ? '全片留白。按 z 撤销一刀。'
          : lost.length
            ? lost[0] + (lost.length > 1 ? ' 等 ' + lost.length + ' 天' : '') + ' 从片中消失'
            : '剪掉 ' + removed + ' 条，所有活跃日都在'
    const before = lead(original),
      after = lead(s)
    const info = [
      delta('活跃日', original.days.length, s.days.length),
      delta('最长连续', original.streak!.count, s.streak?.count ?? 0),
      delta('AI 天数', data.ai.days, cut.ai.days),
      '主角 ' +
        ink(before, gold, color) +
        (before.length + after.length > 27 ? '→' : ' → ') +
        ink(after, jade, color)
    ]
    const tracks = [
      '原片   ' + track(original, peak, gold, color),
      '剪辑   ' + track(s, peak, jade, color)
    ]
    const index = options.length ? cursor + 1 + '/' + options.length : '—'
    const list = (n: number) =>
      windowed(options, cursor, n, (r, i) => {
        const active = selected.has(r)
        const line =
          (cursor === i ? '› ' : '  ') +
          (active ? '× ' : '○ ') +
          r.name +
          ' '.repeat(15 - columns(r.name)) +
          String(r.count).padStart(6) +
          ' 条'
        return ink(
          line,
          cursor === i ? gold : active ? coral : sky,
          color && (cursor === i || active)
        )
      })
    const hint = ink(note, removed ? coral : sky, color)
    const title = ink('✂  剪去 ' + selected.size + ' 项', coral, color) + '     ' + index
    const watch = !selected.size ? '可叠加多项' : s.total ? 'Enter 试映' : 'z 撤销'
    const summary = [...selected].map((r) => r.name).reverse()
    const cuts = summary.slice(0, 2).join(' + ') + (summary.length > 2 ? ' …' : '')
    const detail = [
      ink('01     月度命令量          12', muted, color),
      ...tracks,
      '',
      ...info,
      '',
      hint
    ]
    const content = wide
      ? columnsOf(
          [title, '', ...list(Math.min(24, height - 2))],
          height >= 14
            ? [
                ...detail,
                '',
                ink('留下 ' + s.total + ' 条  /  ' + original.total + ' 条', iris, color),
                selected.size ? ink('× ' + cuts, coral, color) : 'x 随机剪辑    r 恢复原片',
                ...(selected.size ? [ink('Tab 逐日对照', sky, color)] : [])
              ]
            : detail,
          Math.min(46, stage(width, 30, 0.34)),
          color
        )
      : [
          title,
          ...list(Math.min(6, height >= 14 ? height - 9 : height - 6)),
          ...(height >= 14 ? ['', ...tracks] : []),
          ...info,
          hint
        ]
    return {
      label: '✂  导演模式',
      page: '剪去 ' + removed + ' 条',
      accent: coral,
      content,
      prompt:
        width >= 65
          ? '↑↓ 空格剪/还  z 撤销  r 还原  x 随机  ' +
            (selected.size ? 'Tab 对照  ' : '') +
            watch +
            '  Esc'
          : '↑↓ 空格剪 z撤 r还 x抽' + (selected.size ? ' Tab查 ↵映' : '') + ' Esc'
    }
  }
  return {
    press,
    page,
    back() {
      if (focus === undefined) return false
      focus = undefined
      return true
    }
  }
}
