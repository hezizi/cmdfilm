import { open } from 'node:fs/promises'
import { constants } from 'node:fs'
import { posix, resolve, win32 } from 'node:path'
import { homedir } from 'node:os'
import { parseShell, type HistoryFile, type Shell } from './formats.ts'

export class HistoryError extends Error {}

function named(path: string): Shell | undefined {
  const name = win32.basename(path).toLowerCase()
  if (name.endsWith('.zsh_history')) return 'zsh'
  if (name.endsWith('.bash_history')) return 'bash'
  if (name.endsWith('.cmd_history')) return 'cmd'
  if (name === 'fish_history') return 'fish'
  if (name.endsWith('_history.txt')) return 'powershell'
}

export function candidates(
  env: NodeJS.ProcessEnv,
  shell?: Shell,
  platform = process.platform
) {
  const windows = platform === 'win32'
  const { join, basename } = windows ? win32 : posix
  const profile = windows
    ? env.USERPROFILE || (env.HOMEDRIVE && env.HOMEPATH && env.HOMEDRIVE + env.HOMEPATH) ||
      env.HOME || homedir()
    : env.HOME || homedir()
  const home = env.HOME || profile
  const data = env.XDG_DATA_HOME || join(home, '.local', 'share')
  const paths: [Shell, string][] = []
  const unixHomes = new Set([home, profile])
  for (const root of unixHomes) {
    paths.push(['zsh', join(root, '.zsh_history')], ['bash', join(root, '.bash_history')])
  }
  paths.push(['fish', join(data, 'fish', 'fish_history')], ['cmd', join(profile, '.cmd_history')])

  const psDirs: string[] = []
  if (windows) {
    const microsoft = join(env.APPDATA || join(profile, 'AppData', 'Roaming'), 'Microsoft')
    psDirs.push(
      join(microsoft, 'Windows', 'PowerShell', 'PSReadLine'),
      join(microsoft, 'PowerShell', 'PSReadLine')
    )
  } else {
    psDirs.push(join(data, 'powershell', 'PSReadLine'))
  }
  for (const dir of psDirs) {
    for (const host of ['ConsoleHost', 'Visual Studio Code Host']) {
      paths.push(['powershell', join(dir, host + '_history.txt')])
    }
  }
  if (env.ZDOTDIR) paths.unshift(['zsh', join(env.ZDOTDIR, '.zsh_history')])
  if (env.fish_history && /^\w+$/.test(env.fish_history))
    paths.unshift(['fish', join(data, 'fish', env.fish_history + '_history')])
  const current = parseShell(basename(env.SHELL || env.ComSpec || env.COMSPEC || ''))
  paths.sort(([a], [b]) => Number(b === current) - Number(a === current))
  const result: [Shell | undefined, string][] = paths.filter(([s]) => !shell || shell === s)
  if (env.HISTFILE) {
    const hint = named(env.HISTFILE)
    if (!shell || !hint || hint === shell) result.unshift([hint ?? current, env.HISTFILE])
  }
  return result
}

async function* split(stream: AsyncIterable<string>) {
  // Split only on LF. A quoted carriage return is data.
  let pending = ''
  for await (const chunk of stream) {
    const lines = chunk.split('\n')
    lines[0] = pending + lines[0]
    pending = lines.pop()!
    for (const line of lines) yield line.endsWith('\r') ? line.slice(0, -1) : line
  }
  if (pending) yield pending
}

async function identify(
  lines: AsyncGenerator<string>,
  hint?: Shell,
  forced?: Shell
): Promise<HistoryFile> {
  const prefix: string[] = []
  let format = forced
  while (prefix.length < 64) {
    const next = await lines.next()
    if (next.done) break
    const line = prefix.length ? next.value : next.value.replace(/^\uFEFF/, '')
    prefix.push(line)
    if (forced) break
    if (/^: +\d+:\d+;/.test(line)) format = 'zsh'
    else if (/^#\d+$/.test(line)) format = 'bash'
    else if (line.startsWith('- cmd:')) format = 'fish'
    if (format) break
  }
  async function* replay() {
    yield* prefix
    try {
      yield* lines
    } catch {
      throw new HistoryError('读取历史中断。请检查文件与读取权限。')
    }
  }
  return { format: format ?? hint ?? 'plain', lines: replay() }
}

async function* discover(
  file: string | undefined,
  shell: Shell | undefined,
  env: NodeJS.ProcessEnv,
  diagnostics: { unreadable: number }
) {
  if (!file && shell === 'cmd' && !process.stdin.isTTY) {
    const lines = split(process.stdin.setEncoding('utf8'))
    const first = await lines.next()
    if (!first.done) {
      const head = first.value
      async function* input() {
        yield head
        yield* lines
      }
      yield await identify(input(), shell, shell)
      return
    }
  }
  const paths: [Shell | undefined, string][] = file ? [[named(file), file]] : candidates(env, shell)
  const seen = new Set<string>()
  for (const [hint, path] of paths) {
    let handle
    try {
      handle = await open(path, constants.O_RDONLY | constants.O_NONBLOCK)
      const stat = await handle.stat({ bigint: true })
      if (!stat.isFile()) throw new HistoryError()
      const id = stat.ino ? `${stat.dev}:${stat.ino}` : resolve(path)
      if (seen.has(id)) continue
      const lines = split(handle.createReadStream({ encoding: 'utf8' }))
      const source = await identify(lines, hint, file ? shell : undefined)
      if (shell && source.format !== shell) continue
      seen.add(id)
      yield source
    } catch (err) {
      if (file) throw new HistoryError('无法读取指定的历史文件。请检查文件与读取权限。')
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') diagnostics.unreadable++
    } finally {
      await handle?.close()
    }
  }
  if (seen.size) return
  if (diagnostics.unreadable) throw new HistoryError('无法读取历史文件。请检查读取权限或使用 --file 指定文件。')
  if (shell === 'cmd')
    throw new HistoryError('请在 CMD 中运行 doskey /history | cmdfilm --shell cmd，或用 --file 指定导出文件。')
  throw new HistoryError('找不到历史文件。请使用 cmdfilm --file <path> 指定。')
}

export function openHistory(file?: string, shell?: Shell, env = process.env) {
  const diagnostics = { unreadable: 0 }
  return { files: discover(file, shell, env, diagnostics), diagnostics }
}
