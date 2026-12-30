import { open } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

export class HistoryError extends Error {}

/** Only an absent implicit HISTFILE can fall back to the default. */
export async function* openHistory(
  file?: string,
  histfile = process.env.HISTFILE,
  home = homedir()
) {
  const fallback = join(home, '.zsh_history')
  const paths =
    file !== undefined
      ? [file]
      : histfile && histfile !== fallback
        ? [histfile, fallback]
        : [fallback]
  for (const path of paths) {
    let handle
    try {
      handle = await open(path, constants.O_RDONLY | constants.O_NONBLOCK)
      if (!(await handle.stat()).isFile()) throw new HistoryError()
      // readline treats bare CR in a quoted argument as a new command. Split on LF only.
      const stream = handle.createReadStream({ encoding: 'utf8' })
      let pending = ''
      for await (const chunk of stream) {
        const lines = chunk.split('\n')
        lines[0] = pending + lines[0]
        pending = lines.pop()!
        for (const line of lines) yield line.endsWith('\r') ? line.slice(0, -1) : line
      }
      if (pending) yield pending
      return
    } catch (err) {
      if (file !== undefined)
        throw new HistoryError('无法读取指定的历史文件。请检查文件与读取权限。')
      if (!handle && (err as NodeJS.ErrnoException).code === 'ENOENT') continue
      throw new HistoryError('无法读取历史文件。请检查读取权限或使用 --file 指定文件。')
    } finally {
      await handle?.close()
    }
  }
  throw new HistoryError('找不到历史文件。请使用 cmdfilm --file <path> 指定。')
}
