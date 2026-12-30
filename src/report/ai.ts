import { percent, type Summary } from '../stats/aggregate.ts'
import type { Chapter, Panel } from '../render/text.ts'

function modeLine({ interactive, resume, task, review }: Summary['ai']['modes']) {
  return `交互 ${interactive} · 恢复 ${resume} · 单次 ${task} · 审查 ${review}`
}

export function interlude({ ai, stats, range }: Summary, detailed = false): Chapter {
  const panels: Panel[] = []
  const earliest = ai.firstCall
  const lines = [`${ai.total} 条调用记录 · ${ai.days} 个相伴日`]
  if (earliest) {
    lines.push(
      `${earliest.date}  最早留存 · ${earliest.name}`,
      `占终端活跃日 ${percent(ai.days, stats.days.length)}`
    )
  }
  if (ai.multi) lines.push(`其中 ${ai.multi} 天有多个工具`)
  if (ai.undated) lines.push(`无时间戳 ${ai.undated} 条，仅计入频次`)
  const panel: Panel = { lines }
  if (ai.tools.length > 1 && ai.days) {
    panel.unit = '天'
    panel.bars = ai.tools.map((t) => ({ label: t.name, count: t.days }))
    panel.note = '相伴最多　' + ai.leaders.join(' / ')
  }
  panels.push(panel)
  if (detailed) {
    for (const tool of ai.tools) {
      const info = [
        `${tool.name}　${tool.count} 条 · ${tool.days} 天 · ${percent(tool.count, ai.total)}`,
        modeLine(tool.modes)
      ]
      if (tool.first) info.push(`${tool.first} — ${tool.last}`)
      if (range !== 'today' && tool.months.size)
        info.push('月活跃天数  ' + [...tool.months].map(([m, d]) => `${m}  ${d} 天`).join('  '))
      panels.push({ lines: info })
    }
    panels.push({
      lines: ai.tools.length > 1 ? ['合计　' + modeLine(ai.modes)] : [],
      note: '按 Shell 调用记录统计，无法判断启动结果、会话数或使用时长。'
    })
  }
  return { id: 'ai', title: '幕间 · 新的搭档', panels }
}
