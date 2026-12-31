import type { Summary } from '../stats/aggregate.ts'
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

// The renderer never receives command names, exact dates or the private report.
export function posterData(data: Summary) {
  const { year, stats, ai } = data
  if (!stats.total || !stats.streak) return
  return {
    year,
    word: posterWords[keyword(data)[0]],
    total: stats.total,
    active: stats.days.length,
    run: stats.streak.count,
    ai: ai.days,
    months: [...stats.months]
  }
}
export type Poster = NonNullable<ReturnType<typeof posterData>>
