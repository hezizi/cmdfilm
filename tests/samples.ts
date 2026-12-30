import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

export const samplePath = (name: string) => `tests/fixtures/${name}.zsh_history`
export const fixture = (name: string) =>
  createInterface({
    input: createReadStream(samplePath(name)),
    crlfDelay: Infinity
  })
export const clock = new Date('2026-01-03T23:59:00+08:00')
