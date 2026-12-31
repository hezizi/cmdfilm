import type { Summary } from '../stats/aggregate.ts'
import { dayNumber, weekdayIndex } from '../stats/calendar.ts'
import { keyword } from './portrait.ts'

// The poster is set in English, with one title for each yearly keyword.
export const posterWords: Record<ReturnType<typeof keyword>[0], string> = {
  初见: 'FIRST TAKE',
  一日: 'ONE DAY',
  连载: 'ON A ROLL',
  夜色: 'NIGHT OWL',
  晨光: 'EARLY LIGHT',
  周末: 'WEEKENDER',
  同行: 'AI DUO',
  四季: 'FOUR SEASONS',
  回声: 'ECHO',
  足迹: 'FOOTPRINTS'
}

// Rank active days against each other, so one extreme day cannot flatten the rest.
function dailyLevels(year: string, days: Summary['stats']['days']) {
  const start = dayNumber(year + '-01-01')
  const levels = Array<number>(dayNumber(year + '-12-31') - start + 1).fill(0)
  const sorted = days.map((d) => d.count).sort((a, b) => a - b)
  for (const { date, count } of days) {
    const rank = sorted.lastIndexOf(count) + 1
    levels[dayNumber(date) - start] = Math.ceil((rank * 4) / sorted.length)
  }
  return levels
}

// The renderer never receives command names or the private report. Days only
// carry a relative level from 0 to 4, never their counts.
export function posterData(data: Summary) {
  const { year, stats, ai } = data
  if (!stats.total || !stats.streak) return
  const share = (counts: number[]) => counts.reduce((a, b) => a + b, 0) / stats.total
  const weekend = share(stats.weekdays.slice(5))
  return {
    year,
    word: posterWords[keyword(data)[0]],
    total: stats.total,
    active: stats.days.length,
    run: stats.streak.count,
    ai: ai.days,
    busiest: Math.max(...stats.days.map((d) => d.count)),
    weekend: Math.round(100 * weekend),
    weekdays: [...stats.weekdays],
    months: [...stats.months],
    hours: [...stats.hours],
    // Weekday of January 1st, counted from Monday, followed by every day.
    firstDay: weekdayIndex(dayNumber(year + '-01-01')),
    levels: dailyLevels(year, stats.days),
    // In the order the renderer draws them.
    badges: [
      stats.total >= 1000,
      stats.days.length >= 100,
      stats.streak.count >= 14,
      stats.months.every(Boolean),
      ai.days >= 30,
      share([stats.hours[23]!, ...stats.hours.slice(0, 5)]) >= 0.2,
      share(stats.hours.slice(5, 9)) >= 0.2,
      weekend >= 0.25
    ]
  }
}
export type Poster = NonNullable<ReturnType<typeof posterData>>
