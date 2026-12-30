const tools = {codex:'Codex', claude:'Claude Code', gemini:'Gemini CLI', pi:'Pi'} as const
export type Tool = typeof tools[keyof typeof tools]
export type Mode = 'interactive'|'resume'|'task'|'review'
export interface AiCall {tool: Tool; mode:Mode}

const management = new Set([
  'auth','help','version','login','logout','mcp','mcp-server','app-server',
  'update','upgrade','install','uninstall','doctor','config','plugins','plugin',
  'extensions','skills','hooks','completion','list','status','settings','debug',
  'features','sandbox','cloud','remote-control','agents','models','add','remove'
])
const info = new Set(['--version','-v','-V','--help','-h','--list-sessions','--list-models','--export'])

// Never return argv, user text, or a command supplied by the caller.
export function recognizeAi({name,args}:{name:string;args:string[]}):AiCall[] {
  if (!Object.hasOwn(tools,name)) return []
  const tool = tools[name as keyof typeof tools]
  const verb = args.find(a=>!a.startsWith('-'))
  if (args.some(a=>info.has(a)) || (verb && management.has(verb))) return []
  const has = (...flags:string[]) => args.some(a=>flags.includes(a.split('=')[0]!))
  const task = (mode:Mode):AiCall[] => [{tool,mode}]
  if (name==='pi') {
    const mode = args.find(a=>a.startsWith('--mode='))?.slice(7) ??
      (args.includes('--mode') ? args[args.indexOf('--mode')+1] : undefined)
    if (mode==='rpc') return []
    return mode==='json' || has('--print') || (has('-p') && !!verb) ? task('task') : []
  }
  if (name==='codex') {
    if (verb==='review') return task('review')
    if (verb==='exec' || verb==='e') return task('task')
    if (verb==='resume') return task('resume')
  } else {
    if (has('-p',name==='claude'?'--print':'--prompt')) return task('task')
    if (has('-r','--resume') || (name==='claude' && has('-c','--continue'))) return task('resume')
  }
  return task('interactive')
}
