import type { Shot } from '../stats/aggregate.ts'

export type Take = NonNullable<ReturnType<typeof takeOf>>

// One day, ready to be performed again. Only times and recognised names are kept.
export function takeOf(reel: readonly Shot[], date: string) {
  const shots = reel.filter((s) => s.date === date).sort((a, b) => a.seconds - b.seconds)
  const first = shots[0],
    last = shots.at(-1)
  if (!first || !last) return
  const span = last.seconds - first.seconds
  // Shorten breaks until none fills more than about a sixth of the performance,
  // so the stage never looks stuck. Close gaps keep their real proportions.
  const gaps = shots.slice(1).map((s, i) => s.seconds - shots[i]!.seconds)
  let limit = span
  for (let i = 0; i < 16; i++) limit = gaps.reduce((n, g) => n + Math.min(g, limit), 0) / 6
  let clock = 0
  const marks = [0, ...gaps.map((g) => (clock += Math.min(g, limit)))]
  return {
    date,
    first: first.time,
    last: last.time,
    kinds: new Set(shots.map((s) => s.command).filter(Boolean)).size,
    // Average distance between two records. Undefined when all share one moment.
    pace: span ? span / (shots.length - 1) : undefined,
    beats: shots.map((s, i) => ({
      at: clock ? marks[i]! / clock : i / Math.max(1, shots.length - 1),
      time: s.time,
      name: s.command
    }))
  }
}
