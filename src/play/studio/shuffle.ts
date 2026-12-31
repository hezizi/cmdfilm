import { stage } from '../../render/viewport.ts'
import type { Shot, Summary } from '../../stats/aggregate.ts'
import { dayNumber, night, pad, peak } from '../../stats/calendar.ts'
import { gold, ink, jade, muted, sky } from '../../render/visual.ts'
import { center, strip } from '../scenes.ts'
import { calendar } from '../calendar.ts'
import { confirm, shuffle, type Activity } from './ui.ts'

export function tickets({ stats, today }: Summary, reel: readonly Shot[]) {
  const days = stats.days
  const cards: { date: string; title: string; detail: string }[] = []
  const anniversary = String(Number(today.slice(0, 4)) - 1).padStart(4, '0') + today.slice(4)
  const hours = new Map<string, number[]>()
  for (const shot of reel) {
    const counts = hours.get(shot.date) ?? Array<number>(24).fill(0)
    counts[shot.hour] = counts[shot.hour]! + 1
    hours.set(shot.date, counts)
  }
  const late: { date: string; count: number }[] = []
  let gap = 0,
    after = '',
    busy = 0,
    hour = 0,
    when = ''
  for (const [i, day] of days.entries()) {
    const date = day.date
    if (date === anniversary)
      cards.push({ date, title: '一年前的今天', detail: day.count + ' 条命令' })
    const previous = days[i - 1]
    const span = previous ? dayNumber(date) - dayNumber(previous.date) - 1 : 0
    if (span > gap) {
      gap = span
      after = date
    }
    const counts = hours.get(date)
    if (!counts) continue
    const high = peak(counts)!
    if (high.count > busy) {
      busy = high.count
      hour = high.index
      when = date
    }
    const count = counts.reduce((sum, n, i) => sum + (night(i) ? n : 0), 0)
    if (count) late.push({ date, count })
  }
  if (gap) cards.push({ date: after, title: '最长空白之后', detail: '此前 ' + gap + ' 天没有记录' })
  if (busy > 1)
    cards.push({
      date: when,
      title: '最密集的小时',
      detail: pad(hour) + ' 时  /  ' + busy + ' 条记录'
    })
  const midnight = shuffle(late)[0]
  if (midnight)
    cards.push({
      date: midnight.date,
      title: '夜场',
      detail: '深夜时段共 ' + midnight.count + ' 条'
    })
  const old = shuffle(
    stats.rank.filter(
      (t) => dayNumber(stats.last!.date) - dayNumber([...t.dates].sort().at(-1)!) >= 30
    )
  )[0]
  if (old)
    cards.push({
      date: [...old.dates].sort().at(-1)!,
      title: '久违的工具',
      detail: '$ ' + old.name + '  最后一次出场'
    })
  const extras = shuffle(days.filter((d) => !cards.some((c) => c.date === d.date))).slice(0, 3)
  for (const day of extras)
    cards.push({
      date: day.date,
      title: '随手抽到的一天',
      detail: day.count + ' 条命令  /  ' + day.names.size + ' 种主命令'
    })
  return shuffle(cards)
}

export function screening(data: Summary, reel: readonly Shot[], color: boolean): Activity {
  let deck = tickets(data, reel)
  let index = 0
  const dates = calendar(data.stats, data.year, color)
  let flipped = false
  return {
    back() {
      if (!flipped) return false
      flipped = false
      return true
    },
    press(key) {
      if (flipped) {
        if (confirm(key) || key === 'space') flipped = false
        else if (['left', 'right', '[', ']'].includes(key)) dates.press(key)
      } else if (confirm(key)) {
        dates.open(false, deck[index]!.date)
        flipped = true
      } else if (key === 'left') index = Math.max(0, index - 1)
      else if (key === 'right' || key === 'space') {
        if (index < deck.length - 1) index++
        else {
          const prev = deck[index]!
          deck = tickets(data, reel)
          if (deck[0]!.date === prev.date && deck[0]!.title === prev.title) deck.push(deck.shift()!)
          index = 0
        }
      }
    },
    page(width, height) {
      if (flipped) return { ...dates.page(width), prompt: '← → 换日   Enter 翻回   Esc 返回' }
      const card = deck[index]!
      const day = data.stats.days.find((d) => d.date === card.date)!
      const span = stage(width, 48, 0.6)
      const names = [...day.names]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map((e) => e[0])
      return {
        label: '◈  随机放映厅',
        page: '票根 ' + (index + 1) + ' / ' + deck.length,
        accent: sky,
        content: [
          strip(span, color),
          '',
          ink('◆  ' + card.title, gold, color),
          '',
          card.date + '   ' + day.first.time + ' → ' + day.last.time,
          ink(card.detail, jade, color),
          ...(height >= 13 ? [''] : []),
          ink(names.length ? names.join('  ·  ') : '无可展示的命令名', muted, color),
          '',
          strip(span, color)
        ].map((line) => center(line, span)),
        prompt:
          deck.length === 1 ? 'Enter 当日特写   Esc 返回' : '← 上一张  空格抽片  Enter 特写  Esc'
      }
    }
  }
}
