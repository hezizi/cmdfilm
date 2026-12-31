import { writeFileSync } from 'node:fs'
import type { Summary } from '../stats/aggregate.ts'
import { posterData } from '../report/poster.ts'
import { renderPoster } from '../render/poster.ts'

export const posterName = (year: string) => 'cmdfilm-' + year + '.png'

export function savePoster(data: Summary, output?: string) {
  const poster = posterData(data)
  if (!poster) return { ok: false, message: '该年没有可导出的记录。' }
  try {
    writeFileSync(output ?? posterName(data.year), renderPoster(poster), {
      flag: 'wx',
      mode: 0o600
    })
    return { ok: true, message: output ? '已保存 PNG 纪念图。' : '已保存 ' + posterName(data.year) }
  } catch (err) {
    return {
      ok: false,
      message:
        (err as NodeJS.ErrnoException).code === 'EEXIST'
          ? '文件已存在，未覆盖。'
          : '无法保存图片，请检查目录和写入权限。'
    }
  }
}
