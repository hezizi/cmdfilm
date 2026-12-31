import type { Summary } from '../stats/aggregate.ts'

// The renderer never receives command names, exact dates or the private report.
export function posterData({ year, stats, ai }: Summary) {
  if (!stats.total || !stats.streak) return
  return {
    year,
    total: stats.total,
    active: stats.days.length,
    run: stats.streak.count,
    ai: ai.days,
    months: [...stats.months]
  }
}
export type Poster = NonNullable<ReturnType<typeof posterData>>
