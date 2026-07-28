import { readdir, readFile } from 'fs/promises'
import { join } from 'path'
import type { MonthlyFileScan } from '../shared/types'

export interface DailySummaryFile {
  date: string
  content: string
}

const DAILY_FILE_PATTERN = /^commit-summary-(\d{4}-\d{2}-\d{2})\.md$/
// 정확히 일치하진 않지만 같은 날짜의 일일 요약으로 보이는 파일(예: 이름 충돌로 자동으로
// "(1)"이 붙은 재저장분)을 찾기 위한 느슨한 패턴.
const DAILY_FILE_LOOSE_PATTERN = /^commit-summary-(\d{4}-\d{2}-\d{2}).*\.md$/

// 정리를 실제로 생성하기 전에 어떤 파일이 포함/제외되는지 미리 보여주는 용도로 쓴다.
export async function scanMonthlyDailyFiles(
  outputDir: string,
  month: string
): Promise<MonthlyFileScan> {
  let fileNames: string[]
  try {
    fileNames = await readdir(outputDir)
  } catch {
    return { included: [], excluded: [] }
  }

  const included: string[] = []
  const excluded: string[] = []

  for (const name of fileNames) {
    const exact = name.match(DAILY_FILE_PATTERN)
    if (exact && exact[1].startsWith(month)) {
      included.push(exact[1])
      continue
    }
    const loose = name.match(DAILY_FILE_LOOSE_PATTERN)
    if (loose && loose[1].startsWith(month)) {
      excluded.push(name.replace(/\.md$/, ''))
    }
  }

  included.sort((a, b) => a.localeCompare(b))
  excluded.sort((a, b) => a.localeCompare(b))
  return { included, excluded }
}

export async function readDailySummariesForMonth(
  outputDir: string,
  month: string
): Promise<DailySummaryFile[]> {
  const { included } = await scanMonthlyDailyFiles(outputDir, month)
  return Promise.all(
    included.map(async (date) => ({
      date,
      content: await readFile(join(outputDir, `commit-summary-${date}.md`), 'utf-8')
    }))
  )
}
