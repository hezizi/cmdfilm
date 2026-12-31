export const night = (hour: number) => hour >= 23 || hour < 5
export const pad = (n: number) => String(n).padStart(2, '0')
export const dayNumber = (date: string) => Date.parse(date + 'T00:00:00Z') / 86400000
export const dayString = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10)
// Monday is zero. Days before 1970 have negative ordinals.
export const weekdayIndex = (day: number) => (((day + 3) % 7) + 7) % 7

// Once projected to the local calendar, compare dates by ordinal, not elapsed hours.
export function localCalendar(
  now = new Date(),
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone
) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
  function at(seconds: number) {
    const parts = Object.fromEntries(
      formatter.formatToParts(seconds * 1000).map((p) => [p.type, p.value])
    )
    const date = `${parts.year!.padStart(4, '0')}-${parts.month}-${parts.day}`
    return {
      date,
      time: `${parts.hour}:${parts.minute}`,
      hour: Number(parts.hour),
      month: Number(parts.month) - 1,
      weekday: weekdayIndex(dayNumber(date))
    }
  }
  return { zone, at, today: at(now.getTime() / 1000).date }
}

export function longestStreak(dates: string[]) {
  let best: { start: string; end: string; count: number } | null = null
  let last = -Infinity
  let start = ''
  for (const date of [...new Set(dates)].sort()) {
    const ordinal = dayNumber(date)
    if (ordinal !== last + 1) start = date
    const count = ordinal - dayNumber(start) + 1
    if (!best || count > best.count) best = { start, end: date, count }
    last = ordinal
  }
  return best
}

export function peak(values: number[]) {
  const count = values.reduce((a, b) => Math.max(a, b), 0)
  const index = values.indexOf(count)
  return count ? { index, count, tied: index !== values.lastIndexOf(count) } : null
}
