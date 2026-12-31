import type { Summary } from '../stats/aggregate.ts'
import { pad } from '../stats/calendar.ts'

function round(id: string, title: string, unit: string, items: { name: string; count: number }[]) {
  const ranked = items.slice().sort((a, b) => b.count - a.count)
  const best = ranked[0]
  if (!best || !ranked[1] || best.count === ranked[1].count) return
  // Include the leader and the next real contenders. Spread empty slots over
  // the year/clock instead of always offering the first three months/hours.
  const options = ranked
    .filter((t) => t.count)
    .slice(0, 4)
    .map((t) => t.name)
  for (let i = 0; options.length < 4 && i < items.length; i++) {
    const name = items[(items.indexOf(best) + i * 5) % items.length]!.name
    if (!options.includes(name)) options.push(name)
  }
  return {
    id,
    title,
    options: options.sort(),
    answer: best.name,
    result: best.name + ' · ' + best.count + ' ' + unit,
    selected: 0,
    revealed: false
  }
}

export function quizGame({ stats, ai }: Summary) {
  const questions = [
    round(
      'month',
      '哪个月留下的命令最多？',
      '条',
      stats.months.map((count, i) => ({ name: pad(i + 1) + ' 月', count }))
    ),
    round(
      'hour',
      '哪一个小时的记录最多？',
      '条',
      stats.hours.map((count, i) => ({ name: pad(i) + ' 时', count }))
    ),
    round('cast', '哪条主命令出现得最多？', '次', stats.rank),
    round(
      'ai',
      '哪位 AI 搭档相伴的天数最多？',
      '天',
      ai.tools.map((t) => ({ name: t.name, count: t.days }))
    ),
    round(
      'focus',
      '哪天留下的命令最多？',
      '条',
      stats.days.map((d) => ({ name: d.date, count: d.count }))
    )
  ].filter((q) => q !== undefined)
  const played = new Set<string>()
  let current: (typeof questions)[number] | undefined
  let marathon = false
  let hits = 0
  let answered = 0
  function next() {
    current = questions.find((q) => !played.has(q.id))
  }
  function arrive(id: string) {
    if (!played.has(id)) current = questions.find((q) => q.id === id)
  }
  function press(key: string) {
    if (!current) {
      if (key !== 'g') return false
      marathon = true
      next()
      return true
    }
    if (key === 'escape') {
      played.add(current.id)
      current = undefined
      marathon = false
    } else if (
      key === 'space' ||
      key === 'right' ||
      ((key === 'return' || key === 'enter') && current.revealed)
    ) {
      played.add(current.id)
      current = undefined
      if (marathon) next()
    } else if (!current.revealed) {
      if (key === 'enter' || key === 'return') {
        current.revealed = true
        answered++
        if (current.options[current.selected] === current.answer) hits++
      } else {
        const n = current.options.length
        const step = key === 'up' || key === 'left' ? -1 : key === 'down' ? 1 : 0
        current.selected = (current.selected + step + n) % n
      }
    }
    return true
  }
  function reset() {
    played.clear()
    current = undefined
    hits = answered = 0
    marathon = false
    for (const q of questions) {
      q.revealed = false
      q.selected = 0
    }
  }
  return {
    arrive,
    press,
    reset,
    question: () => current,
    score: () => (answered ? hits + ' / ' + answered : undefined),
    complete: () => marathon && !current,
    close: () => {
      marathon = false
    }
  }
}
