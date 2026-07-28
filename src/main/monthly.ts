import { readdir, readFile } from 'fs/promises'
import { join } from 'path'

export interface DailySummaryFile {
  date: string
  content: string
}

const DAILY_FILE_PATTERN = /^commit-summary-(\d{4}-\d{2}-\d{2})\.md$/

// 일일 자동화/수동 저장이 항상 "commit-summary-YYYY-MM-DD.md" 형식으로 저장하므로,
// 그 형식을 그대로 매칭해 해당 월의 일일 요약 파일들만 모은다.
export async function readDailySummariesForMonth(
  outputDir: string,
  month: string
): Promise<DailySummaryFile[]> {
  let fileNames: string[]
  try {
    fileNames = await readdir(outputDir)
  } catch {
    return []
  }

  const matches = fileNames
    .map((name) => ({ name, match: name.match(DAILY_FILE_PATTERN) }))
    .filter((f): f is { name: string; match: RegExpMatchArray } => f.match !== null)
    .map((f) => ({ name: f.name, date: f.match[1] }))
    .filter((f) => f.date.startsWith(month))
    .sort((a, b) => a.date.localeCompare(b.date))

  return Promise.all(
    matches.map(async (f) => ({
      date: f.date,
      content: await readFile(join(outputDir, f.name), 'utf-8')
    }))
  )
}
