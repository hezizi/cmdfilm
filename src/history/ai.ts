const tools = {
  codex: 'Codex',
  claude: 'Claude Code',
  gemini: 'Gemini CLI',
  pi: 'Pi',
  opencode: 'OpenCode',
  cline: 'Cline',
  grok: 'Grok',
  omp: 'Oh My Pi',
  agy: 'Antigravity'
} as const
type Name = keyof typeof tools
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

const piValues = `--api-key --thinking --tools -t --exclude-tools -xt --session --session-id --fork
  --session-dir --agent-dir --name -n --models --extension -e --skill --prompt-template --theme
  --use-theme`.split(/\s+/)

// Subcommands and flags that mean something else, or nothing, in the other tools.
const own: Partial<Record<Name, { management?: string[]; info?: string[]; values?: string[] }>> = {
  codex: { values: ['-p', '-c'] },
  pi: { values: piValues },
  opencode: {
    management: ['agent', 'github', 'serve', 'web', 'acp', 'session', 'stats', 'export', 'import']
      .concat(['db', 'api', 'service', 'reload', 'machine', 'pair']),
    values: ['-s', '--session', '-p', '--prompt', '--agent', '--port', '--hostname', '--server']
      .concat(['--log-level'])
  },
  cline: {
    management: ['skill', 'connect', 'history', 'h', 'local', 'hook', 'schedule', 'hub', 'kanban'],
    info: ['--update', '--kanban', '--acp'],
    values: ['-c', '--cwd', '--id', '-P', '-k', '--key', '-s', '--system', '-t', '--timeout']
      .concat(['--retries', '--thinking', '--auto-approve', '--compaction', '--data-dir'])
      .concat(['--hooks-dir'])
  },
  grok: {
    management: ['inspect', 'sessions', 'export', 'import', 'memory', 'worktree', 'dashboard']
      .concat(['agent', 'wrap', 'completions', 'setup']),
    values: ['--cwd', '-s', '--session-id', '--ref', '--effort', '--allow', '--deny', '--sandbox']
      .concat(['--rules', '--system-prompt-override', '--tools', '--disallowed-tools'])
      .concat(['--max-turns'])
  },
  omp: {
    management: `acp anonymize auth-broker auth-gateway bash bench browser-relay clip collab
      completions compress dry-balance find gallery gc git grep grievances if-bench images join mv
      play predict ps read render render-system say search secrets session setup sh share shell
      size-bench skill spot ssh stats stream tiny-models token toks ttsr usage wm-bench worktree
      zsh`.split(/\s+/),
    info: ['--alias'],
    values: piValues.concat(
      `--smol --slow --plan --preset --goal --prewalk-into --plan-yolo-into --provider-session-id
      --prompt-cache-key --system-prompt-template --agent-name --cwd --add-dir --restore
      --service-tier --hook --trusted-extension --plugin-dir --skills --only-mcp
      --spinner-interval --max-fps --motion --prepaint --max-time --output-schema
      --output-schema-mode --warn-cost --max-cost --approval-mode`.split(/\s+/)
    )
  },
  agy: {
    management: ['agent', 'changelog', 'mic-serve'],
    values: `--add-dir --agent --conversation --effort --json-schema --log-file --print-timeout
      --project -i --prompt-interactive`.split(/\s+/)
  }
}

// Only a positional verb can be a subcommand. A task prompt can itself be "help".
function verbs(name: Name, args: string[]) {
  const result: string[] = []
  let firstIndex = args.length
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (valueFlags.has(arg) || own[name]?.values?.includes(arg)) {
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
export function recognizeAi(call: { name: string; args: string[] }): AiCall[] {
  if (!Object.hasOwn(tools, call.name)) return []
  const name = call.name as Name
  const tool = tools[name]
  const separator = call.args.indexOf('--')
  const args = separator < 0 ? call.args : call.args.slice(0, separator)
  const { verb, subcommand, firstIndex } = verbs(name, args)
  // In Cline -v only means verbose.
  if (args.some((a) => (info.has(a) && !(name === 'cline' && a === '-v')) || own[name]?.info?.includes(a)))
    return []
  const has = (...flags: string[]) => args.some((a) => flags.includes(a.split('=')[0]!))
  const as = (mode: Mode): AiCall[] => [{ tool, mode }]
  // -p selects a profile in Codex, plan mode in Cline, and only drafts a prompt in OpenCode.
  const print = name === 'gemini' ? '--prompt' : name === 'grok' ? '--single' : '--print'
  const prints = name === 'agy' ? ['-p', print, '--prompt'] : ['-p', print]
  const promptIndex = ['codex', 'opencode', 'cline'].includes(name)
    ? -1
    : args.findIndex((a) => prints.includes(a.split('=')[0]!))
  if (
    verb &&
    (management.has(verb) || own[name]?.management?.includes(verb)) &&
    (promptIndex < 0 || firstIndex < promptIndex)
  )
    return []
  switch (name) {
    case 'codex':
      if (verb === 'review' || ((verb === 'exec' || verb === 'e') && subcommand === 'review'))
        return as('review')
      if (verb === 'exec' || verb === 'e') return as('task')
      return as(verb === 'resume' ? 'resume' : 'interactive')
    case 'omp':
    case 'pi': {
      if (name === 'omp' && (verb === 'commit' || verb === 'cleanse')) return as('task')
      const mode =
        args.find((a) => a.startsWith('--mode='))?.slice(7) ??
        (args.includes('--mode') ? args[args.indexOf('--mode') + 1] : undefined)
      if (mode && ['rpc', 'rpc-ui', 'acp'].includes(mode)) return []
      if (mode === 'json' || has('--print') || (promptIndex >= 0 && verb)) return as('task')
      // Without a message, -p reads piped input that the history can't show.
      if (promptIndex >= 0) return []
      return as(
        has('-c', '--continue', '-r', '--resume', '--session', '--fork', '--restore')
          ? 'resume'
          : 'interactive'
      )
    }
    case 'opencode':
      if (verb === 'run') return as('task')
      return as(has('-c', '--continue', '-s', '--session') ? 'resume' : 'interactive')
    case 'cline':
      if (has('--id')) return as('resume')
      // A prompt runs unattended unless the terminal interface is requested.
      return as(verb && !has('-i', '--tui') ? 'task' : 'interactive')
    default:
      if (promptIndex >= 0) return as('task')
      return as(
        has('-r', '--resume', '--conversation') || (name !== 'gemini' && has('-c', '--continue'))
          ? 'resume'
          : 'interactive'
      )
  }
}
