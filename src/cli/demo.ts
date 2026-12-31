// A fictional year, generated entirely in memory. No machine data or randomness.
export function* demoHistory() {
  let seed = 305
  const draw = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let day = 0; day < 365; day++) {
    const start = Date.UTC(2026, 0, day + 1)
    const weekend = [0, 6].includes(new Date(start).getUTCDay())
    if (
      day !== 0 &&
      day !== 164 &&
      day !== 364 &&
      (day < 120 || day > 137) &&
      draw() < (weekend ? 0.67 : 0.21)
    )
      continue
    const tools = [
      'git',
      'git',
      'git',
      'ls',
      'cd',
      'node',
      day < 145 ? 'npm' : 'pnpm',
      day < 218 ? 'vim' : 'nvim',
      day > 60 ? 'rg' : 'grep'
    ]
    if (day > 72) tools.push('codex')
    if (day > 155 && day % 2 === 0) tools.push('claude')
    const count = day === 164 ? 183 : Math.round(7 + draw() * (day > 181 ? 74 : 40))
    for (let i = 0; i < count; i++) {
      const tool = i === 0 ? 'git' : tools[Math.floor(draw() * tools.length)]!
      const offset = Math.floor(draw() * 13 * 3600)
      yield ': ' + (start / 1000 + offset) + ':0;' + tool
    }
  }
}
