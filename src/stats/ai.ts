import type { AiCall, Tool, Mode } from '../history/ai.ts'

const counts = (): Record<Mode, number> => ({ interactive: 0, resume: 0, task: 0, review: 0 })

export function summarizeAi() {
  const tools = new Map<Tool, { total: number; dates: Set<string>; modes: Record<Mode, number> }>()
  const days = new Map<string, Set<Tool>>()
  const modes = counts()
  let total = 0
  let undated = 0

  let earliest: { seconds: number; date: string; name: Tool } | undefined
  function add(calls: readonly AiCall[], seconds: number | null, date?: string) {
    for (const { tool, mode } of calls) {
      total++
      modes[mode]++
      const item = tools.get(tool) ?? { total: 0, dates: new Set<string>(), modes: counts() }
      item.total++
      item.modes[mode]++
      tools.set(tool, item)
      if (!date || seconds === null) {
        undated++
        continue
      }
      if (!earliest || seconds < earliest.seconds) earliest = { seconds, date, name: tool }
      item.dates.add(date)
      const names = days.get(date) ?? new Set<Tool>()
      names.add(tool)
      days.set(date, names)
    }
  }

  function finish() {
    const ranked = [...tools]
      .map(([name, item]) => {
        const dates = [...item.dates].sort()
        const months = new Map<string, number>()
        for (const date of dates) {
          const key = date.slice(0, 7)
          months.set(key, (months.get(key) ?? 0) + 1)
        }
        return {
          name,
          count: item.total,
          modes: item.modes,
          days: dates.length,
          first: dates[0],
          last: dates.at(-1),
          months
        }
      })
      .sort((a, b) => b.days - a.days || b.count - a.count || a.name.localeCompare(b.name))
    const first = ranked[0]
    const leaders = ranked
      .filter((t) => t.days && t.days === first?.days && t.count === first.count)
      .map((t) => t.name)
    const multi = [...days.values()].filter((names) => names.size >= 2).length
    const firstCall = earliest && { date: earliest.date, name: earliest.name }
    return { total, days: days.size, modes, undated, multi, tools: ranked, leaders, firstCall }
  }
  return { add, finish }
}
