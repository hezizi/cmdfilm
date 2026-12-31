import { scanHistory, type SafeEvent } from '../history/classify.ts'
import type { HistoryInput } from '../history/formats.ts'
import { localCalendar, longestStreak } from './calendar.ts'
import { summarizeAi } from './ai.ts'

export type Range = 'overview' | 'today' | 'all' | number
export type Summary = Awaited<ReturnType<typeof aggregate>>
export type Stats = Summary['stats']
type When = ReturnType<ReturnType<typeof localCalendar>['at']>
// Only interactive sessions request a reel. Never retain a raw line, path or argument.
export type Shot = SafeEvent & When & { seconds: number; source: number }
type Endpoint = { seconds: number; command: string | null; date: string; time: string }
type Day = { date: string; count: number; names: Map<string, number>; first: Endpoint; last: Endpoint }
type Command = { name: string; count: number; dates: Set<string>; months: number[] }

export function percent(n: number, total: number) {
  return total ? ((100 * n) / total).toFixed(1) + '%' : '—'
}
const zeros = (size: number): number[] => Array(size).fill(0)
function increment(bins: number[], index: number) {
  bins[index] = bins[index]! + 1
}

function buckets() {
  const hours = zeros(24)
  const weekdays = zeros(7)
  const months = zeros(12)
  const dates = new Map<string, Day>()
  const commands = new Map<string, Command>()
  const years = new Map<string, number>()
  let total = 0
  let unknown = 0

  function add(event: SafeEvent, when: When | null) {
    total++
    const { command, seconds } = event
    if (command === null) {
      unknown++
    } else {
      const item = commands.get(command) ?? {
        name: command,
        count: 0,
        dates: new Set<string>(),
        months: zeros(12)
      }
      item.count++
      if (when) {
        item.dates.add(when.date)
        increment(item.months, when.month)
      }
      commands.set(command, item)
    }
    if (!when || seconds === null) return
    const { date, time, hour, weekday, month } = when
    const year = date.slice(0, 4)
    years.set(year, (years.get(year) ?? 0) + 1)
    increment(hours, hour)
    increment(weekdays, weekday)
    increment(months, month)
    const point = { date, time, command, seconds }
    const day = dates.get(date) ?? {
      date,
      count: 0,
      names: new Map<string, number>(),
      first: point,
      last: point
    }
    day.count++
    // Arrival order breaks ties for equal timestamps.
    if (seconds < day.first.seconds) day.first = point
    if (seconds >= day.last.seconds) day.last = point
    if (command) day.names.set(command, (day.names.get(command) ?? 0) + 1)
    dates.set(date, day)
  }

  function finish() {
    const days = [...dates.values()].sort((a, b) => a.date.localeCompare(b.date))
    const rank = [...commands.values()].sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'en')
    )
    return {
      total,
      unknown,
      rank,
      hours,
      weekdays,
      months,
      days,
      first: days[0]?.first ?? null,
      last: days.at(-1)?.last ?? null,
      years: [...years.entries()].sort(),
      streak: longestStreak([...dates.keys()])
    }
  }
  return { add, finish }
}

export function recut(original: Summary, reel: readonly Shot[], exclude: (shot: Shot) => boolean): Summary {
  const selected = buckets()
  const ai = summarizeAi()
  for (const shot of reel) {
    if (exclude(shot)) continue
    selected.add(shot, shot)
    ai.add(shot.ai, shot.seconds, shot.date)
  }
  return { ...original, stats: selected.finish(), ai: ai.finish() }
}

export async function aggregate(lines: HistoryInput, range: Range, cal = localCalendar(), reel?: Shot[]) {
  const selected = buckets()
  const ai = summarizeAi()
  const undated = range === 'overview' ? { stats: buckets(), ai: summarizeAi() } : undefined
  const daily = buckets()
  const monthly = buckets()
  const { today, zone } = cal
  const year = typeof range === 'number' ? String(range).padStart(4, '0') : today.slice(0, 4)
  const quality = await scanHistory(lines, (event, source) => {
    const when = event.seconds === null ? null : cal.at(event.seconds)
    if (!when && undated) {
      undated.stats.add(event, null)
      undated.ai.add(event.ai, null)
    }
    if (range === 'overview' && when) {
      if (when.date === today) daily.add(event, when)
      if (when.date.slice(0, 7) === today.slice(0, 7)) monthly.add(event, when)
    }
    if (
      range === 'all' ||
      (range === 'today' ? when?.date === today : when?.date.startsWith(year + '-'))
    ) {
      selected.add(event, when)
      ai.add(event.ai, event.seconds, when?.date)
      if (reel && when && event.seconds !== null)
        reel.push({ ...event, ...when, seconds: event.seconds, source })
    }
  })
  const fallback = !quality.dated && quality.undated ? undated : undefined
  const from = quality.first === null ? null : cal.at(quality.first).date
  const to = quality.last === null ? null : cal.at(quality.last).date
  return {
    quality,
    from,
    to,
    range: fallback ? 'all' as const : range,
    zone,
    year,
    today,
    stats: (fallback?.stats ?? selected).finish(),
    ai: (fallback?.ai ?? ai).finish(),
    daily: daily.finish(),
    monthly: monthly.finish()
  }
}
