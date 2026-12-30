import { parseArgs as parse } from 'node:util'
import type {Range} from '../stats/aggregate.ts'

export interface Query {
  range: Range
  view: 'annual' | 'help' | 'version'
  file?: string
  plain: boolean
}

export const help = `行影 · CmdFilm
  cmdfilm 2026           查看年度报告
  -f, --file <path>      选择历史文件
      --plain            纯文本
  -h, --help             使用帮助
  -v, --version          版本`

export function parseArgs(args: string[]): Query {
  const {values:v,positionals, tokens} = parse({args, allowPositionals:true, tokens:true, options:{
    file:{ type:'string', short:'f' }, plain:{type:'boolean'},
    help:{type:'boolean',short:'h'}, version:{type:'boolean',short:'v'}
  }})
  const flags = tokens.filter(t => t.kind === 'option')
  if (new Set(flags.map(t=>t.name)).size !== flags.length || v.file?.trim() === '') throw new Error()
  const year = positionals[0]
  if (positionals.length > 1 || (year !== undefined && (!/^\d{4}$/.test(year) || Number(year) === 0))) throw new Error()
  if ((v.help || v.version) && (year !== undefined || flags.length > 1)) throw new Error()
  return {range:year ? Number(year) : 'overview', view:v.help ? 'help' : v.version ? 'version' : 'annual',
    file:v.file, plain:Boolean(v.plain)}
}
