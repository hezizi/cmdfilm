import { lstatSync, readdirSync } from 'node:fs'
import { isAbsolute, join, normalize, posix, sep, win32 } from 'node:path'

// Folder listings only. Never run, open or resolve anything found on PATH.
export function installedCommands(
  env: NodeJS.ProcessEnv,
  platform = process.platform,
  list = (dir: string) => readdirSync(dir, { withFileTypes: true })
): (name: string) => boolean {
  const windows = platform === 'win32'
  const { delimiter, isAbsolute } = windows ? win32 : posix
  let names: Set<string> | undefined
  function collect() {
    const found = new Set<string>()
    // A relative entry would expose whatever happens to be in the working directory.
    // On Windows an entry may be quoted, and one starting with two slashes is a network share.
    const dirs = (env.PATH ?? '')
      .split(delimiter)
      .map((d) => (windows ? d.replaceAll('"', '') : d))
      .filter((d) => isAbsolute(d) && !(windows && /^[\\/]{2}/.test(d)))
    for (const dir of new Set(dirs)) {
      try {
        for (const entry of list(dir)) {
          if (entry.isDirectory()) continue
          if (!windows) found.add(entry.name)
          else if (/\.(exe|com|cmd|bat|ps1)$/i.test(entry.name))
            found.add(entry.name.toLowerCase().replace(/\.[^.]+$/, ''))
        }
      } catch {
        // Missing and unreadable PATH folders are common. Fewer names is the safe result.
      }
    }
    return found
  }
  return (name) => (names ??= collect()).has(name)
}

// New terminals start at home, so relative paths are tried there. Other locations are never
// touched, since looking at them could reach a network drive.
export function homeFolders(env: NodeJS.ProcessEnv): (path: string) => boolean {
  const home = env.HOME || env.USERPROFILE
  const seen = new Map<string, boolean>()
  function check(path: string) {
    if (!home || !isAbsolute(home) || path.split('/').includes('..')) return false
    const full = path.startsWith('~/')
      ? join(home, path.slice(2))
      : isAbsolute(path)
        ? normalize(path)
        : join(home, path)
    const root = join(home, '/')
    if (!full.startsWith(root)) return false
    try {
      // Check each component so a symlink cannot redirect the lookup outside home.
      let current = root
      for (const part of full.slice(root.length).split(sep)) {
        current = join(current, part)
        if (!lstatSync(current).isDirectory()) return false
      }
      return true
    } catch {
      return false
    }
  }
  return (path) => {
    const known = seen.get(path) ?? check(path)
    seen.set(path, known)
    return known
  }
}
