import { lstatSync, readdirSync } from 'node:fs'
import { isAbsolute, join, normalize, posix, sep, win32 } from 'node:path'

// Folder listings only. Never run, open or resolve anything found on PATH.
export function installedCommands(
  env: NodeJS.ProcessEnv,
  platform = process.platform
): (name: string) => boolean {
  const windows = platform === 'win32'
  const { delimiter, isAbsolute } = windows ? win32 : posix
  let names: Set<string> | undefined
  function list() {
    const found = new Set<string>()
    // A relative entry would expose whatever happens to be in the working directory.
    for (const dir of new Set((env.PATH ?? '').split(delimiter).filter((d) => isAbsolute(d)))) {
      try {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          if (entry.isDirectory()) continue
          if (!windows) found.add(entry.name)
          else if (/\.(exe|cmd|bat|ps1)$/i.test(entry.name))
            found.add(entry.name.toLowerCase().replace(/\.[^.]+$/, ''))
        }
      } catch {
        // Missing and unreadable PATH folders are common. Fewer names is the safe result.
      }
    }
    return found
  }
  return (name) => (names ??= list()).has(name)
}

// New terminals start at home, so relative paths are tried there. Other locations are never
// touched, since looking at them could reach a network drive.
export function homeFolders({ HOME: home }: NodeJS.ProcessEnv): (path: string) => boolean {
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
