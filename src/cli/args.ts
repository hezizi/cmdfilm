import { parseArgs as parse } from 'node:util'
import type { Range } from '../stats/aggregate.ts'

export interface Query {
  range: Range
  view: 'annual' | 'summary' | 'share' | 'heatmap' | 'ai' | 'top' | 'doctor' | 'help' | 'version'
  file?: string
  plain: boolean
  color: boolean
  top: number
}

export const help = `行影 · CmdFilm
Every command tells a story.

  cmdfilm [年份] [选项]
  cmdfilm                今天、本月、今年
  cmdfilm 2026           查看年度报告

时间范围
      --today            仅今天
      --year             今年年报
      --all              全部留存历史

独立视图
  -t, --top <n>          常用命令排行，默认今年
  -s, --share            公开截图摘要
      --ai               AI 搭档与调用记录
      --heatmap          年度活动日历
      --no-color         关闭颜色
      --doctor           历史文件诊断

通用选项
  -f, --file <path>      选择历史文件
      --plain            纯文本
  -h, --help             使用帮助
  -v, --version          版本`

export function parseArgs(args: string[], currentYear: number): Query {
  const {values:v,positionals,tokens} = parse({args,allowPositionals:true,tokens:true,options:{
    file:{type:'string',short:'f'}, plain:{type:'boolean'},
    share:{type:'boolean',short:'s'}, ai:{type:'boolean'}, heatmap:{type:'boolean'}, 'no-color':{type:'boolean'},
    today:{type:'boolean'}, year:{type:'boolean'}, all:{type:'boolean'},
    top:{type:'string',short:'t'}, doctor:{type:'boolean'},
    help:{type:'boolean',short:'h'}, version:{type:'boolean',short:'v'}
  }})
  const flags = tokens.filter(t => t.kind === 'option')
  const year = positionals[0]
  if (new Set(flags.map(t=>t.name)).size !== flags.length || v.file?.trim() === '') throw new Error()
  if (year !== undefined && (!/^\d{4}$/.test(year) || Number(year) === 0)) throw new Error()
  const ranges = positionals.length + [v.year,v.today,v.all].filter(Boolean).length
  if (ranges > 1 || (v.doctor && ranges)) throw new Error()
  if ((v.help || v.version) && (ranges || flags.length > 1)) throw new Error()
  if (v.top !== undefined && (!/^[1-9]\d*$/.test(v.top) || !Number.isSafeInteger(Number(v.top)))) throw new Error()
  if ((v.heatmap || v.share) && (v.today || v.all)) throw new Error()
  const views = [v.share && 'share', v.ai && 'ai', v.heatmap && 'heatmap', v.doctor && 'doctor', v.top && 'top'] as const
  if (views.filter(Boolean).length > 1) throw new Error()
  const view = views.find(Boolean)
  const range = v.today ? 'today' : v.all ? 'all' : year ? Number(year) :
    v.year || view ? currentYear : 'overview'
  return {
    range, file:v.file, color:!v['no-color'], plain:Boolean(v.plain), top:Number(v.top ?? 10),
    view:v.help ? 'help' : v.version ? 'version' : view || (typeof range === 'number' ? 'annual' : 'summary')
  }
}
