// A fictional year, generated entirely in memory. Each day has a different
// cast so that even the busiest character can't cover the whole year alone.
export function* demoHistory() {
  let seed = 305
  const draw = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let day = 0; day < 365; day++) {
    const start = Date.UTC(2026, 0, day + 1)
    const weekend = [0, 6].includes(new Date(start).getUTCDay())
    if (day > 220 && day < 238) continue
    if (
      day !== 0 &&
      day !== 164 &&
      day !== 364 &&
      (day < 120 || day > 137) &&
      draw() < (weekend ? 0.67 : 0.21)
    )
      continue

    const pkg = day < 145 ? 'npm' : 'pnpm'
    const editor = day < 218 ? 'vim' : 'nvim'
    const search = day > 60 ? 'rg' : 'grep'
    const partner = day < 73 ? 'ls' : day % 3 ? 'codex' : 'claude'
    const casts = [
      ['git', 'git', pkg, 'node', partner],
      ['git', editor, search, 'ls', 'cd'],
      ['docker', 'ssh', 'ls', 'curl'],
      [editor, search, 'cd', partner],
      [pkg, 'node', 'docker', 'git'],
      ['python3', 'python3', 'cat', partner],
      ['git', 'git', 'git'],
      [partner, partner, 'echo']
    ]
    const cast = casts[Math.floor(draw() * casts.length)]!
    const count = day === 164 ? 183 : Math.round(7 + draw() * (day > 181 ? 74 : 40))
    const hour = day % 6 === 1 ? 0 : weekend ? 14 : 9
    const duration = day === 164 ? 2400 : hour ? 8 * 3600 : 4 * 3600
    for (let i = 0; i < count; i++) {
      const tool = cast[Math.floor(draw() * cast.length)]!
      const offset = Math.floor(((i + draw()) / count) * duration)
      // Thin out the second half evenly, so that the year adds up to 8236.
      if (day > 181 && i % 25 === 14) continue
      yield ': ' + (start / 1000 + (hour - 8) * 3600 + offset) + ':0;' + tool
    }
  }
}
