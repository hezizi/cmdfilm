const tools = { codex: 'Codex', claude: 'Claude Code', gemini: 'Gemini CLI', pi: 'Pi' } as const
export type Tool = (typeof tools)[keyof typeof tools]
export type Mode = 'interactive' | 'resume' | 'task' | 'review'
export interface AiCall {
  tool: Tool
  mode: Mode
}

const management = new Set([
  'auth',
  'help',
  'version',
  'login',
  'logout',
  'mcp',
  'mcp-server',
  'app-server',
  'update',
  'upgrade',
  'install',
  'uninstall',
  'doctor',
  'config',
  'plugins',
  'plugin',
  'extensions',
  'skills',
  'hooks',
  'completion',
  'list',
  'status',
  'settings',
  'debug',
  'features',
  'sandbox',
  'cloud',
  'remote-control',
  'agents',
  'models',
  'add',
  'remove'
])
const info = new Set([
  '--version',
  '-v',
  '-V',
  '--help',
  '-h',
  '--list-sessions',
  '--delete-session',
  '--list-models',
  '--export'
])
const valueFlags = new Set([
  '-m',
  '--model',
  '--provider',
  '--mode',
  '--profile',
  '--config',
  '-C',
  '--cd',
  '--output-format',
  '--input-format',
  '--system-prompt',
  '--append-system-prompt'
])

// Only a positional verb can be a subcommand. A task prompt can itself be "help".
function verbs(name: string, args: string[]) {
  const result: string[] = []
  let firstIndex = args.length
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (valueFlags.has(arg) || (name === 'codex' && ['-p', '-c'].includes(arg))) {
      i++
      continue
    }
    if (!arg.startsWith('-')) {
      if (!result.length) firstIndex = i
      result.push(arg)
    }
    if (result.length === 2) break
  }
  return { verb: result[0], subcommand: result[1], firstIndex }
}

// Never return argv, user text, or a command supplied by the caller.
export function recognizeAi({ name, args }: { name: string; args: string[] }): AiCall[] {
  if (!Object.hasOwn(tools, name)) return []
  const tool = tools[name as keyof typeof tools]
  const separator = args.indexOf('--')
  if (separator >= 0) args = args.slice(0, separator)
  const { verb, subcommand, firstIndex } = verbs(name, args)
  if (args.some((a) => info.has(a))) return []
  const has = (...flags: string[]) => args.some((a) => flags.includes(a.split('=')[0]!))
  const task = (mode: Mode): AiCall[] => [{ tool, mode }]
  const print = name === 'gemini' ? '--prompt' : '--print'
  const promptIndex =
    name === 'codex' ? -1 : args.findIndex((a) => ['-p', print].includes(a.split('=')[0]!))
  if (verb && management.has(verb) && (promptIndex < 0 || firstIndex < promptIndex)) return []
  if (name === 'pi') {
    const mode =
      args.find((a) => a.startsWith('--mode='))?.slice(7) ??
      (args.includes('--mode') ? args[args.indexOf('--mode') + 1] : undefined)
    if (mode === 'rpc') return []
    return mode === 'json' || has('--print') || (has('-p') && !!verb) ? task('task') : []
  }
  if (promptIndex >= 0) return task('task')
  if (name === 'codex') {
    if (verb === 'review' || ((verb === 'exec' || verb === 'e') && subcommand === 'review'))
      return task('review')
    if (verb === 'exec' || verb === 'e') return task('task')
    if (verb === 'resume') return task('resume')
  } else {
    if (has('-r', '--resume') || (name === 'claude' && has('-c', '--continue')))
      return task('resume')
  }
  return task('interactive')
}
